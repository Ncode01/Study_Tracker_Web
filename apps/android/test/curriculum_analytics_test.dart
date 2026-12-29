import 'package:flutter_test/flutter_test.dart';
import 'package:trululu_studyforge/models/al_logic.dart';
import 'package:trululu_studyforge/models/curriculum_analytics.dart';
import 'package:trululu_studyforge/models/record_models.dart';

void main() {
  test('CurriculumPeriods uses official NIE totals for Physics and Chemistry', () {
    expect(CurriculumPeriods.physicsUnits.reduce((a, b) => a + b), 600);
    expect(CurriculumPeriods.chemistryUnits.reduce((a, b) => a + b), 600);
    // Reconciled Grade 12 Chemistry competency-level allocations (sum = 244)
    expect(CurriculumPeriods.chemistryLessons[0], [6, 3, 8, 6, 12]);
    expect(CurriculumPeriods.chemistryLessons[1], [14, 11, 10]);
    expect(CurriculumPeriods.chemistryLessons[2], [9, 10, 18]);
    expect(CurriculumPeriods.chemistryPools['chemistry/4.1']!.periods, 1);
    expect(CurriculumPeriods.chemistryPools['chemistry/4.2']!.periods, 10);
    expect(CurriculumPeriods.chemistryPools['chemistry/4.3']!.periods, 7);
    expect(CurriculumPeriods.chemistryPools['chemistry/4.4']!.periods, 6);
    expect(CurriculumPeriods.chemistryPools['chemistry/4.5']!.periods, 8);
    expect(CurriculumPeriods.chemistryPools['chemistry/5.1']!.periods, 4);
    expect(CurriculumPeriods.chemistryPools['chemistry/5.2']!.periods, 22);
    expect(CurriculumPeriods.chemistryPools['chemistry/5.3']!.periods, 10);
    expect(CurriculumPeriods.chemistryPools['chemistry/5.4']!.periods, 5);
    expect(CurriculumPeriods.chemistryPools['chemistry/6.1']!.periods, 10);
    expect(CurriculumPeriods.chemistryPools['chemistry/6.2']!.periods, 24);
    expect(CurriculumPeriods.chemistryPools['chemistry/6.3']!.periods, 8);
    expect(CurriculumPeriods.chemistryPools['chemistry/6.4']!.periods, 8);
    expect(CurriculumPeriods.chemistryPools['chemistry/6.5']!.periods, 6);
    expect(CurriculumPeriods.chemistryPools['chemistry/6.6']!.periods, 8);
    expect(CurriculumPeriods.physicsLessons[1].reduce((a, b) => a + b), 110);
    expect(CurriculumPeriods.mathsPeriods['pure/1.1–1.2'], 2);
    expect(CurriculumPeriods.mathsPeriods['applied/5.1–5.9'], 18);
  });

  test('Chemistry Unit 1 CSV titles always allocate exact 35.0 periods', () {
    final unit = StudyRecord({
      'id': 'chem-u1',
      'kind': 'topic',
      'track': 'al-2028',
      'subject': 'al-2028-subject-3',
      'title': 'Unit 01 Atomic Structure',
      'learning': 'Not started',
      'created': '2026-12-01T00:00:00Z',
    });
    const titles = [
      'Cathode and positive rays',
      'Atomic particles and atomic models',
      'Atomic number, mass number and nuclides',
      'Isotopes and relative atomic mass',
      'Electromagnetic radiation and photons',
      'Wave-particle duality',
      'Bohr model and hydrogen spectrum',
      'Successive ionisation energies',
      'Quantum numbers and atomic orbitals',
      'Principles of electronic configuration (Aufbau/Pauli/Hund)',
      'Ground-state electronic configurations (Z=1 to 54 and ions)',
      'Periodic table blocks and periodic trends',
    ];
    final leaves = [
      for (var i = 0; i < titles.length; i++)
        StudyRecord({
          'id': 'c1-$i',
          'kind': 'topic',
          'track': 'al-2028',
          'subject': 'al-2028-subject-3',
          'parent': 'chem-u1',
          'title': titles[i],
          'learning': 'Not started',
          'created': '2026-12-01T00:00:00Z',
        }),
    ];
    final index = TopicIndex([unit, ...leaves]);
    final alloc = CurriculumPeriods.allocateAll(leaves, index, null);
    final sum = alloc.values.reduce((a, b) => a + b);
    expect(sum, closeTo(35.0, 0.001));
    // Verify CL 1.5 specifically gets 12p (not 2.9p)
    expect(alloc['c1-11'], closeTo(12.0, 0.001));
  });

  test('CatchUpAnalytics guarantees exact unit total even with custom title', () {
    final unit = StudyRecord({
      'id': 'chem-u1',
      'kind': 'topic',
      'track': 'al-2028',
      'subject': 'al-2028-subject-3',
      'title': 'Unit 1 Atomic Structure',
      'learning': 'Not started',
      'created': '2026-12-01T00:00:00Z',
    });
    final leaves = [
      StudyRecord({
        'id': 'u1-a',
        'kind': 'topic',
        'track': 'al-2028',
        'subject': 'al-2028-subject-3',
        'parent': 'chem-u1',
        'title': 'Cathode and positive rays',
        'learning': 'Not started',
        'created': '2026-12-01T00:00:00Z',
      }),
      StudyRecord({
        'id': 'u1-b',
        'kind': 'topic',
        'track': 'al-2028',
        'subject': 'al-2028-subject-3',
        'parent': 'chem-u1',
        'title': 'Custom renamed sub-topic',
        'learning': 'Not started',
        'created': '2026-12-01T00:00:00Z',
      }),
    ];
    final alloc =
        CurriculumPeriods.allocateAll(leaves, TopicIndex([unit, ...leaves]), null);
    expect(alloc.values.reduce((a, b) => a + b), closeTo(35.0, 0.001));
  });

  test('CatchUpAnalytics burndown tracks missed debt, not whole syllabus', () {
    const today = '2026-12-24';
    const deadline = '2027-01-23'; // 30 days left
    final topics = [
      StudyRecord({
        'id': 't1',
        'kind': 'topic',
        'track': 'al-2028',
        'subject': 'al-2028-subject-2',
        'title': 'Measurement',
        'learning': 'Confident',
        'created': '2026-12-01T00:00:00Z',
      }),
      StudyRecord({
        'id': 't2',
        'kind': 'topic',
        'track': 'al-2028',
        'subject': 'al-2028-subject-2',
        'title': 'Mechanics',
        'learning': 'Not started',
        'created': '2026-12-01T00:00:00Z',
      }),
      StudyRecord({
        'id': 't3',
        'kind': 'topic',
        'track': 'al-2028',
        'subject': 'al-2028-subject-2',
        'title': 'Future untaught topic',
        'learning': 'Not started',
        'created': '2026-12-01T00:00:00Z',
      }),
    ];
    final lessons = [
      StudyRecord({
        'id': 'l1',
        'kind': 'lesson',
        'track': 'al-2028',
        'subject': 'al-2028-subject-2',
        'source': 'school',
        'date': '2026-12-10',
        'attendance': 'missed',
        'topicIds': ['t2'],
        'caughtUpTopicIds': const <String>[],
        'created': '2026-12-10T00:00:00Z',
      }),
    ];
    final sessions = [
      StudyRecord({
        'id': 's1',
        'kind': 'session',
        'track': 'al-2028',
        'subject': 'al-2028-subject-2',
        'started': '2026-12-22T10:00:00Z',
        'ended': '2026-12-22T12:00:00Z',
        'seconds': 7200,
        'paused': 0,
        'classification': 'independent-study',
        'created': '2026-12-22T12:00:00Z',
      }),
    ];

    final baseline = CatchUpAnalytics.compute(
      today: today,
      target: const CatchUpTargetConfig(
        title: 'Grade 12 2nd Term',
        deadline: deadline,
        coveragePercent: 100,
      ),
      topics: topics,
      topicIndex: TopicIndex(topics),
      lessonIndex: LessonIndex(lessons),
      sessions: sessions,
      learningEvidence: const [],
      topicReviews: const [],
      preferences: StudySchema.defaultPreferences(),
      catalog: null,
      matchesSubject: (_) => true,
      historyDays: 14,
      extraDailyMinutes: 0,
    );

    expect(baseline.totalPeriods, 3.0);
    expect(baseline.readyPeriods, 1.0);
    // Only t2 is missed debt (1.0), NOT t3 (untaught future syllabus)!
    expect(baseline.catchUpDebtPeriods, 1.0);
    expect(baseline.remainingPeriods, 1.0);
    expect(baseline.daysLeft, 30);
    expect(baseline.burndownActual[baseline.todayIndex], 1.0);
    expect(baseline.burndownTargetLine[baseline.todayIndex], 1.0);
    expect(baseline.burndownTargetLine.last, 0.0);
    expect(baseline.coverageReadyLine[baseline.todayIndex], closeTo(33.3, 0.1));
    expect(baseline.coverageSchoolLine[baseline.todayIndex], closeTo(33.3, 0.1));
    expect(baseline.cumulativeStudyHours[baseline.todayIndex], 2.0);

    final boosted = CatchUpAnalytics.compute(
      today: today,
      target: const CatchUpTargetConfig(
        title: 'Grade 12 2nd Term',
        deadline: deadline,
        coveragePercent: 100,
      ),
      topics: topics,
      topicIndex: TopicIndex(topics),
      lessonIndex: LessonIndex(lessons),
      sessions: sessions,
      learningEvidence: const [],
      topicReviews: const [],
      preferences: StudySchema.defaultPreferences(),
      catalog: null,
      matchesSubject: (_) => true,
      historyDays: 14,
      extraDailyMinutes: 60,
    );

    // Extra 60m/day finishes strictly earlier or on the same day than baseline
    expect(boosted.scenarioEtaDate != null, isTrue);
    expect(
      boosted.scenarioEtaDate!.compareTo(baseline.observedEtaDate!) <= 0,
      isTrue,
    );
  });

  test('JournalAnalytics computes Today pace, references, and range breakdown', () {
    const today = '2026-12-27';
    final prefs = StudyRecord({
      ...StudySchema.defaultPreferences().data,
      'dailyTargetMinutes': 240, // 4h daily target
    });
    final sessions = [
      // Historical best day: 2026-12-25 = 4.0h
      StudyRecord({
        'id': 's-best',
        'kind': 'session',
        'track': 'al-2028',
        'subject': 'al-2028-subject-2',
        'started': '2026-12-25T10:30:00Z', // 16:00 Colombo
        'ended': '2026-12-25T14:30:00Z', // 20:00 Colombo
        'seconds': 14400,
        'paused': 0,
        'mode': 'Stopwatch',
        'classification': 'independent-study',
        'created': '2026-12-25T14:30:00Z',
      }),
      // Historical day: 2026-12-26 = 2.0h independent + 1.5h formal class
      StudyRecord({
        'id': 's-yday',
        'kind': 'session',
        'track': 'al-2028',
        'subject': 'al-2028-subject-2',
        'started': '2026-12-26T10:30:00Z',
        'ended': '2026-12-26T12:30:00Z',
        'seconds': 7200,
        'paused': 600,
        'mode': 'Stopwatch',
        'classification': 'independent-study',
        'created': '2026-12-26T12:30:00Z',
      }),
      StudyRecord({
        'id': 's-class',
        'kind': 'session',
        'track': 'al-2028',
        'subject': 'al-2028-subject-2',
        'started': '2026-12-26T04:30:00Z',
        'ended': '2026-12-26T06:00:00Z',
        'seconds': 5400,
        'paused': 0,
        'mode': 'Manual',
        'classification': 'formal-class',
        'created': '2026-12-26T06:00:00Z',
      }),
      // Today so far (16:00-17:30 Colombo = 1.5h studied)
      StudyRecord({
        'id': 's-today',
        'kind': 'session',
        'track': 'al-2028',
        'subject': 'al-2028-subject-2',
        'started': '2026-12-27T10:30:00Z',
        'ended': '2026-12-27T12:00:00Z',
        'seconds': 5400,
        'paused': 600,
        'mode': 'Stopwatch',
        'classification': 'independent-study',
        'created': '2026-12-27T12:00:00Z',
      }),
    ];
    final tasks = [
      StudyRecord({
        'id': 't-today',
        'kind': 'task',
        'track': 'al-2028',
        'subject': 'al-2028-subject-2',
        'title': 'Waves practice',
        'date': today,
        'startMinute': 960,
        'slotMinutes': 120,
        'priority': 'Normal',
        'created': '2026-12-27T01:00:00Z',
      }),
    ];

    // Explicit PlannerDay window (16:00-22:00, 4h target) on Sunday 2026-12-27
    final plannerDay = StudyRecord({
      'id': 'planner-day-$today',
      'kind': 'plannerDay',
      'track': 'al-2028',
      'date': today,
      'startMinute': 16 * 60,
      'endMinute': 22 * 60,
      'focusBudgetMinutes': 240,
      'blockMinutes': 45,
      'breakMinutes': 10,
      'created': '2026-12-27T01:00:00Z',
    });

    // Check at 19:00 Colombo (1140 min) -> 3h into 16:00-22:00 window (6h total)
    final pace = JournalAnalytics.computeTodayPace(
      sessions: sessions,
      day: today,
      today: today,
      prefs: prefs,
      plannerDay: plannerDay,
      nowMinutesOverride: 19 * 60,
    );
    expect(pace.actualSoFarHours, 1.5);
    expect(pace.targetHours, 4.0);
    expect(pace.bestDayHours, 4.0);
    expect(pace.bestDayDate, '2026-12-25');
    expect(pace.activeDayCount, 2); // Prior active days only (excludes today)
    expect(pace.avgDayHours, closeTo(3.0, 0.01)); // (4.0 + 2.0) / 2
    // Verify Best & Avg curves are fitted hour-by-hour (not flat horizontal lines)
    expect(pace.bestDayCurve.first, closeTo(0.0, 0.01));
    expect(pace.bestDayCurve.last, closeTo(4.0, 0.01));
    expect(pace.avgDayCurve.first, closeTo(0.0, 0.01));
    expect(pace.avgDayCurve.last, closeTo(3.0, 0.01));
    // Pace = 1.5h / 3h = 30m/h -> projects 3.0h by 22:00 (< 4.0h target)
    expect(pace.currentPaceMinPerHr, closeTo(30.0, 0.1));
    expect(pace.projectedEndHours, closeTo(3.0, 0.01));
    // Need 2.5h more in 3h remaining = 50m/h
    expect(pace.neededPaceMinPerHr, closeTo(50.0, 0.1));
    expect(pace.statusLabel, 'Behind pace');

    final range = JournalAnalytics.computeRange(
      days: ['2026-12-25', '2026-12-26', today],
      sessions: sessions,
      tasks: tasks,
      plannerDays: const [],
      prefs: prefs,
      today: today,
      matchesSubject: (_) => true,
    );
    expect(range.currentStreakDays, 3);
    expect(range.bestStreakDays, 3);
    expect(range.totalPlannedHours, 2.0);
    expect(range.totalIndependentHours, closeTo(7.5, 0.01));
    expect(range.totalFormalClassHours, closeTo(1.5, 0.01));
    expect(range.totalAcademicHours, closeTo(9.0, 0.01));
    expect(range.focusPurityPct, isNotNull);
    expect(range.targetHitDays, 1);
  });

  test('subjectSecondsForDay respects intervals and future dates never corrupt pace', () {
    const today = '2026-12-28';
    const day = '2026-12-27';
    final pausedSession = StudyRecord({
      'id': 's-iv',
      'kind': 'session',
      'track': 'al-2028',
      'subject': 'al-2028-subject-2',
      'started': '2026-12-27T04:30:00Z', // 10:00 Colombo
      'ended': '2026-12-27T07:30:00Z', // 13:00 Colombo (3h span)
      'seconds': 3600, // 1h active only
      'paused': 7200,
      'mode': 'Stopwatch',
      'classification': 'independent-study',
      'intervals': [
        {
          'start': '2026-12-27T04:30:00Z', // 10:00-11:00 Colombo
          'end': '2026-12-27T05:30:00Z',
        },
      ],
      'created': '2026-12-27T07:30:00Z',
    });
    final futureSession = StudyRecord({
      'id': 's-future',
      'kind': 'session',
      'track': 'al-2028',
      'subject': 'al-2028-subject-2',
      'started': '2026-12-30T04:30:00Z',
      'ended': '2026-12-30T10:30:00Z',
      'seconds': 21600,
      'paused': 0,
      'classification': 'independent-study',
      'created': '2026-12-30T10:30:00Z',
    });
    final bySubj = AlCalculations.subjectSecondsForDay([pausedSession], day);
    final total = AlCalculations.secondsForDay([pausedSession], day);
    expect(bySubj['al-2028-subject-2'], total);
    expect(total, 3600);

    // Best day had morning session (10:00); window expands so curve starts at 0.0h!
    final pace = JournalAnalytics.computeTodayPace(
      sessions: [pausedSession, futureSession],
      day: today,
      today: today,
      prefs: StudySchema.defaultPreferences(),
      nowMinutesOverride: 17 * 60,
    );
    expect(pace.bestDayDate, day);
    expect(pace.bestDayHours, 1.0); // Future 6h session ignored!
    expect(pace.bestDayCurve.first, 0.0);
    expect(pace.bestDayCurve.last, 1.0);
  });

  test('CatchUpAnalytics deducts caught-up, dismissed, and attended topics & live preview works', () {
    const today = '2026-12-28';
    const deadline = '2027-01-20';
    final tCaught = StudyRecord({
      'id': 't-caught',
      'kind': 'topic',
      'track': 'al-2028',
      'subject': 'al-2028-subject-2',
      'title': 'Caught up topic',
      'learning': 'Not started',
      'created': '2026-12-01T00:00:00Z',
    });
    final tOpen = StudyRecord({
      'id': 't-open',
      'kind': 'topic',
      'track': 'al-2028',
      'subject': 'al-2028-subject-2',
      'title': 'Still open topic',
      'learning': 'Not started',
      'created': '2026-12-01T00:00:00Z',
    });
    final tDismissed = StudyRecord({
      'id': 't-dismissed',
      'kind': 'topic',
      'track': 'al-2028',
      'subject': 'al-2028-subject-2',
      'title': 'Dismissed topic',
      'learning': 'Not started',
      'created': '2026-12-01T00:00:00Z',
    });
    final lessons = [
      StudyRecord({
        'id': 'l-missed',
        'kind': 'lesson',
        'track': 'al-2028',
        'subject': 'al-2028-subject-2',
        'source': 'school',
        'date': '2026-12-26',
        'attendance': 'missed',
        'topicIds': ['t-caught', 't-open'],
        'caughtUpTopicIds': ['t-caught'],
        'created': '2026-12-26T00:00:00Z',
      }),
      StudyRecord({
        'id': 'l-dismissed',
        'kind': 'lesson',
        'track': 'al-2028',
        'subject': 'al-2028-subject-2',
        'source': 'tuition',
        'date': '2026-12-25',
        'attendance': 'missed',
        'recoveryDismissedOn': '2026-12-27',
        'topicIds': ['t-dismissed'],
        'caughtUpTopicIds': const <String>[],
        'created': '2026-12-25T00:00:00Z',
      }),
    ];
    final topics = [tCaught, tOpen, tDismissed];
    final res = CatchUpAnalytics.compute(
      today: today,
      target: const CatchUpTargetConfig(title: 'Test', deadline: deadline),
      topics: topics,
      topicIndex: TopicIndex(topics),
      lessonIndex: LessonIndex(lessons),
      sessions: const [],
      learningEvidence: const [],
      topicReviews: const [],
      preferences: StudySchema.defaultPreferences(),
      catalog: null,
      matchesSubject: (_) => true,
      historyDays: 7,
    );
    // ONLY t-open remains in debt (1.0p); t-caught & t-dismissed are deducted!
    expect(res.catchUpDebtPeriods, 1.0);
    expect(res.burndownActual[res.todayIndex], 1.0);
    // Yesterday shows 2.0p (t-caught + t-open) dropping to 1.0p today!
    expect(res.burndownActual[res.todayIndex - 1], 2.0);
    // t-caught counts IMMEDIATELY in coverage/breakdown without waiting for Confident!
    expect(res.readyPeriods, 1.0);
    expect(res.coverageReadyLine[res.todayIndex], closeTo(33.3, 0.1));
    expect(res.coverageReadyLine[res.todayIndex - 1], closeTo(0.0, 0.1));
    // Observed pace includes caught-up topic so projection slopes downward!
    expect(res.observedPeriodsPerWeek, greaterThan(0));
    expect(res.burndownObservedProjection[res.todayIndex], 1.0);
    expect(res.burndownObservedProjection.last!, lessThan(1.0));
    expect(res.breakdowns.first.readyPeriods, 1.0);
    expect(res.breakdowns.first.taughtDebtPeriods, 1.0);

    // Live active timer preview adds +0.5h cleanly without mutating sessions
    final livePace = JournalAnalytics.computeTodayPace(
      sessions: const [],
      day: today,
      today: today,
      prefs: StudySchema.defaultPreferences(),
      nowMinutesOverride: 18 * 60,
      liveActiveSeconds: 1800,
    );
    expect(livePace.actualSoFarHours, closeTo(0.5, 0.01));
    expect(livePace.actualHours[livePace.nowIndex], closeTo(0.5, 0.01));
  });

  test('computeTodayPace keeps Best day and Average invariant when switching days', () {
    const today = '2026-12-29';
    final sessions = [
      StudyRecord({
        'id': 's-best',
        'kind': 'session',
        'track': 'al-2028',
        'subject': 'al-2028-subject-2',
        'started': '2026-12-25T10:30:00Z', // 16:00 Colombo
        'ended': '2026-12-25T16:30:00Z', // 22:00 Colombo (6h)
        'seconds': 6 * 3600,
        'paused': 0,
        'mode': 'Stopwatch',
        'classification': 'independent-study',
        'created': '2026-12-25T16:30:00Z',
      }),
      StudyRecord({
        'id': 's-mid',
        'kind': 'session',
        'track': 'al-2028',
        'subject': 'al-2028-subject-2',
        'started': '2026-12-26T10:30:00Z', // 16:00 Colombo
        'ended': '2026-12-26T13:30:00Z', // 19:00 Colombo (3h)
        'seconds': 3 * 3600,
        'paused': 0,
        'mode': 'Stopwatch',
        'classification': 'independent-study',
        'created': '2026-12-26T13:30:00Z',
      }),
      StudyRecord({
        'id': 's-low',
        'kind': 'session',
        'track': 'al-2028',
        'subject': 'al-2028-subject-2',
        'started': '2026-12-27T10:30:00Z', // 16:00 Colombo
        'ended': '2026-12-27T12:30:00Z', // 18:00 Colombo (2h)
        'seconds': 2 * 3600,
        'paused': 0,
        'mode': 'Stopwatch',
        'classification': 'independent-study',
        'created': '2026-12-27T12:30:00Z',
      }),
      // Incomplete today (1h) should not drag down the completed-day average
      StudyRecord({
        'id': 's-today',
        'kind': 'session',
        'track': 'al-2028',
        'subject': 'al-2028-subject-2',
        'started': '2026-12-29T03:00:00Z', // 08:30 Colombo
        'ended': '2026-12-29T04:00:00Z', // 09:30 Colombo (1h)
        'seconds': 3600,
        'paused': 0,
        'mode': 'Stopwatch',
        'classification': 'independent-study',
        'created': '2026-12-29T04:00:00Z',
      }),
    ];

    final prefs = StudySchema.defaultPreferences();
    for (final day in ['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', today]) {
      final pace = JournalAnalytics.computeTodayPace(
        sessions: sessions,
        day: day,
        today: today,
        prefs: prefs,
        nowMinutesOverride: 10 * 60,
      );
      expect(pace.bestDayDate, '2026-12-25', reason: 'bestDayDate shifted on $day');
      expect(pace.bestDayHours, 6.0, reason: 'bestDayHours shifted on $day');
      expect(pace.activeDayCount, 3, reason: 'activeDayCount shifted on $day');
      expect(pace.avgDayHours, closeTo(11.0 / 3.0, 0.01),
          reason: 'avgDayHours shifted on $day');
      expect(pace.bestDayCurve.last, closeTo(6.0, 0.01),
          reason: 'bestDayCurve peak shifted on $day');
      expect(pace.avgDayCurve.last, closeTo(11.0 / 3.0, 0.01),
          reason: 'avgDayCurve end shifted on $day');
    }
  });
}
