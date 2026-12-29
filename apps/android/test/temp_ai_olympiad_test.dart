import 'package:flutter_test/flutter_test.dart';
import 'package:trululu_studyforge/models/al_logic.dart';
import 'package:trululu_studyforge/models/record_models.dart';

void main() {
  group('Temporary AI Olympiad subject', () {
    final aiTask = StudyRecord({
      'id': 'ai-task-1',
      'kind': 'task',
      'track': 'al-2028',
      'subject': StudySchema.aiOlympiadSubjectId,
      'title': 'Solve graph theory set',
      'date': '2026-12-30',
      'priority': 'High',
      'created': '2026-12-29T10:00:00.000Z',
    });

    final aiSession = StudyRecord({
      'id': 'ai-session-1',
      'kind': 'session',
      'track': 'al-2028',
      'subject': StudySchema.aiOlympiadSubjectId,
      'started': '2026-12-29T11:00:00.000Z',
      'ended': '2026-12-29T12:00:00.000Z',
      'seconds': 3600,
      'paused': 0,
      'mode': 'Stopwatch',
      'classification': 'independent-study',
      'created': '2026-12-29T12:00:00.000Z',
    });

    final blockedTopic = StudyRecord({
      'id': 'ai-topic-blocked',
      'kind': 'topic',
      'track': 'al-2028',
      'subject': StudySchema.aiOlympiadSubjectId,
      'title': 'Should stay out of A/L syllabus',
      'status': 'Not started',
      'mastery': 'Untested',
      'difficulty': 'Medium',
      'order': 0,
      'created': '2026-12-29T10:00:00.000Z',
    });

    final blockedLesson = StudyRecord({
      'id': 'ai-lesson-blocked',
      'kind': 'lesson',
      'track': 'al-2028',
      'subject': StudySchema.aiOlympiadSubjectId,
      'source': 'school',
      'date': '2026-12-29',
      'attendance': 'missed',
      'topicIds': <String>[],
      'caughtUpTopicIds': <String>[],
      'created': '2026-12-29T10:00:00.000Z',
    });

    test('active through 2027-01-24 inclusive and hidden afterward', () {
      final alSubjects = StudySchema.defaultSubjects();
      final activeList = StudySchema.plannableSubjects(alSubjects, '2027-01-24');
      expect(
        activeList.any((s) => s.id == StudySchema.aiOlympiadSubjectId),
        isTrue,
      );

      final expiredList = StudySchema.plannableSubjects(alSubjects, '2027-01-25');
      expect(
        expiredList.any((s) => s.id == StudySchema.aiOlympiadSubjectId),
        isFalse,
      );

      // Existing historical task can still be edited safely after expiry
      final keptForEdit = StudySchema.plannableSubjects(
        alSubjects,
        '2027-01-25',
        includeSubjectId: StudySchema.aiOlympiadSubjectId,
      );
      expect(
        keptForEdit.any((s) => s.id == StudySchema.aiOlympiadSubjectId),
        isTrue,
      );
    });

    test('alOnly excludes AI Olympiad while workspaceOnly keeps only work/time items', () {
      final all = [
        ...StudySchema.defaultSubjects(),
        aiTask,
        aiSession,
        blockedTopic,
        blockedLesson,
      ];

      final al = AlCalculations.alOnly(all);
      expect(AlCalculations.ofKind(al, 'task'), isEmpty);
      expect(AlCalculations.ofKind(al, 'session'), isEmpty);
      expect(AlCalculations.ofKind(al, 'topic'), isEmpty);
      expect(AlCalculations.ofKind(al, 'lesson'), isEmpty);

      final ws = AlCalculations.workspaceOnly(all);
      expect(AlCalculations.ofKind(ws, 'task').map((t) => t.id), ['ai-task-1']);
      expect(
        AlCalculations.ofKind(ws, 'session').map((s) => s.id),
        ['ai-session-1'],
      );
      expect(AlCalculations.ofKind(ws, 'topic'), isEmpty);
      expect(AlCalculations.ofKind(ws, 'lesson'), isEmpty);
    });

    test('AI Olympiad sessions contribute to total study time on Colombo day', () {
      expect(
        AlCalculations.secondsForDay([aiSession], '2026-12-29'),
        3600,
      );
      final bySubject = AlCalculations.subjectSecondsForDay([aiSession], '2026-12-29');
      expect(bySubject[StudySchema.aiOlympiadSubjectId], 3600);
    });
  });
}
