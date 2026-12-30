import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:path_provider/path_provider.dart';

import '../models/record_models.dart';

class RepositorySnapshot {
  const RepositorySnapshot({
    required this.records,
    required this.invalidCount,
    required this.fromCache,
    required this.pendingWrites,
    this.loadError,
  });

  final List<StudyRecord> records;
  final int invalidCount;
  final bool fromCache;
  final bool pendingWrites;
  final String? loadError;
}

abstract class RecordRepository {
  Stream<RepositorySnapshot> watch();
  Future<void> put(StudyRecord record);
  Future<void> putBatch(List<StudyRecord> records, {List<String> deleteIds = const []});
  Future<void> delete(String id);
  Future<void> replaceAll(List<StudyRecord> records);
  Future<void> dispose();
}

/// Spark-safe single live listener matching `cloudRepository` in `src/store.ts`.
class FirestoreRecordRepository implements RecordRepository {
  FirestoreRecordRepository(this.uid)
      : _collection = FirebaseFirestore.instance
            .collection('users')
            .doc(uid)
            .collection('records');

  final String uid;
  final CollectionReference<Map<String, dynamic>> _collection;

  @override
  Stream<RepositorySnapshot> watch() {
    return _collection
        .snapshots(includeMetadataChanges: true)
        .map((querySnap) {
      final records = <StudyRecord>[];
      var invalidCount = 0;
      for (final doc in querySnap.docs) {
        final data = doc.data();
        final parsed = StudyRecord.tryParse(data, expectedId: doc.id);
        if (parsed != null) {
          records.add(parsed);
        } else {
          invalidCount++;
        }
      }
      records.sort((a, b) => a.id.compareTo(b.id));
      return RepositorySnapshot(
        records: records,
        invalidCount: invalidCount,
        fromCache: querySnap.metadata.isFromCache,
        pendingWrites: querySnap.metadata.hasPendingWrites,
      );
    });
  }

  @override
  Future<void> put(StudyRecord record) async {
    await _collection.doc(record.id).set(record.toJson());
  }

  static const _immutableKinds = {
    'learningEvidence',
    'learningBaseline',
    'academicTarget',
  };
  static const _batchChunkSize = 400;

  @override
  Future<void> putBatch(
    List<StudyRecord> records, {
    List<String> deleteIds = const [],
  }) async {
    final ops = <void Function(WriteBatch)>[
      for (final rec in records)
        (b) => b.set(_collection.doc(rec.id), rec.toJson()),
      for (final id in deleteIds) (b) => b.delete(_collection.doc(id)),
    ];
    for (var i = 0; i < ops.length; i += _batchChunkSize) {
      final end = (i + _batchChunkSize < ops.length)
          ? i + _batchChunkSize
          : ops.length;
      final batch = FirebaseFirestore.instance.batch();
      for (var j = i; j < end; j++) {
        ops[j](batch);
      }
      await batch.commit();
    }
  }

  @override
  Future<void> delete(String id) async {
    await _collection.doc(id).delete();
  }

  @override
  Future<void> replaceAll(List<StudyRecord> records) async {
    final existingSnap = await _collection.get();
    final incomingIds = records.map((r) => r.id).toSet();
    final existingImmutableIds = <String>{};
    final deleteIds = <String>[];
    for (final doc in existingSnap.docs) {
      final kind = doc.data()['kind']?.toString();
      if (_immutableKinds.contains(kind)) {
        existingImmutableIds.add(doc.id);
        continue;
      }
      if (!incomingIds.contains(doc.id)) {
        deleteIds.add(doc.id);
      }
    }
    final toWrite = records
        .where((r) =>
            !(_immutableKinds.contains(r.kind) &&
                existingImmutableIds.contains(r.id)))
        .toList();
    await putBatch(toWrite, deleteIds: deleteIds);
  }

  @override
  Future<void> dispose() async {}
}

/// Offline-first atomic JSON file store for local workspaces.
/// Initializes strictly with the 4 canonical default A/L subjects and NO
/// fabricated study records.
class LocalRecordRepository implements RecordRepository {
  LocalRecordRepository({required this.workspaceKey, this.overrideFile});

  static const _immutableKinds = {
    'learningEvidence',
    'learningBaseline',
    'academicTarget',
  };

  final String workspaceKey;
  final File? overrideFile;
  final _controller = StreamController<RepositorySnapshot>.broadcast();
  final Map<String, StudyRecord> _records = {};
  Future<void>? _loadFuture;
  String? lastLoadError;

  Future<File> _resolveFile() async {
    if (overrideFile != null) return overrideFile!;
    final dir = await getApplicationDocumentsDirectory();
    return File('${dir.path}/trululu_records_$workspaceKey.json');
  }

  Future<void> _ensureLoaded() {
    return _loadFuture ??= _loadFromDisk();
  }

  Future<void> _loadFromDisk() async {
    final file = await _resolveFile();
    if (await file.exists()) {
      try {
        final raw = await file.readAsString();
        final payload = BackupPayload.parse(raw);
        for (final rec in payload.records) {
          _records[rec.id] = rec;
        }
      } catch (e) {
        // Never overwrite an unreadable file silently: preserve a backup copy
        // and surface the error so the learner can recover their data.
        final stamp = DateTime.now().toUtc().millisecondsSinceEpoch;
        final backupPath = '${file.path}.corrupt.$stamp';
        try {
          await file.rename(backupPath);
          lastLoadError =
              'Local records file could not be read and was preserved at $backupPath ($e).';
        } catch (_) {
          lastLoadError =
              'Local records file could not be read ($e). Check ${file.path}.';
        }
        return;
      }
    }
    if (_records.isEmpty) {
      for (final subj in StudySchema.defaultSubjects()) {
        _records[subj.id] = subj;
      }
      await _persist();
    }
  }

  void _checkImmutableWrite(StudyRecord record) {
    final existing = _records[record.id];
    if (existing != null && _immutableKinds.contains(existing.kind)) {
      throw StateError('${existing.kind} record ${record.id} is immutable.');
    }
  }

  void _checkImmutableDelete(String id) {
    final existing = _records[id];
    if (existing != null && _immutableKinds.contains(existing.kind)) {
      throw StateError('${existing.kind} record $id cannot be deleted.');
    }
  }

  Future<void> _persist() async {
    final file = await _resolveFile();
    final parent = file.parent;
    if (!await parent.exists()) await parent.create(recursive: true);
    final payload = BackupPayload(
      version: StudySchema.backupVersion,
      records: _sortedRecords(),
    );
    final tmp = File('${file.path}.tmp');
    await tmp.writeAsString(payload.encode(), encoding: utf8, flush: true);
    await tmp.rename(file.path);
  }

  List<StudyRecord> _sortedRecords() =>
      _records.values.toList()..sort((a, b) => a.id.compareTo(b.id));

  void _emit() {
    if (_controller.isClosed) return;
    _controller.add(RepositorySnapshot(
      records: _sortedRecords(),
      invalidCount: 0,
      fromCache: true,
      pendingWrites: false,
      loadError: lastLoadError,
    ));
  }

  @override
  Stream<RepositorySnapshot> watch() {
    scheduleMicrotask(() async {
      await _ensureLoaded();
      _emit();
    });
    return _controller.stream;
  }

  @override
  Future<void> put(StudyRecord record) async {
    await _ensureLoaded();
    _checkImmutableWrite(record);
    _records[record.id] = record;
    await _persist();
    _emit();
  }

  @override
  Future<void> putBatch(
    List<StudyRecord> records, {
    List<String> deleteIds = const [],
  }) async {
    await _ensureLoaded();
    for (final rec in records) {
      _checkImmutableWrite(rec);
    }
    for (final id in deleteIds) {
      _checkImmutableDelete(id);
    }
    for (final rec in records) {
      _records[rec.id] = rec;
    }
    for (final id in deleteIds) {
      _records.remove(id);
    }
    await _persist();
    _emit();
  }

  @override
  Future<void> delete(String id) async {
    await _ensureLoaded();
    _checkImmutableDelete(id);
    _records.remove(id);
    await _persist();
    _emit();
  }

  @override
  Future<void> replaceAll(List<StudyRecord> records) async {
    await _ensureLoaded();
    _records
      ..clear()
      ..addEntries(records.map((r) => MapEntry(r.id, r)));
    await _persist();
    _emit();
  }

  @override
  Future<void> dispose() async {
    await _controller.close();
  }
}
