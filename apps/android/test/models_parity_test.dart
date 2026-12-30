import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:trululu_studyforge/models/al_logic.dart';
import 'package:trululu_studyforge/models/journey_catalog.dart';
import 'package:trululu_studyforge/models/record_models.dart';
import 'package:trululu_studyforge/models/timer_models.dart';

void main() {
  test('contract.json matches Dart StudySchema constants and 27 kinds', () {
    final raw = File('../../shared/schema/contract.json').readAsStringSync();
    final contract = jsonDecode(raw) as Map<String, dynamic>;

    expect(contract['schemaVersion'], StudySchema.backupVersion);
    expect(contract['defaultIntervals'], StudySchema.defaultIntervals);
    expect(
      (contract['kinds'] as List).cast<String>().toSet(),
      StudySchema.allKinds,
    );
    final subjects = (contract['defaultSubjects'] as List).cast<Map>();
    expect(
      subjects.map((s) => s['id']).toList(),
      StudySchema.defaultSubjects().map((s) => s.id).toList(),
    );
    expect(
      subjects.map((s) => s['title']).toList(),
      StudySchema.defaultSubjectTitles,
    );
  });

  test('parity_fixtures.json parses cleanly through BackupPayload v3', () {
    final raw =
        File('../../shared/schema/parity_fixtures.json').readAsStringSync();
    final payload = BackupPayload.parse(raw);

    expect(payload.version, 3);
    expect(payload.records.length, 12);

    final topic = payload.records.firstWhere((r) => r.kind == 'topic');
    expect(topic.learning, 'Practicing');
    expect(topic.schedule?.stage, 0);
    expect(topic.schedule?.due, '2026-12-25');

    final lesson = payload.records.firstWhere((r) => r.kind == 'lesson');
    expect(lesson.data['caughtUpDates'], {'fixture-topic-1': '2026-12-25'});

    final block = payload.records.firstWhere((r) => r.kind == 'block');
    expect(block.category, 'meal');
    expect(block.data['time'], '12:30');
    expect(block.data['minutes'], 30);

    // Re-encode and verify lossless round-trip
    final roundTrip = BackupPayload.parse(payload.encode());
    expect(roundTrip.records.length, payload.records.length);
  });

  test('Colombo time calculations match web +05:30 boundaries', () {
    // 2026-12-24 19:00 UTC == 2026-12-25 00:30 Asia/Colombo
    final instant = DateTime.parse('2026-12-24T19:00:00Z');
    expect(ColomboTime.dayKey(instant), '2026-12-25');
    expect(ColomboTime.shiftDay('2026-12-24', 7), '2026-12-31');
    expect(ColomboTime.dayDistance('2026-12-24', '2027-01-05'), 12);
    expect(ColomboTime.formatDuration(6300), '1h 45m');
    expect(ColomboTime.formatHMS(2538), '00:42:18');
  });

  test('Spaced repetition schedule matches web nextTopicSchedule rules', () {
    final confident = AlCalculations.nextTopicSchedule(
      currentStage: 1,
      outcome: 'Confident',
      reviewedOn: '2026-12-24',
    );
    expect(confident.stage, 2);
    expect(confident.intervalDays, 7);
    expect(confident.due, '2026-12-31');

    final struggled = AlCalculations.nextTopicSchedule(
      currentStage: 2,
      outcome: 'Struggled',
      reviewedOn: '2026-12-24',
    );
    expect(struggled.stage, 1);
    expect(struggled.intervalDays, 3);
    expect(struggled.due, '2026-12-27');

    final forgot = AlCalculations.nextTopicSchedule(
      currentStage: 4,
      outcome: 'Forgot',
      reviewedOn: '2026-12-24',
    );
    expect(forgot.stage, 0);
    expect(forgot.intervalDays, 1);
    expect(forgot.due, '2026-12-25');
  });

  test('Prioritize due reviews puts confirmed upcoming exam first', () {
    final raw =
        File('../../shared/schema/parity_fixtures.json').readAsStringSync();
    final payload = BackupPayload.parse(raw);
    final topics = AlCalculations.ofKind(payload.records, 'topic');
    final exams = AlCalculations.ofKind(payload.records, 'exam');

    final ranked = AlCalculations.prioritizeDueReviews(
      topics,
      exams,
      '2026-12-25',
    );
    expect(ranked.length, 1);
    expect(ranked.first.tier, 'confirmed');
    expect(ranked.first.daysToExam, 11);
  });

  test('ActiveTimerState serializes and pauses cleanly', () {
    final start = DateTime(2026, 12, 24, 16, 0).millisecondsSinceEpoch;
    final running = ActiveTimerState(
      id: 't1',
      subject: 'al-2028-subject-2',
      topicTitle: 'Kinematics',
      startedMs: start,
      runningSinceMs: start,
    );
    final paused = running.pause(start + 125000);
    expect(paused.isRunning, false);
    expect(paused.elapsedMs(start + 200000), 125000);

    final decoded = ActiveTimerState.tryDecode(paused.encode());
    expect(decoded, isNotNull);
    expect(decoded!.topicTitle, 'Kinematics');
    expect(decoded.accumulatedMs, 125000);
  });

  test('Bundled NIE A/L 2028 curriculum parses cleanly into graph', () {
    final catalog = JourneyCatalog.parse(
      pureText: File('assets/curriculum/journey-pure.txt').readAsStringSync(),
      appliedText:
          File('assets/curriculum/journey-applied.txt').readAsStringSync(),
      physicsText:
          File('assets/curriculum/journey-physics.txt').readAsStringSync(),
      chemistryText:
          File('assets/curriculum/journey-chemistry.txt').readAsStringSync(),
      termNotesText:
          File('assets/curriculum/journey-term2-notes.txt').readAsStringSync(),
      dependenciesText:
          File('assets/curriculum/journey-dependencies.txt').readAsStringSync(),
    );

    expect(catalog.unitsForSubject('al-2028-subject-2').isNotEmpty, true);
    expect(catalog.unitsForSubject('al-2028-subject-3').isNotEmpty, true);
    expect(catalog.edges.isNotEmpty, true);
  });
}
