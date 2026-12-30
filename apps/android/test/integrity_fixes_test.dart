import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:trululu_studyforge/data/record_repository.dart';
import 'package:trululu_studyforge/data/workspace_controller.dart';
import 'package:trululu_studyforge/models/al_logic.dart';
import 'package:trululu_studyforge/models/record_models.dart';

Future<WorkspaceController> _makeLocalController(Directory tmp) async {
  SharedPreferences.setMockInitialValues({});
  final file = File('${tmp.path}/records.json');
  final repo = LocalRecordRepository(workspaceKey: 'test', overrideFile: file);
  final ctrl = WorkspaceController(
    firebaseReady: false,
    initialLocalRepository: repo,
  );
  await ctrl.init();
  // Let initial microtask snapshot emit.
  await Future<void>.delayed(const Duration(milliseconds: 20));
  return ctrl;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('addBlock emits schema-valid time/minutes and strips non-study subject', () async {
    final tmp = await Directory.systemTemp.createTemp('sf_block_');
    addTearDown(() => tmp.delete(recursive: true));
    final ctrl = await _makeLocalController(tmp);
    addTearDown(ctrl.dispose);

    final studyBlock = await ctrl.addBlock(
      date: '2026-12-30',
      startMinute: 9 * 60 + 30,
      durationMinutes: 90,
      title: 'Revise Mechanics',
      category: 'study',
      subjectId: 'al-2028-subject-2',
    );
    expect(studyBlock.data['time'], '09:30');
    expect(studyBlock.data['minutes'], 90);
    expect(studyBlock.data.containsKey('startMinute'), isFalse);
    expect(studyBlock.data.containsKey('durationMinutes'), isFalse);
    expect(studyBlock.data['subject'], 'al-2028-subject-2');
    expect(StudyRecord.tryParse(studyBlock.toJson()), isNotNull);

    final mealBlock = await ctrl.addBlock(
      date: '2026-12-30',
      startMinute: 12 * 60 + 30,
      durationMinutes: 30,
      title: 'Lunch',
      category: 'meal',
      subjectId: 'al-2028-subject-2',
    );
    expect(mealBlock.data['time'], '12:30');
    expect(mealBlock.data['minutes'], 30);
    expect(mealBlock.data.containsKey('subject'), isFalse);
    expect(StudyRecord.tryParse(mealBlock.toJson()), isNotNull);

    // Invalid legacy shape is now rejected by tryParse.
    expect(
      StudyRecord.tryParse({
        'id': 'bad-block',
        'kind': 'block',
        'track': 'al-2028',
        'date': '2026-12-30',
        'title': 'Bad',
        'startMinute': 600,
        'durationMinutes': 45,
        'created': '2026-12-30T00:00:00Z',
      }),
      isNull,
    );
  });

  test('AlCalculations deduplicates overlapping sessions and prefers intervals[]', () {
    const day = '2026-12-30';
    // 10:00-11:00 Colombo with exact intervals (1.0h)
    final exact = StudyRecord({
      'id': 's-exact',
      'kind': 'session',
      'track': 'al-2028',
      'subject': 'al-2028-subject-2',
      'started': '2026-12-30T04:30:00Z',
      'ended': '2026-12-30T05:30:00Z',
      'seconds': 3600,
      'paused': 0,
      'mode': 'Stopwatch',
      'classification': 'independent-study',
      'intervals': [
        {'start': '2026-12-30T04:30:00Z', 'end': '2026-12-30T05:30:00Z'},
      ],
      'created': '2026-12-30T05:30:00Z',
    });
    // Overlapping manual 10:30-11:30 Colombo without intervals (only 11:00-11:30 should credit)
    final overlap = StudyRecord({
      'id': 's-overlap',
      'kind': 'session',
      'track': 'al-2028',
      'subject': 'al-2028-subject-3',
      'started': '2026-12-30T05:00:00Z',
      'ended': '2026-12-30T06:00:00Z',
      'seconds': 3600,
      'paused': 0,
      'mode': 'Manual',
      'classification': 'independent-study',
      'created': '2026-12-30T06:00:00Z',
    });

    expect(AlCalculations.secondsForDay([exact, overlap], day), 5400);
    final bySubj = AlCalculations.subjectSecondsForDay([exact, overlap], day);
    expect(bySubj['al-2028-subject-2'], 3600);
    expect(bySubj['al-2028-subject-3'], 1800);
  });

  test('updateLesson prunes caughtUpDates when topicIds shrinks', () async {
    final tmp = await Directory.systemTemp.createTemp('sf_lesson_');
    addTearDown(() => tmp.delete(recursive: true));
    final ctrl = await _makeLocalController(tmp);
    addTearDown(ctrl.dispose);

    await ctrl.addLesson(
      subjectId: 'al-2028-subject-2',
      source: 'school',
      date: '2026-12-28',
      attendance: 'missed',
      topicIds: ['topic-a', 'topic-b'],
    );
    await Future<void>.delayed(const Duration(milliseconds: 20));
    final lesson = ctrl.lessons.first;
    await ctrl.markTopicCaughtUp(lesson, 'topic-a', true);
    await Future<void>.delayed(const Duration(milliseconds: 20));
    final marked = ctrl.lessons.first;
    await ctrl.markTopicCaughtUp(marked, 'topic-b', true);
    await Future<void>.delayed(const Duration(milliseconds: 20));

    await ctrl.updateLesson(ctrl.lessons.first, topicIds: ['topic-a']);
    await Future<void>.delayed(const Duration(milliseconds: 20));

    final updated = ctrl.lessons.first;
    expect(updated.caughtUpTopicIds, ['topic-a']);
    final dates = updated.data['caughtUpDates'] as Map;
    expect(dates.keys.toList(), ['topic-a']);
  });

  test('review mutations update learning, emit learningEvidence, and keep revisionSeq monotonic', () async {
    final tmp = await Directory.systemTemp.createTemp('sf_rev_');
    addTearDown(() => tmp.delete(recursive: true));
    final ctrl = await _makeLocalController(tmp);
    addTearDown(ctrl.dispose);

    final topic = await ctrl.addTopic(
      subjectId: 'al-2028-subject-2',
      title: 'Kinematics',
    );
    await Future<void>.delayed(const Duration(milliseconds: 20));

    // Enroll -> Practicing + learningEvidence + revisionSeq=1
    await ctrl.recordTopicReview(
      topic: topic,
      outcome: 'Learned',
      reviewedOn: '2026-12-28',
    );
    await Future<void>.delayed(const Duration(milliseconds: 20));
    var cur = ctrl.topics.first;
    expect(cur.learning, 'Practicing');
    expect(cur.revisionSeq, 1);
    expect(ctrl.records.where((r) => r.kind == 'learningEvidence').length, 1);

    // Undo enrollment increments revisionSeq instead of deleting it.
    final undone = await ctrl.undoTopicEnrollment(cur);
    expect(undone, isTrue);
    await Future<void>.delayed(const Duration(milliseconds: 20));
    cur = ctrl.topics.first;
    expect(cur.schedule, isNull);
    expect(cur.revisionSeq, 2);

    // Re-enroll -> review Confident with approvedDue -> correct outcome preserves approvedDue & increments seq
    await ctrl.recordTopicReview(
      topic: cur,
      outcome: 'Learned',
      reviewedOn: '2026-12-28',
    );
    await Future<void>.delayed(const Duration(milliseconds: 20));
    await ctrl.recordTopicReview(
      topic: ctrl.topics.first,
      outcome: 'Confident',
      reviewedOn: '2026-12-29',
      approvedDue: '2027-01-10',
    );
    await Future<void>.delayed(const Duration(milliseconds: 20));
    cur = ctrl.topics.first;
    expect(cur.learning, 'Confident');
    expect(cur.revisionSeq, 4);

    await ctrl.correctLastReviewOutcome(cur, 'Forgot');
    await Future<void>.delayed(const Duration(milliseconds: 20));
    cur = ctrl.topics.first;
    expect(cur.revisionSeq, 5);
    expect(cur.schedule?.due, '2027-01-10'); // approvedDue preserved
  });

  test('LocalRecordRepository preserves corrupt file and enforces immutability', () async {
    final tmp = await Directory.systemTemp.createTemp('sf_corrupt_');
    addTearDown(() => tmp.delete(recursive: true));
    final file = File('${tmp.path}/records.json');
    await file.writeAsString('{NOT VALID JSON!!!');

    final repo = LocalRecordRepository(workspaceKey: 'corrupt', overrideFile: file);
    addTearDown(repo.dispose);
    final snap = await repo.watch().first;
    expect(snap.loadError, isNotNull);
    expect(file.existsSync(), isFalse);
    final backups = tmp
        .listSync()
        .whereType<File>()
        .where((f) => f.path.contains('.corrupt.'))
        .toList();
    expect(backups.length, 1);
    expect(await backups.first.readAsString(), '{NOT VALID JSON!!!');

    // Immutability check on fresh repo
    final cleanFile = File('${tmp.path}/clean.json');
    final cleanRepo = LocalRecordRepository(workspaceKey: 'clean', overrideFile: cleanFile);
    addTearDown(cleanRepo.dispose);
    final baseline = StudyRecord({
      'id': 'learning-baseline',
      'kind': 'learningBaseline',
      'track': 'al-2028',
      'ready': const <String>[],
      'created': '2026-12-30T00:00:00Z',
    });
    await cleanRepo.put(baseline);
    await expectLater(cleanRepo.put(baseline), throwsStateError);
    await expectLater(cleanRepo.delete('learning-baseline'), throwsStateError);
  });

  test('recordLearningBaseline is idempotent & saveCatchUpTarget enforces start <= deadline', () async {
    final tmp = await Directory.systemTemp.createTemp('sf_target_');
    addTearDown(() => tmp.delete(recursive: true));
    final ctrl = await _makeLocalController(tmp);
    addTearDown(ctrl.dispose);

    await ctrl.recordLearningBaseline();
    await Future<void>.delayed(const Duration(milliseconds: 20));
    await ctrl.recordLearningBaseline(); // must not throw immutable overwrite error
    await Future<void>.delayed(const Duration(milliseconds: 20));
    expect(ctrl.records.where((r) => r.kind == 'learningBaseline').length, 1);

    await ctrl.saveCatchUpTarget(
      title: 'Test Target',
      deadline: '2020-01-01', // before today -> clamped to >= start
      coveragePercent: 80,
      learningHoursPerPeriod: 0.75,
      revisionHoursPerPeriod: 0.25,
      bufferPercent: 10,
      revisionRounds: 1,
    );
    await Future<void>.delayed(const Duration(milliseconds: 20));
    final t = ctrl.academicTargets.first;
    expect(
      (t.data['start'] as String).compareTo(t.data['deadline'] as String) <= 0,
      isTrue,
    );
  });
}
