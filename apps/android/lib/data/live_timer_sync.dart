import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';

import '../models/timer_models.dart';

class LiveFinishMeta {
  const LiveFinishMeta({
    required this.sessionId,
    required this.ended,
    required this.seconds,
    required this.paused,
    required this.controller,
  });

  final String sessionId;
  final String ended;
  final int seconds;
  final int paused;
  final String controller;

  Map<String, dynamic> toMap() => {
        'sessionId': sessionId,
        'ended': ended.length > 40 ? ended.substring(0, 40) : ended,
        'seconds': seconds.clamp(1, 172800),
        'paused': paused.clamp(0, 172800),
        'controller':
            controller.length > 100 ? controller.substring(0, 100) : controller,
      };

  static LiveFinishMeta? tryFromMap(Object? raw) {
    if (raw is! Map) return null;
    final sessionId = raw['sessionId']?.toString() ?? '';
    final ended = raw['ended']?.toString() ?? '';
    final seconds = (raw['seconds'] as num?)?.toInt();
    final paused = (raw['paused'] as num?)?.toInt();
    final controller = raw['controller']?.toString() ?? '';
    if (sessionId.isEmpty ||
        ended.isEmpty ||
        seconds == null ||
        seconds < 1 ||
        paused == null ||
        paused < 0 ||
        controller.isEmpty) {
      return null;
    }
    return LiveFinishMeta(
      sessionId: sessionId,
      ended: ended,
      seconds: seconds,
      paused: paused,
      controller: controller,
    );
  }
}

class LiveTimerSnapshot {
  const LiveTimerSnapshot({
    required this.version,
    required this.status,
    required this.updatedAt,
    this.updatedAtServerMs,
    required this.updatedBy,
    required this.updatedByLabel,
    this.active,
    this.finishMeta,
    this.fromCache = false,
    this.hasPendingWrites = false,
    this.serverClockOffsetMs = 0,
  });

  final int version;
  final String status; // 'idle' | 'running' | 'paused' | 'finished'
  final int updatedAt;
  final int? updatedAtServerMs;
  final String updatedBy;
  final String updatedByLabel; // 'Web' | 'Android'
  final Map<String, dynamic>? active;
  final LiveFinishMeta? finishMeta;
  final bool fromCache;
  final bool hasPendingWrites;
  final int serverClockOffsetMs;
}

const int _maxMs = 86400000 * 7;
const int _maxSpans = 500;
final RegExp _idPattern = RegExp(r'^[a-zA-Z0-9_-]{1,100}$');

Map<String, dynamic> encodeLiveActive(
  ActiveTimerState state, {
  required String workspace,
}) {
  final accumulated = state.accumulatedMs.clamp(0, _maxMs);
  final paused = state.pausedMs.clamp(0, _maxMs);
  final roundStart = state.roundStartMs.clamp(0, accumulated);
  final focus = state.focusMinutes.clamp(1, 360);
  final rest = state.restMinutes.clamp(1, 120);

  final spans = state.intervals
      .where((i) => i.endMs > i.startMs)
      .toList();
  final trimmedSpans =
      spans.length > _maxSpans ? spans.sublist(spans.length - _maxSpans) : spans;

  final map = <String, dynamic>{
    'id': state.id,
    'workspace': workspace.length > 128 ? workspace.substring(0, 128) : workspace,
    'track': 'al-2028',
    'subject': state.subject,
    'goal': '',
    'mode': focusModeLabel(state.mode),
    'focus': focus,
    'rest': rest,
    'started': state.startedMs < 0 ? 0 : state.startedMs,
    'accumulated': accumulated,
    'paused': paused,
    'phase': state.phase == 'break' ? 'break' : 'focus',
    'roundStart': roundStart,
    'runWall': state.runningSinceMs,
    'pauseWall': state.pausedSinceMs,
  };

  if (state.topic != null && _idPattern.hasMatch(state.topic!)) {
    map['topic'] = state.topic;
  }
  if (state.topicTitle != null && state.topicTitle!.isNotEmpty) {
    final t = state.topicTitle!;
    map['topicTitle'] = t.length > 200 ? t.substring(0, 200) : t;
  }
  if (state.task != null && _idPattern.hasMatch(state.task!)) {
    map['task'] = state.task;
  }
  if (state.purpose == 'Learning' ||
      state.purpose == 'Practicing' ||
      state.purpose == 'Revising') {
    map['purpose'] = state.purpose;
  }
  final w = state.work;
  if (w != null &&
      (w['kind'] == 'recovery' || w['kind'] == 'recording') &&
      w['id'] is String &&
      _idPattern.hasMatch(w['id'] as String)) {
    map['work'] = {'kind': w['kind'], 'id': w['id']};
  }
  if (trimmedSpans.isNotEmpty) {
    map['spans'] = [
      for (final s in trimmedSpans) {'start': s.startMs, 'end': s.endMs},
    ];
  }
  return map;
}

ActiveTimerState decodeLiveActive(
  Map<String, dynamic> map, {
  int serverClockOffsetMs = 0,
}) {
  final nowWall = DateTime.now().millisecondsSinceEpoch;
  final serverNow = nowWall + serverClockOffsetMs;

  int? runningSinceMs;
  int? pausedSinceMs;
  final rawRunWall = (map['runWall'] as num?)?.toInt();
  final rawPauseWall = (map['pauseWall'] as num?)?.toInt();
  if (rawRunWall != null) {
    final elapsedSinceRun = (serverNow - rawRunWall).clamp(0, _maxMs);
    runningSinceMs = nowWall - elapsedSinceRun;
  } else if (rawPauseWall != null) {
    final elapsedSincePause = (serverNow - rawPauseWall).clamp(0, _maxMs);
    pausedSinceMs = nowWall - elapsedSincePause;
  }

  final rawSpans = map['spans'];
  final intervals = <TimerInterval>[];
  if (rawSpans is List) {
    for (final entry in rawSpans) {
      if (entry is Map) {
        final s = (entry['start'] as num?)?.toInt();
        final e = (entry['end'] as num?)?.toInt();
        if (s != null && e != null && e > s) {
          intervals.add(TimerInterval(startMs: s, endMs: e));
        }
      }
    }
  }

  final accumulated = ((map['accumulated'] as num?)?.toInt() ?? 0).clamp(0, _maxMs);
  final roundStart = ((map['roundStart'] as num?)?.toInt() ?? 0).clamp(0, accumulated);

  return ActiveTimerState(
    id: map['id'].toString(),
    subject: map['subject'].toString(),
    topic: map['topic']?.toString(),
    topicTitle: map['topicTitle']?.toString(),
    task: map['task']?.toString(),
    purpose: (map['purpose'] as String?) ?? 'Practicing',
    work: map['work'] is Map ? Map<String, dynamic>.from(map['work'] as Map) : null,
    mode: focusModeFromLabel(map['mode'] as String?),
    focusMinutes: ((map['focus'] as num?)?.toInt() ?? 60).clamp(1, 360),
    restMinutes: ((map['rest'] as num?)?.toInt() ?? 5).clamp(1, 120),
    startedMs: (map['started'] as num?)?.toInt() ?? nowWall,
    accumulatedMs: accumulated,
    pausedMs: ((map['paused'] as num?)?.toInt() ?? 0).clamp(0, _maxMs),
    phase: (map['phase'] as String?) == 'break' ? 'break' : 'focus',
    roundStartMs: roundStart,
    runningSinceMs: runningSinceMs,
    pausedSinceMs: pausedSinceMs,
    intervals: intervals,
  );
}

LiveTimerSnapshot? _parseDoc(
  Map<String, dynamic>? raw, {
  required bool fromCache,
  required bool hasPendingWrites,
  required int serverClockOffsetMs,
}) {
  if (raw == null) return null;
  final version = (raw['version'] as num?)?.toInt() ?? -1;
  final status = raw['status']?.toString() ?? '';
  final updatedAt = (raw['updatedAt'] as num?)?.toInt() ?? -1;
  final updatedBy = raw['updatedBy']?.toString() ?? '';
  final updatedByLabel = raw['updatedByLabel'] == 'Web' ? 'Web' : 'Android';
  if (version < 1 ||
      (status != 'idle' &&
          status != 'running' &&
          status != 'paused' &&
          status != 'finished') ||
      updatedAt < 0 ||
      updatedBy.isEmpty) {
    return null;
  }

  int? serverMs;
  final rawServer = raw['updatedAtServer'];
  if (rawServer is Timestamp) {
    serverMs = rawServer.millisecondsSinceEpoch;
  }

  final active = raw['active'] is Map
      ? Map<String, dynamic>.from(raw['active'] as Map)
      : null;
  final finishMeta = LiveFinishMeta.tryFromMap(raw['finishMeta']);

  if (status == 'idle' && active != null) return null;
  if (status != 'idle' && active == null) return null;
  if (status == 'finished' &&
      (finishMeta == null || finishMeta.sessionId != active?['id']?.toString())) {
    return null;
  }

  return LiveTimerSnapshot(
    version: version,
    status: status,
    updatedAt: updatedAt,
    updatedAtServerMs: serverMs,
    updatedBy: updatedBy,
    updatedByLabel: updatedByLabel,
    active: active,
    finishMeta: finishMeta,
    fromCache: fromCache,
    hasPendingWrites: hasPendingWrites,
    serverClockOffsetMs: serverClockOffsetMs,
  );
}

/// Event-driven, single-document Firestore live timer sync.
/// Zero writes per second while ticking; only state transitions write.
class FirestoreLiveTimerSync {
  FirestoreLiveTimerSync(this.uid)
      : _docRef = FirebaseFirestore.instance
            .collection('users')
            .doc(uid)
            .collection('liveTimer')
            .doc('current');

  final String uid;
  final DocumentReference<Map<String, dynamic>> _docRef;
  int _serverClockOffsetMs = 0;

  Stream<LiveTimerSnapshot?> watch() {
    return _docRef.snapshots(includeMetadataChanges: true).map((snap) {
      if (!snap.exists) return null;
      final raw = snap.data();
      final fromCache = snap.metadata.isFromCache;
      final pending = snap.metadata.hasPendingWrites;
      if (!fromCache && !pending && raw != null) {
        final serverTs = raw['updatedAtServer'];
        final updatedAt = (raw['updatedAt'] as num?)?.toInt();
        if (serverTs is Timestamp && updatedAt != null) {
          final serverMs = serverTs.millisecondsSinceEpoch;
          if ((serverMs - updatedAt).abs() < 120000) {
            _serverClockOffsetMs = serverMs - updatedAt;
          } else if (_serverClockOffsetMs == 0) {
            _serverClockOffsetMs =
                serverMs - DateTime.now().millisecondsSinceEpoch;
          }
        }
      }
      return _parseDoc(
        raw,
        fromCache: fromCache,
        hasPendingWrites: pending,
        serverClockOffsetMs: _serverClockOffsetMs,
      );
    });
  }

  Future<int?> pushTransition({
    required String deviceId,
    required String status,
    required ActiveTimerState? active,
    required LiveFinishMeta? finishMeta,
    bool Function(LiveTimerSnapshot? current)? skipIf,
  }) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    Map<String, dynamic>? encodedActive;
    if (status != 'idle') {
      if (active == null) return null;
      encodedActive = encodeLiveActive(active, workspace: uid);
      if (status == 'running') {
        encodedActive['runWall'] = encodedActive['runWall'] ?? now;
        encodedActive['pauseWall'] = null;
      } else {
        encodedActive['runWall'] = null;
        encodedActive['pauseWall'] = encodedActive['pauseWall'] ?? now;
      }
    }

    final encodedFinish =
        (status == 'finished' && finishMeta != null && encodedActive != null)
            ? finishMeta.toMap()
            : null;

    return FirebaseFirestore.instance.runTransaction<int?>((tx) async {
      final snap = await tx.get(_docRef);
      final current = snap.exists
          ? _parseDoc(
              snap.data(),
              fromCache: false,
              hasPendingWrites: false,
              serverClockOffsetMs: _serverClockOffsetMs,
            )
          : null;
      if (skipIf != null && skipIf(current)) return null;
      final nextVersion = (current?.version ?? 0) + 1;
      tx.set(_docRef, {
        'version': nextVersion,
        'status': status,
        'updatedAt': now,
        'updatedAtServer': FieldValue.serverTimestamp(),
        'updatedBy': deviceId,
        'updatedByLabel': 'Android',
        'active': encodedActive,
        'finishMeta': encodedFinish,
      });
      return nextVersion;
    });
  }
}
