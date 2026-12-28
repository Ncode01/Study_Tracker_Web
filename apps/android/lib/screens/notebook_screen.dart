import 'dart:async';
import 'dart:io';
import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../data/workspace_controller.dart';
import '../models/al_logic.dart';
import '../models/curriculum_analytics.dart';
import '../models/record_models.dart';
import '../theme/analytics_charts.dart';
import '../theme/paper_widgets.dart';
import '../theme/trululu_theme.dart';
import 'app_shell.dart';
import 'settings_screen.dart';
import 'topic_detail_screen.dart';

/// Screen 9: Notebook (Journal & Intelligence) — full parity with web
/// `src/notebook-intelligence.tsx` and `src/assessments.tsx`.
class NotebookScreen extends StatefulWidget {
  const NotebookScreen({super.key});

  @override
  State<NotebookScreen> createState() => NotebookScreenState();
}

class NotebookScreenState extends State<NotebookScreen>
    with WidgetsBindingObserver {
  String _tab = 'journal'; // journal | coverage | catchup | performance | revision | papers
  String _range = '7'; // 7 | 14 | 30 | week | month
  String _subjectFilter = 'all'; // all | combined-maths | al-2028-subject-X
  int _squareUnitMins = 30; // 15 | 30 | 60
  bool _gapsOnly = false;
  String? _selectedDay;
  String? _lastSeenToday;
  int _extraDailyMinutes = 0; // What-if scenario slider for catch-up projections
  final Set<String> _expandedCatchupUnits = {};
  Timer? _liveClockTimer;
  bool _isForeground = true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _syncLiveTimer();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _isForeground = state == AppLifecycleState.resumed;
    _syncLiveTimer();
  }

  /// Lightweight 1-minute tick (pauses automatically off-tab / backgrounded).
  /// Keeps Today's `Now` marker, pace projection, and active timer preview live
  /// with virtually zero CPU or battery cost.
  void _syncLiveTimer() {
    final shouldRun = _isForeground && _tab == 'journal';
    if (shouldRun && _liveClockTimer == null) {
      _liveClockTimer = Timer.periodic(const Duration(minutes: 1), (_) {
        if (mounted) setState(() {});
      });
    } else if (!shouldRun && _liveClockTimer != null) {
      _liveClockTimer?.cancel();
      _liveClockTimer = null;
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _liveClockTimer?.cancel();
    super.dispose();
  }

  /// Allows other tabs (Planner) to open a specific Notebook sub-tab directly.
  void selectTab(String tab) {
    if (_tab == tab) return;
    setState(() => _tab = tab);
    _syncLiveTimer();
  }

  bool _matchesSubject(String? subjectId) {
    if (_subjectFilter == 'all') return true;
    if (_subjectFilter == 'combined-maths') {
      return subjectId == 'al-2028-subject-0' ||
          subjectId == 'al-2028-subject-1';
    }
    return subjectId == _subjectFilter;
  }

  Future<void> _exportPapersCsv(
      BuildContext context, WorkspaceController ctrl) async {
    final buf = StringBuffer('Date,Subject,Title,Paper,Term,Score,Max,Percent\n');
    for (final p in ctrl.assessments) {
      final pct = (p.score != null && p.maximum != null && p.maximum! > 0)
          ? ((p.score! / p.maximum!) * 100).toStringAsFixed(1)
          : '';
      buf.writeln(
        '${p.date ?? ''},"${p.subject ?? ''}","${(p.title ?? '').replaceAll('"', '""')}","${p.paper ?? ''}","${p.term ?? ''}",${p.score ?? ''},${p.maximum ?? ''},$pct',
      );
    }
    final dir = await getTemporaryDirectory();
    final file = File('${dir.path}/studyforge-papers-${ctrl.today}.csv');
    await file.writeAsString(buf.toString());
    await SharePlus.instance.share(
      ShareParams(files: [XFile(file.path)], subject: 'StudyForge Papers CSV'),
    );
  }

  Future<void> _showAddAssessmentDialog(BuildContext context) async {
    final ctrl = WorkspaceScope.of(context);
    var subjectId = 'al-2028-subject-2';
    var paper = 'Class weekly paper';
    String? term;

    final result = await showManagedDialog<({
      String title,
      String score,
      String max,
      String date,
    })>(
      context: context,
      builder: (ctx, scope) {
        final titleCtrl = scope.controller('title');
        final scoreCtrl = scope.controller('score');
        final maxCtrl = scope.controller('max', text: '100');
        final dateCtrl = scope.controller('date', text: ctrl.today);
        return StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: const Text('Record paper / assessment'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<String>(
                  initialValue: subjectId,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Subject'),
                  items: const [
                    DropdownMenuItem(
                        value: 'al-2028-subject-0', child: Text('Pure Maths')),
                    DropdownMenuItem(
                        value: 'al-2028-subject-1',
                        child: Text('Applied Maths')),
                    DropdownMenuItem(
                        value: 'al-2028-subject-2', child: Text('Physics')),
                    DropdownMenuItem(
                        value: 'al-2028-subject-3', child: Text('Chemistry')),
                  ],
                  onChanged: (v) =>
                      setLocal(() => subjectId = v ?? 'al-2028-subject-2'),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: paper,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Paper type'),
                  items: StudySchema.papers
                      .map((p) => DropdownMenuItem(value: p, child: Text(p)))
                      .toList(),
                  onChanged: (v) => setLocal(() {
                    paper = v ?? 'Class weekly paper';
                    term = paper == 'Class weekly paper' ? null : 'Term 1';
                  }),
                ),
                if (paper != 'Class weekly paper') ...[
                  const SizedBox(height: 10),
                  DropdownButtonFormField<String>(
                    initialValue: term ?? 'Term 1',
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Term'),
                    items: StudySchema.terms
                        .map((t) => DropdownMenuItem(value: t, child: Text(t)))
                        .toList(),
                    onChanged: (v) => setLocal(() => term = v ?? 'Term 1'),
                  ),
                ],
                const SizedBox(height: 10),
                TextField(
                  controller: titleCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Title (optional)',
                    hintText: 'Auto-named if blank',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: dateCtrl,
                  decoration:
                      const InputDecoration(labelText: 'Date (YYYY-MM-DD)'),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: scoreCtrl,
                        keyboardType: const TextInputType.numberWithOptions(
                            decimal: true),
                        decoration: const InputDecoration(
                            labelText: 'Score (optional)'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        controller: maxCtrl,
                        keyboardType: const TextInputType.numberWithOptions(
                            decimal: true),
                        decoration: const InputDecoration(labelText: 'Max'),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
                onPressed: () => safePop(ctx),
                child: const Text('Cancel')),
            FilledButton(
                onPressed: () => safePop(ctx, (
                      title: titleCtrl.text.trim(),
                      score: scoreCtrl.text.trim(),
                      max: maxCtrl.text.trim(),
                      date: dateCtrl.text.trim(),
                    )),
                child: const Text('Save')),
          ],
        ),
        );
      },
    );
    if (result != null && context.mounted) {
      final score = double.tryParse(result.score);
      final max = double.tryParse(result.max);
      final date = result.date.isEmpty ? ctrl.today : result.date;
      final subjName = context.trululu.subjectShortLabel(subjectId);
      final title = result.title.isEmpty
          ? [paper, ?term, subjName, date].join(' · ')
          : result.title;
      await ctrl.saveAssessment(
        subjectId: subjectId,
        title: title,
        date: date,
        paper: paper,
        term: term,
        score: (score != null && max != null && max > 0 && score >= 0 && score <= max)
            ? score
            : null,
        maximum: (score != null && max != null && max > 0 && score >= 0 && score <= max)
            ? max
            : null,
        correction: paper == 'Class weekly paper' ? <String, dynamic>{} : null,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final ctrl = WorkspaceScope.of(context);
    final today = ctrl.today;
    // Reset stale day selection when Colombo midnight rolls over so the chart
    // never gets stuck showing yesterday's data.
    if (_lastSeenToday != null && _lastSeenToday != today) {
      _selectedDay = null;
    }
    _lastSeenToday = today;

    final filteredSessions = ctrl.sessions
        .where((s) => _matchesSubject(s.subject))
        .toList();
    final List<String> days;
    if (_range == 'week') {
      final start = ColomboTime.weekStart(today);
      final span = (ColomboTime.dayDistance(start, today) + 1).clamp(1, 7);
      days = List.generate(span, (i) => ColomboTime.shiftDay(start, i));
    } else if (_range == 'month') {
      final start = '${today.substring(0, 7)}-01';
      final span = (ColomboTime.dayDistance(start, today) + 1).clamp(1, 31);
      days = List.generate(span, (i) => ColomboTime.shiftDay(start, i));
    } else {
      final dayCount = _range == '14'
          ? 14
          : _range == '30'
              ? 30
              : 7;
      days = List.generate(
        dayCount,
        (i) => ColomboTime.shiftDay(today, i - (dayCount - 1)),
      );
    }
    // Keep selected day inside the active range (falls back to today).
    final activeDay =
        (_selectedDay != null && days.contains(_selectedDay)) ? _selectedDay! : today;

    final indSecs = AlCalculations.secondsForDay(filteredSessions, activeDay,
        classification: 'independent-study');
    final clsSecs = AlCalculations.secondsForDay(filteredSessions, activeDay,
        classification: 'formal-class');
    final papSecs = AlCalculations.secondsForDay(filteredSessions, activeDay,
        classification: 'supervised-paper');

    final filteredPapers = ctrl.assessments
        .where((p) => _matchesSubject(p.subject))
        .toList()
      ..sort((a, b) => (b.date ?? '').compareTo(a.date ?? ''));
    final scoredPapers = filteredPapers
        .where((p) => p.score != null && p.maximum != null && p.maximum! > 0)
        .toList();
    final avgPct = scoredPapers.isEmpty
        ? null
        : scoredPapers
                .map((p) => (p.score! / p.maximum!) * 100)
                .reduce((a, b) => a + b) /
            scoredPapers.length;

    final baseline = ctrl.learningBaselines.firstOrNull;

    final catchupRows = <({
      String lessonTitle,
      String date,
      String topicId,
      String subjectId,
      String topicTitle,
    })>[];
    final seenCatchupTopicIds = <String>{};
    for (final lesson in ctrl.lessons) {
      if (lesson.attendance != 'missed' || lesson.recoveryDismissedOn != null) {
        continue;
      }
      if (!_matchesSubject(lesson.subject)) continue;
      for (final tid in lesson.topicIds) {
        if (lesson.caughtUpTopicIds.contains(tid)) continue;
        if (seenCatchupTopicIds.contains(tid)) continue;
        final t = ctrl.topicIndex.byId[tid];
        if (t == null) continue;
        // Self-study catch-up: if covered in EITHER school or class, remove it.
        final cov = ctrl.lessonIndex.coverageFor(t, ctrl.preferences);
        final coveredAnywhere =
            cov.school.observations.any((l) => l.attendance == 'attended') ||
                cov.tuition.observations.any((l) => l.attendance == 'attended');
        if (coveredAnywhere) continue;
        seenCatchupTopicIds.add(tid);
        catchupRows.add((
          lessonTitle: 'Self-study catch-up',
          date: lesson.date ?? '',
          topicId: tid,
          subjectId: lesson.subject ?? 'al-2028-subject-2',
          topicTitle: t.title ?? 'Topic',
        ));
      }
    }

    final dueReviews = AlCalculations.prioritizeDueReviews(
      ctrl.topics.where((t) => _matchesSubject(t.subject)).toList(),
      ctrl.exams,
      today,
    );

    final reviewOutcomes = <String, int>{
      'Forgot': 0,
      'Struggled': 0,
      'Confident': 0,
    };
    for (final r in ctrl.topicReviews) {
      if (!_matchesSubject(r.subject)) continue;
      if (reviewOutcomes.containsKey(r.outcome)) {
        reviewOutcomes[r.outcome!] = reviewOutcomes[r.outcome!]! + 1;
      }
    }

    double subjectReadyPct(String subjectId) {
      final leaves = ctrl.topicIndex.under(subjectId);
      if (leaves.isEmpty) return 0;
      var done = 0;
      for (final l in leaves) {
        if (l.learning == 'Practicing' || l.learning == 'Confident') {
          done++;
          continue;
        }
        final cov = ctrl.lessonIndex.coverageFor(l, ctrl.preferences);
        final covered = cov.school.observations.any((obs) =>
                obs.attendance == 'attended' ||
                (obs.attendance == 'missed' &&
                    obs.caughtUpTopicIds.contains(l.id))) ||
            cov.tuition.observations.any((obs) =>
                obs.attendance == 'attended' ||
                (obs.attendance == 'missed' &&
                    obs.caughtUpTopicIds.contains(l.id)));
        if (covered) done++;
      }
      return done / leaves.length;
    }

    return NotebookGridBackground(
      child: Column(
        children: [
          FrostedTopBar(
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('My Notebook',
                          style: TrululuTypography.display(context)),
                      Text(
                        'Study, progress and the road ahead.',
                        style: TrululuTypography.labelSm(context),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: 'Settings',
                  icon: Icon(Icons.settings_outlined,
                      size: 20, color: c.onSurface),
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                        builder: (_) => const SettingsScreen()),
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(
                TrululuSpacing.pageMargin,
                TrululuSpacing.md,
                TrululuSpacing.pageMargin,
                96,
              ),
              children: [
                // 6-Tab Bar
                Container(
                  decoration: BoxDecoration(
                    border: Border(bottom: BorderSide(color: c.outline)),
                  ),
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        for (final tab in [
                          ('journal', 'Journal'),
                          ('coverage', 'Coverage'),
                          ('catchup', 'Catch-up'),
                          ('performance', 'Performance'),
                          ('revision', 'Revision'),
                          ('papers', 'Papers'),
                        ])
                          InkWell(
                            onTap: () {
                              setState(() => _tab = tab.$1);
                              _syncLiveTimer();
                            },
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 14, vertical: 10),
                              decoration: BoxDecoration(
                                border: Border(
                                  bottom: BorderSide(
                                    color: _tab == tab.$1
                                        ? c.primary
                                        : Colors.transparent,
                                    width: 2,
                                  ),
                                ),
                              ),
                              child: Text(
                                tab.$2,
                                style: TrululuTypography.labelSm(
                                  context,
                                  color: _tab == tab.$1
                                      ? c.primary
                                      : c.onSurfaceVariant,
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),

                const SizedBox(height: TrululuSpacing.sm),

                // Subject tab selector (All | Combined Maths | Physics | Chemistry)
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      for (final s in const [
                        ('all', 'All', null),
                        ('combined-maths', 'Combined Maths', 'combined-maths'),
                        ('al-2028-subject-2', 'Physics', 'al-2028-subject-2'),
                        ('al-2028-subject-3', 'Chemistry', 'al-2028-subject-3'),
                      ])
                        Padding(
                          padding: const EdgeInsets.only(right: 6),
                          child: InkWell(
                            borderRadius: BorderRadius.circular(999),
                            onTap: () => setState(() {
                              _subjectFilter = s.$1;
                              _expandedCatchupUnits.clear();
                            }),
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 8,
                              ),
                              decoration: BoxDecoration(
                                color: _subjectFilter == s.$1
                                    ? c.surfaceContainerLow
                                    : c.surfaceContainerHigh,
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(
                                  color: _subjectFilter == s.$1
                                      ? c.primary
                                      : c.outlineVariant,
                                  width: _subjectFilter == s.$1 ? 1.4 : 1,
                                ),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  if (s.$3 != null) ...[
                                    SubjectDot(
                                      color: c.subjectColor(s.$3),
                                      size: 8,
                                    ),
                                    const SizedBox(width: 6),
                                  ],
                                  Text(
                                    s.$2,
                                    style: TrululuTypography.labelSm(
                                      context,
                                      color: _subjectFilter == s.$1
                                          ? c.primary
                                          : c.onSurfaceVariant,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),

                if (_tab == 'journal') ...[
                  const SizedBox(height: 6),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: DropdownButton<String>(
                      value: _range,
                      isDense: true,
                      underline: const SizedBox.shrink(),
                      items: const [
                        DropdownMenuItem(
                            value: '7', child: Text('Last 7 days')),
                        DropdownMenuItem(
                            value: '14', child: Text('Last 14 days')),
                        DropdownMenuItem(
                            value: '30', child: Text('Last 30 days')),
                        DropdownMenuItem(
                            value: 'week', child: Text('Current week')),
                        DropdownMenuItem(
                            value: 'month', child: Text('Current month')),
                      ],
                      onChanged: (v) => setState(() => _range = v ?? '7'),
                    ),
                  ),
                ],

                const SizedBox(height: TrululuSpacing.md),

                if (_tab == 'journal') ...[
                  Builder(builder: (_) {
                    final activePlannerDay = ctrl.plannerDays
                        .where((p) => p.date == activeDay)
                        .firstOrNull;
                    final liveTimer = ctrl.activeTimer;
                    final hasLiveSession = activeDay == today &&
                        liveTimer != null &&
                        liveTimer.isRunning &&
                        ctrl.finishDraft == null &&
                        _matchesSubject(liveTimer.subject);
                    final liveExtraSecs = hasLiveSession
                        ? (liveTimer.elapsedMs() ~/ 1000)
                        : 0;
                    final todayPace = JournalAnalytics.computeTodayPace(
                      sessions: filteredSessions,
                      day: activeDay,
                      today: today,
                      prefs: ctrl.preferences,
                      plannerDay: activePlannerDay,
                      liveActiveSeconds: liveExtraSecs,
                    );
                    final rangeStats = JournalAnalytics.computeRange(
                      days: days,
                      sessions: ctrl.sessions,
                      tasks: ctrl.tasks,
                      plannerDays: ctrl.plannerDays,
                      prefs: ctrl.preferences,
                      today: today,
                      matchesSubject: _matchesSubject,
                    );
                    final paceRefs = <ChartReferenceLine>[
                      if (todayPace.targetHours > 0)
                        ChartReferenceLine(
                          label:
                              'Goal ${todayPace.targetHours.toStringAsFixed(1)}h',
                          value: todayPace.targetHours,
                          color: c.success,
                          style: LineStrokeStyle.dashed,
                        ),
                    ];

                    final paceColor = switch (todayPace.statusLabel) {
                      'Target hit' || 'On pace' => c.success,
                      'Behind pace' || 'Window ended' => c.error,
                      _ => c.primary,
                    };

                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        // 1. Original Clean Study Square Ledger
                        PaperCard(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          ColomboTime.formatMonthYear(activeDay),
                                          style: TrululuTypography.headlineMd(
                                              context),
                                        ),
                                        Text(
                                          'Tap a day column · 1 sq = ${_squareUnitMins}m',
                                          style:
                                              TrululuTypography.labelSm(context),
                                        ),
                                      ],
                                    ),
                                  ),
                                  DropdownButton<int>(
                                    value: _squareUnitMins,
                                    underline: const SizedBox.shrink(),
                                    items: const [
                                      DropdownMenuItem(
                                          value: 15, child: Text('15m')),
                                      DropdownMenuItem(
                                          value: 30, child: Text('30m')),
                                      DropdownMenuItem(
                                          value: 60, child: Text('60m')),
                                    ],
                                    onChanged: (v) => setState(
                                        () => _squareUnitMins = v ?? 30),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              Wrap(
                                spacing: 12,
                                runSpacing: 6,
                                children: [
                                  _NbLegend(
                                      color: c.subjectMaths,
                                      label: 'Combined Maths'),
                                  _NbLegend(
                                      color: c.subjectPhysics,
                                      label: 'Physics'),
                                  _NbLegend(
                                      color: c.subjectChemistry,
                                      label: 'Chemistry'),
                                ],
                              ),
                              const SizedBox(height: 12),
                              NotebookGridBackground(
                                backgroundColor: c.plannerPaper,
                                gridStep: 18,
                                child: Builder(builder: (_) {
                                  final cols = <({String day, List<Color> sq})>[];
                                  var maxSq = 0;
                                  for (final d in days) {
                                    final bySubj = AlCalculations
                                        .subjectSecondsForDay(
                                            filteredSessions, d);
                                    final combined =
                                        (bySubj['al-2028-subject-0'] ?? 0) +
                                            (bySubj['al-2028-subject-1'] ?? 0);
                                    final squares = <Color>[];
                                    for (final pair in [
                                      (c.subjectMaths, combined),
                                      (
                                        c.subjectPhysics,
                                        bySubj['al-2028-subject-2'] ?? 0
                                      ),
                                      (
                                        c.subjectChemistry,
                                        bySubj['al-2028-subject-3'] ?? 0
                                      ),
                                    ]) {
                                      final count = (pair.$2 ~/
                                              (_squareUnitMins * 60))
                                          .clamp(0, 24);
                                      for (var i = 0; i < count; i++) {
                                        squares.add(pair.$1);
                                      }
                                    }
                                    if (squares.length > maxSq) {
                                      maxSq = squares.length;
                                    }
                                    cols.add((day: d, sq: squares));
                                  }
                                  final double sqSize = maxSq <= 7
                                      ? 14
                                      : maxSq <= 12
                                          ? 11
                                          : 9;
                                  final double stackHeight = math.max(
                                    128.0,
                                    maxSq * (sqSize + 3) + 18,
                                  );
                                  final useScroll = days.length > 7;
                                  final chartBody = Column(
                                    children: [
                                      Container(
                                        height: stackHeight,
                                        decoration: BoxDecoration(
                                          border: Border(
                                              bottom: BorderSide(
                                                  color: c.onSurface)),
                                        ),
                                        child: Row(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.end,
                                          children: cols.map((col) {
                                            final isSelected =
                                                col.day == activeDay;
                                            final cell = InkWell(
                                              onTap: () => setState(
                                                  () => _selectedDay = col.day),
                                              child: Container(
                                                margin:
                                                    const EdgeInsets.symmetric(
                                                        horizontal: 2,
                                                        vertical: 2),
                                                padding:
                                                    const EdgeInsets.symmetric(
                                                        vertical: 4),
                                                decoration: BoxDecoration(
                                                  color: isSelected
                                                      ? c.plannerNote
                                                      : Colors.transparent,
                                                  borderRadius:
                                                      BorderRadius.circular(6),
                                                  border: isSelected
                                                      ? Border.all(
                                                          color: c.primary)
                                                      : null,
                                                ),
                                                child: Column(
                                                  mainAxisAlignment:
                                                      MainAxisAlignment.end,
                                                  children: col.sq.reversed
                                                      .map((colColor) => Padding(
                                                            padding:
                                                                const EdgeInsets
                                                                    .only(
                                                                    top: 3),
                                                            child: StudySquare(
                                                              color: colColor,
                                                              size: sqSize,
                                                              radius: 2,
                                                            ),
                                                          ))
                                                      .toList(),
                                                ),
                                              ),
                                            );
                                            return useScroll
                                                ? SizedBox(
                                                    width: 40, child: cell)
                                                : Expanded(child: cell);
                                          }).toList(),
                                        ),
                                      ),
                                      const SizedBox(height: 6),
                                      Row(
                                        children: cols.map((col) {
                                          final isSelected =
                                              col.day == activeDay;
                                          final label = Text(
                                            col.day.substring(8, 10),
                                            maxLines: 1,
                                            softWrap: false,
                                            textAlign: TextAlign.center,
                                            style: TrululuTypography.monoSm(
                                              context,
                                              color: isSelected
                                                  ? c.primary
                                                  : c.onSurfaceVariant,
                                            ),
                                          );
                                          return useScroll
                                              ? SizedBox(
                                                  width: 40, child: label)
                                              : Expanded(child: label);
                                        }).toList(),
                                      ),
                                    ],
                                  );
                                  return Container(
                                    padding: const EdgeInsets.all(10),
                                    decoration: BoxDecoration(
                                      border: Border.all(color: c.outline),
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                    child: useScroll
                                        ? SingleChildScrollView(
                                            scrollDirection: Axis.horizontal,
                                            child: chartBody,
                                          )
                                        : chartBody,
                                  );
                                }),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 12),

                        // 2. Personal Stats KPI Strip (real records only)
                        PaperCard(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Personal stats',
                                style: TrululuTypography.titleMd(context),
                              ),
                              const SizedBox(height: 8),
                              Wrap(
                                spacing: 18,
                                runSpacing: 10,
                                children: [
                                  _AnalyticsStat(
                                    label: 'Streak',
                                    value:
                                        '${rangeStats.currentStreakDays}d (best ${rangeStats.bestStreakDays}d)',
                                  ),
                                  _AnalyticsStat(
                                    label: 'Target hit',
                                    value: rangeStats.eligibleTargetDays > 0
                                        ? '${rangeStats.targetHitDays}/${rangeStats.eligibleTargetDays} days'
                                        : '—',
                                  ),
                                  _AnalyticsStat(
                                    label: 'Focus purity',
                                    value: rangeStats.focusPurityPct != null
                                        ? '${rangeStats.focusPurityPct!.round()}%'
                                        : '—',
                                  ),
                                  _AnalyticsStat(
                                    label: 'Plan adherence',
                                    value: rangeStats.adherencePct != null
                                        ? '${rangeStats.adherencePct!.round()}%'
                                        : '—',
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 12),

                        // 3. Today Intraday Pace & Projection Chart (Live)
                        MultiLineAnalyticsChart(
                          title: todayPace.isToday
                              ? "Today's pace & projection"
                              : '${ColomboTime.formatShortDate(activeDay)} pace',
                          subtitle: hasLiveSession
                              ? 'Live timer included · updates automatically'
                              : todayPace.isToday
                                  ? 'Cumulative independent study vs hour-fitted Best & Avg · auto-updates'
                                  : 'Cumulative independent study vs hour-fitted Best day & Average day',
                          dates: List.filled(todayPace.labels.length, activeDay),
                          labels: todayPace.labels,
                          todayIndex:
                              todayPace.isToday ? todayPace.nowIndex : null,
                          todayLabel: 'Now',
                          unit: 'h',
                          isLive: todayPace.isToday,
                          animateLivePulse: hasLiveSession,
                          liveBadgeLabel: hasLiveSession ? 'STUDYING' : 'LIVE',
                          referenceLines: paceRefs,
                          series: [
                            ChartSeries(
                              label: 'Actual',
                              color: c.primary,
                              values: todayPace.actualHours,
                              style: LineStrokeStyle.solid,
                              fillBelow: true,
                              strokeWidth: 2.8,
                            ),
                            if (todayPace.bestDayHours != null &&
                                todayPace.bestDayHours! > 0)
                              ChartSeries(
                                label:
                                    'Best ${todayPace.bestDayHours!.toStringAsFixed(1)}h',
                                color: const Color(0xFFD97706),
                                values: todayPace.bestDayCurve,
                                style: LineStrokeStyle.dashed,
                                strokeWidth: 2.0,
                              ),
                            if (todayPace.avgDayHours != null &&
                                todayPace.avgDayHours! > 0)
                              ChartSeries(
                                label:
                                    'Avg ${todayPace.avgDayHours!.toStringAsFixed(1)}h',
                                color: const Color(0xFF0EA5E9),
                                values: todayPace.avgDayCurve,
                                style: LineStrokeStyle.dotted,
                                strokeWidth: 2.0,
                              ),
                            if (todayPace.isToday &&
                                todayPace.projectedEndHours != null)
                              ChartSeries(
                                label: 'Current pace',
                                color: const Color(0xFF7C3AED),
                                values: todayPace.projectedHours,
                                style: LineStrokeStyle.dotted,
                                strokeWidth: 2.4,
                              ),
                            if (todayPace.targetHours > 0)
                              ChartSeries(
                                label: 'Needed pace',
                                color: c.success,
                                values: todayPace.neededHours,
                                style: LineStrokeStyle.dashed,
                                strokeWidth: 2.2,
                              ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        PaperCard(
                          padding: const EdgeInsets.all(12),
                          child: Wrap(
                            spacing: 14,
                            runSpacing: 8,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 9, vertical: 4),
                                decoration: BoxDecoration(
                                  color: paceColor.withValues(alpha: 0.14),
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(
                                      color: paceColor.withValues(alpha: 0.5)),
                                ),
                                child: Text(
                                  todayPace.statusLabel,
                                  style: TrululuTypography.labelSm(context,
                                      color: paceColor),
                                ),
                              ),
                              _AnalyticsStat(
                                label: 'So far',
                                value:
                                    '${todayPace.actualSoFarHours.toStringAsFixed(2)}h',
                              ),
                              if (todayPace.projectedEndHours != null)
                                _AnalyticsStat(
                                  label: 'Projected end',
                                  value:
                                      '${todayPace.projectedEndHours!.toStringAsFixed(2)}h',
                                ),
                              if (todayPace.currentPaceMinPerHr != null)
                                _AnalyticsStat(
                                  label: 'Current pace',
                                  value:
                                      '${todayPace.currentPaceMinPerHr!.round()}m/h',
                                ),
                              if (todayPace.neededPaceMinPerHr != null)
                                _AnalyticsStat(
                                  label: 'Needed pace',
                                  value:
                                      '${todayPace.neededPaceMinPerHr!.round()}m/h',
                                ),
                              if (todayPace.bestDayDate != null &&
                                  todayPace.bestDayHours != null)
                                _AnalyticsStat(
                                  label:
                                      'Best (${ColomboTime.formatDayMonth(todayPace.bestDayDate!)})',
                                  value:
                                      '${todayPace.bestDayHours!.toStringAsFixed(2)}h',
                                ),
                              if (todayPace.avgDayHours != null)
                                _AnalyticsStat(
                                  label:
                                      'Avg (${todayPace.activeDayCount}d)',
                                  value:
                                      '${todayPace.avgDayHours!.toStringAsFixed(2)}h',
                                ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 12),

                        // 4. Planned vs Reality 3D Line Chart
                        MultiLineAnalyticsChart(
                          title: 'Planned vs reality',
                          subtitle: rangeStats.adherencePct != null
                              ? '${rangeStats.totalActualHours.toStringAsFixed(1)}h actual / ${rangeStats.totalPlannedHours.toStringAsFixed(1)}h planned (${rangeStats.adherencePct!.round()}%)'
                              : 'Scheduled study blocks vs recorded independent study',
                          dates: rangeStats.days,
                          todayIndex: rangeStats.days.contains(today)
                              ? rangeStats.days.indexOf(today)
                              : null,
                          unit: 'h',
                          series: [
                            ChartSeries(
                              label: 'Reality',
                              color: c.primary,
                              values: rangeStats.actualHours,
                              style: LineStrokeStyle.solid,
                              fillBelow: true,
                              strokeWidth: 2.6,
                            ),
                            ChartSeries(
                              label: 'Planned',
                              color: const Color(0xFFD97706),
                              values: rangeStats.plannedHours,
                              style: LineStrokeStyle.dashed,
                              strokeWidth: 2.2,
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),

                        // 5. Academic Time Breakdown (Clean Stacked Area + Load Split)
                        StackedAreaAnalyticsChart(
                          title: 'Academic time breakdown',
                          subtitle:
                              'Independent study, formal classes & supervised papers',
                          dates: rangeStats.days,
                          unit: 'h',
                          layers: [
                            StackedLayer(
                              label: 'Independent',
                              color: c.primary,
                              values: rangeStats.independentHours,
                            ),
                            StackedLayer(
                              label: 'Formal class',
                              color: const Color(0xFF0EA5E9),
                              values: rangeStats.formalClassHours,
                            ),
                            StackedLayer(
                              label: 'Papers',
                              color: const Color(0xFFD97706),
                              values: rangeStats.supervisedPaperHours,
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        PaperCard(
                          padding: const EdgeInsets.all(12),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      'Total academic load split',
                                      style: TrululuTypography.labelSm(context,
                                          color: c.onSurface),
                                    ),
                                  ),
                                  Text(
                                    '${rangeStats.totalAcademicHours.toStringAsFixed(1)}h total',
                                    style: TrululuTypography.monoSm(context,
                                        color: c.primary),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              StackedSegmentBar(
                                height: 10,
                                segments: [
                                  BarSegment(
                                    label: 'Independent',
                                    value: rangeStats.totalIndependentHours,
                                    color: c.primary,
                                  ),
                                  BarSegment(
                                    label: 'Formal class',
                                    value: rangeStats.totalFormalClassHours,
                                    color: const Color(0xFF0EA5E9),
                                  ),
                                  BarSegment(
                                    label: 'Papers',
                                    value: rangeStats.totalSupervisedPaperHours,
                                    color: const Color(0xFFD97706),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              Wrap(
                                spacing: 14,
                                runSpacing: 6,
                                children: [
                                  _AnalyticsStat(
                                    label: 'Independent',
                                    value:
                                        '${rangeStats.totalIndependentHours.toStringAsFixed(1)}h',
                                  ),
                                  _AnalyticsStat(
                                    label: 'Formal class',
                                    value:
                                        '${rangeStats.totalFormalClassHours.toStringAsFixed(1)}h',
                                  ),
                                  _AnalyticsStat(
                                    label: 'Papers',
                                    value:
                                        '${rangeStats.totalSupervisedPaperHours.toStringAsFixed(1)}h',
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ],
                    );
                  }),
                  const SizedBox(height: TrululuSpacing.md),
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                '${ColomboTime.formatShortDate(activeDay)} evidence',
                                overflow: TextOverflow.ellipsis,
                                style: TrululuTypography.titleMd(context),
                              ),
                            ),
                            TextButton(
                              onPressed: () => AppShell.maybeOf(context)
                                  ?.openPlanner(date: activeDay),
                              child: const Text('Open in Planner'),
                            ),
                          ],
                        ),
                        _EvidenceRow(
                            label: 'Independent study',
                            value: ColomboTime.formatDuration(indSecs),
                            emphasized: true),
                        Divider(color: c.outlineVariant),
                        _EvidenceRow(
                            label: 'Formal class',
                            value: ColomboTime.formatDuration(clsSecs)),
                        Divider(color: c.outlineVariant),
                        _EvidenceRow(
                            label: 'Supervised papers',
                            value: ColomboTime.formatDuration(papSecs)),
                      ],
                    ),
                  ),
                ] else if (_tab == 'coverage') ...[
                  if (baseline == null) ...[
                    PaperCard(
                      child: Wrap(
                        alignment: WrapAlignment.spaceBetween,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: 10,
                        runSpacing: 8,
                        children: [
                          Text(
                            'Start a learning baseline from current workspace.',
                            style: TrululuTypography.labelSm(context),
                          ),
                          OutlinedButton(
                            onPressed: () => ctrl.recordLearningBaseline(),
                            child: const Text('Record baseline'),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: TrululuSpacing.md),
                  ],
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Wrap(
                          alignment: WrapAlignment.spaceBetween,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          spacing: 8,
                          runSpacing: 6,
                          children: [
                            Text('Syllabus Coverage',
                                style: TrululuTypography.headlineMd(context)),
                            if (baseline != null)
                              Text(
                                'Since ${ColomboTime.formatDayMonth(baseline.created.substring(0, 10))}',
                                style: TrululuTypography.labelSm(context),
                              ),
                            FilterChip(
                              label: const Text('Gaps only'),
                              selected: _gapsOnly,
                              onSelected: (v) => setState(() => _gapsOnly = v),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        for (final s in [
                          (
                            'al-2028-subject-0',
                            'Pure Mathematics',
                            c.subjectMaths
                          ),
                          (
                            'al-2028-subject-1',
                            'Applied Mathematics',
                            c.subjectMaths
                          ),
                          ('al-2028-subject-2', 'Physics', c.subjectPhysics),
                          (
                            'al-2028-subject-3',
                            'Chemistry',
                            c.subjectChemistry
                          ),
                        ])
                          if (!_gapsOnly || subjectReadyPct(s.$1) < 1.0) ...[
                            _CoverageBar(
                                label: s.$2,
                                ratio: subjectReadyPct(s.$1),
                                color: s.$3),
                            const SizedBox(height: 12),
                          ],
                      ],
                    ),
                  ),
                ] else if (_tab == 'catchup') ...[
                  Builder(builder: (_) {
                    final targetRec = ctrl.activeCatchUpTarget;
                    final targetConfig = targetRec != null
                        ? CatchUpTargetConfig.fromRecord(targetRec)
                        : CatchUpTargetConfig(
                            title: 'Grade 12 · 2nd Term Test',
                            deadline: ColomboTime.shiftDay(ctrl.today, 30),
                          );
                    final analytics = CatchUpAnalytics.compute(
                      today: ctrl.today,
                      target: targetConfig,
                      topics: ctrl.topics,
                      topicIndex: ctrl.topicIndex,
                      lessonIndex: ctrl.lessonIndex,
                      sessions: ctrl.sessions,
                      learningEvidence: ctrl.learningEvidence,
                      topicReviews: ctrl.topicReviews,
                      preferences: ctrl.preferences,
                      catalog: ctrl.catalog,
                      matchesSubject: _matchesSubject,
                      historyDays: 21,
                      extraDailyMinutes: _extraDailyMinutes,
                    );

                    final isOnTrack =
                        analytics.feasibility.startsWith('On track') ||
                            analytics.feasibility == 'Target complete';

                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        // 1. Compact Target header (edit infrequent target in Settings!)
                        PaperCard(
                          borderColor: isOnTrack ? c.success : c.primary,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                targetConfig.title,
                                style: TrululuTypography.headlineMd(context),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                'Deadline ${targetConfig.deadline} · ${analytics.daysLeft}d left · Change in Settings',
                                style: TrululuTypography.labelSm(context),
                              ),
                              const SizedBox(height: 10),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 5,
                                ),
                                decoration: BoxDecoration(
                                  color: isOnTrack
                                      ? c.success.withValues(alpha: 0.14)
                                      : c.plannerNote,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: Text(
                                  '${analytics.feasibility} · ${analytics.measuredFromHistory ? 'Calibrated from history' : 'Using ${analytics.hoursPerPeriodUsed}h/period assumption'}',
                                  style: TrululuTypography.labelSm(
                                    context,
                                    color: isOnTrack ? c.success : c.onSurface,
                                  ),
                                ),
                              ),
                              const SizedBox(height: 12),
                              Row(
                                children: [
                                  Expanded(
                                    child: _AnalyticsStat(
                                      label: 'Missed debt',
                                      value: '${analytics.catchUpDebtPeriods}p',
                                    ),
                                  ),
                                  Expanded(
                                    child: _AnalyticsStat(
                                      label: 'Remaining',
                                      value: '${analytics.remainingHours}h',
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              Row(
                                children: [
                                  Expanded(
                                    child: _AnalyticsStat(
                                      label: 'Req. pace',
                                      value:
                                          '${analytics.requiredPeriodsPerWeek}p/w',
                                    ),
                                  ),
                                  Expanded(
                                    child: _AnalyticsStat(
                                      label: 'Your pace',
                                      value:
                                          '${analytics.observedPeriodsPerWeek}p/w',
                                    ),
                                  ),
                                ],
                              ),
                              if (analytics.totalPeriods > 0) ...[
                                const SizedBox(height: 12),
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(999),
                                  child: TweenAnimationBuilder<double>(
                                    duration: const Duration(milliseconds: 520),
                                    curve: Curves.easeOutCubic,
                                    tween: Tween<double>(
                                      begin: 0,
                                      end: ((analytics.totalPeriods -
                                                  analytics.catchUpDebtPeriods) /
                                              analytics.totalPeriods)
                                          .clamp(0.0, 1.0),
                                    ),
                                    builder: (_, v, _) => LinearProgressIndicator(
                                      value: v,
                                      minHeight: 7,
                                      backgroundColor: c.surfaceContainerHigh,
                                      valueColor: AlwaysStoppedAnimation(
                                        isOnTrack ? c.success : c.primary,
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),

                        const SizedBox(height: 10),

                        // 2. Interactive What-If Scenario Slider
                        PaperCard(
                          color: c.plannerNote,
                          padding: const EdgeInsets.fromLTRB(14, 10, 14, 8),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      'What-if extra study / day',
                                      overflow: TextOverflow.ellipsis,
                                      style: TrululuTypography.labelSm(context,
                                          color: c.onSurface),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Flexible(
                                    child: Text(
                                      '+${_extraDailyMinutes}m/day${analytics.scenarioEtaDate != null ? ' → ${ColomboTime.formatDayMonth(analytics.scenarioEtaDate!)}' : ''}',
                                      textAlign: TextAlign.end,
                                      overflow: TextOverflow.ellipsis,
                                      style: TrululuTypography.monoSm(
                                        context,
                                        color: c.primary,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              Slider(
                                min: 0,
                                max: 180,
                                divisions: 12,
                                value: _extraDailyMinutes.toDouble(),
                                onChanged: (v) => setState(
                                  () => _extraDailyMinutes = v.round(),
                                ),
                              ),
                              if (analytics.observedEtaDate != null)
                                Text(
                                  'Current pace ETA: ${ColomboTime.formatDayMonth(analytics.observedEtaDate!)} (${analytics.observedEtaDate})',
                                  style: TrululuTypography.labelSm(context),
                                ),
                            ],
                          ),
                        ),

                        const SizedBox(height: 12),

                        // 3. Chart 1: Catch-up Burndown & Dotted Projections
                        MultiLineAnalyticsChart(
                          title: 'Catch-up burndown & projections',
                          subtitle:
                              'Missed / taught-debt periods remaining (not full syllabus)',
                          dates: analytics.dates,
                          todayIndex: analytics.todayIndex,
                          deadlineIndex: analytics.deadlineIndex,
                          unit: 'p',
                          series: [
                            ChartSeries(
                              label: 'Debt left',
                              color: c.primary,
                              values: analytics.burndownActual,
                              style: LineStrokeStyle.solid,
                              fillBelow: true,
                            ),
                            ChartSeries(
                              label: 'Target path',
                              color: c.error,
                              values: analytics.burndownTargetLine,
                              style: LineStrokeStyle.dashed,
                              strokeWidth: 2,
                            ),
                            ChartSeries(
                              label: 'Your pace',
                              color: c.success,
                              values: analytics.burndownObservedProjection,
                              style: LineStrokeStyle.dotted,
                              strokeWidth: 2.4,
                            ),
                            if (_extraDailyMinutes > 0)
                              ChartSeries(
                                label: '+${_extraDailyMinutes}m/day',
                                color: const Color(0xFFD97706),
                                values: analytics.burndownScenarioProjection,
                                style: LineStrokeStyle.dotted,
                                strokeWidth: 2.4,
                              ),
                          ],
                        ),

                        const SizedBox(height: 12),

                        // 4. Chart 2: Period Coverage Growth (%) — Automatically scaled!
                        MultiLineAnalyticsChart(
                          title: 'Period coverage growth',
                          subtitle:
                              'Caught up (school, class, or both) vs School vs Class (%)',
                          dates: analytics.dates,
                          todayIndex: analytics.todayIndex,
                          deadlineIndex: analytics.deadlineIndex,
                          unit: '%',
                          series: [
                            ChartSeries(
                              label: 'Caught up',
                              color: c.primary,
                              values: analytics.coverageReadyLine,
                              style: LineStrokeStyle.solid,
                              fillBelow: true,
                            ),
                            ChartSeries(
                              label: 'School',
                              color: c.success,
                              values: analytics.coverageSchoolLine,
                              style: LineStrokeStyle.dashed,
                              strokeWidth: 1.8,
                            ),
                            ChartSeries(
                              label: 'Class',
                              color: const Color(0xFFD97706),
                              values: analytics.coverageClassLine,
                              style: LineStrokeStyle.dotted,
                              strokeWidth: 2,
                            ),
                            ChartSeries(
                              label: _extraDailyMinutes > 0
                                  ? 'Projected (+${_extraDailyMinutes}m)'
                                  : 'Projected',
                              color: c.primary,
                              values: analytics.coverageTargetProjectedLine,
                              style: LineStrokeStyle.dotted,
                              strokeWidth: 2.2,
                            ),
                          ],
                        ),

                        const SizedBox(height: 12),

                        // 5. Chart 3: Study Hours Momentum
                        MultiLineAnalyticsChart(
                          title: 'Study hours vs target pace',
                          subtitle:
                              'Cumulative independent hours logged + required trajectory',
                          dates: analytics.dates,
                          todayIndex: analytics.todayIndex,
                          deadlineIndex: analytics.deadlineIndex,
                          unit: 'h',
                          series: [
                            ChartSeries(
                              label: 'Cumulative',
                              color: c.primary,
                              values: analytics.cumulativeStudyHours,
                              style: LineStrokeStyle.solid,
                              fillBelow: true,
                            ),
                            ChartSeries(
                              label: 'Target pace',
                              color: c.success,
                              values: analytics.cumulativeTargetHoursLine,
                              style: LineStrokeStyle.dashed,
                              strokeWidth: 2,
                            ),
                            ChartSeries(
                              label: 'Daily hrs',
                              color: const Color(0xFFD97706),
                              values: analytics.dailyStudyHours,
                              style: LineStrokeStyle.dotted,
                              strokeWidth: 1.8,
                            ),
                          ],
                        ),

                        const SizedBox(height: 12),

                        // 6. Subject Period Breakdown (NIE weighted stacked bars)
                        if (analytics.breakdowns.isNotEmpty)
                          PaperCard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'NIE period breakdown by subject',
                                  style: TrululuTypography.titleMd(context),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  'Caught up (solid) · Missed debt (red) · Remaining (muted)',
                                  style: TrululuTypography.labelSm(context),
                                ),
                                const SizedBox(height: 12),
                                for (final b in analytics.breakdowns) ...[
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          b.label,
                                          overflow: TextOverflow.ellipsis,
                                          style:
                                              TrululuTypography.bodyMd(context),
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      Flexible(
                                        child: Text(
                                          '${b.readyPeriods} / ${b.totalPeriods}p (${b.taughtDebtPeriods}p debt)',
                                          textAlign: TextAlign.end,
                                          overflow: TextOverflow.ellipsis,
                                          style:
                                              TrululuTypography.monoSm(context),
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 5),
                                  StackedSegmentBar(
                                    height: 10,
                                    segments: [
                                      BarSegment(
                                        label: 'Ready',
                                        value: b.readyPeriods,
                                        color: c.primary,
                                      ),
                                      BarSegment(
                                        label: 'Debt',
                                        value: b.taughtDebtPeriods,
                                        color: c.error,
                                      ),
                                      BarSegment(
                                        label: 'Unlearned',
                                        value: b.unlearnedPeriods,
                                        color: c.outlineVariant
                                            .withValues(alpha: 0.55),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 10),
                                ],
                              ],
                            ),
                          ),

                        const SizedBox(height: 16),

                        // 7. Unit-wise collapsible Catch-up timeline (hides units with 0 items)
                        Builder(builder: (_) {
                          // Group catch-up rows by ancestor Unit (matching Studies hierarchy)
                          String unitKeyFor(String topicId) {
                            StudyRecord? cur = ctrl.topicIndex.byId[topicId];
                            final leaf = cur;
                            while (cur != null) {
                              final title = (cur.title ?? '').trim();
                              if (RegExp(r'^Unit\s+\d+', caseSensitive: false)
                                  .hasMatch(title)) {
                                return cur.id;
                              }
                              cur = cur.parent != null
                                  ? ctrl.topicIndex.byId[cur.parent!]
                                  : null;
                            }
                            // For Combined Maths (Grade -> Term -> Unit -> Sub-topic),
                            // the leaf's immediate parent is the Unit itself!
                            if (leaf?.parent != null &&
                                ctrl.topicIndex.byId.containsKey(leaf!.parent!)) {
                              return leaf.parent!;
                            }
                            return 'other:${leaf?.subject ?? 'all'}';
                          }

                          final groups = <String,
                              ({
                                String id,
                                String title,
                                String subjectId,
                                double totalPeriods,
                                List<
                                    ({
                                      String lessonTitle,
                                      String topicId,
                                      String topicTitle,
                                      String subjectId,
                                      String date,
                                    })> rows,
                              })>{};

                          for (final row in catchupRows) {
                            final uid = unitKeyFor(row.topicId);
                            final unitRec = ctrl.topicIndex.byId[uid];
                            final existing = groups[uid];
                            final p = analytics.topicPeriods[row.topicId] ?? 0;
                            if (existing != null) {
                              existing.rows.add(row);
                              groups[uid] = (
                                id: existing.id,
                                title: existing.title,
                                subjectId: existing.subjectId,
                                totalPeriods: existing.totalPeriods + p,
                                rows: existing.rows,
                              );
                            } else {
                              groups[uid] = (
                                id: uid,
                                title: unitRec?.title ??
                                    c.subjectShortLabel(row.subjectId),
                                subjectId: row.subjectId,
                                totalPeriods: p,
                                rows: [row],
                              );
                            }
                          }
                          final unitList = groups.values.toList();

                          return Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      'Catch-up by unit (${catchupRows.length})',
                                      style:
                                          TrululuTypography.headlineMd(context),
                                    ),
                                  ),
                                  if (unitList.length > 1)
                                    TextButton(
                                      onPressed: () => setState(() {
                                        if (_expandedCatchupUnits.length ==
                                            unitList.length) {
                                          _expandedCatchupUnits.clear();
                                        } else {
                                          _expandedCatchupUnits.addAll(
                                            unitList.map((u) => u.id),
                                          );
                                        }
                                      }),
                                      child: Text(
                                        _expandedCatchupUnits.length ==
                                                unitList.length
                                            ? 'Collapse all'
                                            : 'Expand all',
                                      ),
                                    ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              if (unitList.isEmpty)
                                PaperCard(
                                  child: Row(
                                    children: [
                                      Icon(Icons.check_circle_outline,
                                          color: c.success, size: 22),
                                      const SizedBox(width: 10),
                                      Expanded(
                                        child: Text(
                                          'All missed school and class topics are caught up.',
                                          style: TrululuTypography.bodyMd(
                                            context,
                                            color: c.onSurfaceVariant,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                )
                              else
                                for (var ui = 0; ui < unitList.length; ui++)
                                  Builder(builder: (_) {
                                    final u = unitList[ui];
                                    final isFirst = ui == 0;
                                    final isLast = ui == unitList.length - 1;
                                    final expanded = unitList.length == 1 ||
                                        _expandedCatchupUnits.contains(u.id);
                                    final pLabel = u.totalPeriods ==
                                            u.totalPeriods.roundToDouble()
                                        ? '${u.totalPeriods.toInt()} periods'
                                        : '${u.totalPeriods.toStringAsFixed(1)} periods';

                                    return IntrinsicHeight(
                                      child: Row(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.stretch,
                                        children: [
                                          SizedBox(
                                            width: 24,
                                            child: Column(
                                              children: [
                                                Container(
                                                  width: 2.5,
                                                  height: 18,
                                                  color: isFirst
                                                      ? Colors.transparent
                                                      : c.outlineVariant,
                                                ),
                                                Container(
                                                  width: 14,
                                                  height: 14,
                                                  decoration: BoxDecoration(
                                                    borderRadius:
                                                        BorderRadius.circular(
                                                            5),
                                                    color: c.error
                                                        .withValues(alpha: 0.16),
                                                    border: Border.all(
                                                      color: c.error,
                                                      width: 1.8,
                                                    ),
                                                  ),
                                                ),
                                                Expanded(
                                                  child: Container(
                                                    width: 2.5,
                                                    color: isLast
                                                        ? Colors.transparent
                                                        : c.outlineVariant,
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                          const SizedBox(width: 8),
                                          Expanded(
                                            child: Padding(
                                              padding: const EdgeInsets.only(
                                                  bottom: 10),
                                              child: PaperCard(
                                                padding: EdgeInsets.zero,
                                                child: Column(
                                                  crossAxisAlignment:
                                                      CrossAxisAlignment
                                                          .stretch,
                                                  children: [
                                                    InkWell(
                                                      borderRadius:
                                                          BorderRadius.circular(
                                                              14),
                                                      onTap: () =>
                                                          setState(() {
                                                        if (!_expandedCatchupUnits
                                                            .remove(u.id)) {
                                                          _expandedCatchupUnits
                                                              .add(u.id);
                                                        }
                                                      }),
                                                      child: Padding(
                                                        padding:
                                                            const EdgeInsets
                                                                .symmetric(
                                                          horizontal: 12,
                                                          vertical: 12,
                                                        ),
                                                        child: Row(
                                                          children: [
                                                            SubjectDot(
                                                              color: c
                                                                  .subjectColor(
                                                                      u.subjectId),
                                                              size: 10,
                                                            ),
                                                            const SizedBox(
                                                                width: 8),
                                                            Expanded(
                                                              child: Column(
                                                                crossAxisAlignment:
                                                                    CrossAxisAlignment
                                                                        .start,
                                                                children: [
                                                                  Text(
                                                                    u.title,
                                                                    style: TrululuTypography
                                                                        .titleMd(
                                                                            context),
                                                                  ),
                                                                  Text(
                                                                    '${u.rows.length} topic(s) · $pLabel',
                                                                    style: TrululuTypography
                                                                        .labelSm(
                                                                      context,
                                                                      color:
                                                                          c.error,
                                                                    ),
                                                                  ),
                                                                ],
                                                              ),
                                                            ),
                                                            Icon(
                                                              expanded
                                                                  ? Icons
                                                                      .expand_less
                                                                  : Icons
                                                                      .expand_more,
                                                              size: 20,
                                                              color: c
                                                                  .onSurfaceVariant,
                                                            ),
                                                          ],
                                                        ),
                                                      ),
                                                    ),
                                                    if (expanded) ...[
                                                      Divider(
                                                        height: 1,
                                                        color: c.outlineVariant,
                                                      ),
                                                      for (var ri = 0;
                                                          ri < u.rows.length;
                                                          ri++) ...[
                                                        if (ri > 0)
                                                          Divider(
                                                            height: 1,
                                                            indent: 12,
                                                            endIndent: 12,
                                                            color: c
                                                                .outlineVariant
                                                                .withValues(
                                                                    alpha: 0.6),
                                                          ),
                                                        Builder(builder: (_) {
                                                          final row =
                                                              u.rows[ri];
                                                          final alreadyPlanned =
                                                              ctrl.tasks.any(
                                                            (t) =>
                                                                t.topic ==
                                                                    row.topicId &&
                                                                t.completed ==
                                                                    null,
                                                          );
                                                          return ListTile(
                                                            dense: true,
                                                            contentPadding:
                                                                const EdgeInsets
                                                                    .symmetric(
                                                              horizontal: 12,
                                                              vertical: 2,
                                                            ),
                                                            title: Text(
                                                              row.topicTitle,
                                                              style: TrululuTypography
                                                                  .bodyMd(
                                                                      context),
                                                            ),
                                                            subtitle: Text(
                                                              ColomboTime
                                                                  .formatDayMonth(
                                                                      row.date),
                                                              style: TrululuTypography
                                                                  .monoSm(
                                                                      context),
                                                            ),
                                                            trailing:
                                                                IconButton(
                                                              tooltip: alreadyPlanned
                                                                  ? 'Already in Planner — tap to open'
                                                                  : 'Send to Planner',
                                                              icon: Icon(
                                                                alreadyPlanned
                                                                    ? Icons
                                                                        .event_available
                                                                    : Icons
                                                                        .calendar_today_outlined,
                                                                size: 18,
                                                                color: alreadyPlanned
                                                                    ? c.success
                                                                    : c.primary,
                                                              ),
                                                              onPressed:
                                                                  () async {
                                                                if (alreadyPlanned) {
                                                                  AppShell.maybeOf(
                                                                          context)
                                                                      ?.openPlanner(
                                                                          date:
                                                                              ctrl.today);
                                                                  return;
                                                                }
                                                                await ctrl
                                                                    .addTask(
                                                                  title:
                                                                      'Catch up: ${row.topicTitle}',
                                                                  subjectId: row
                                                                      .subjectId,
                                                                  topicId: row
                                                                      .topicId,
                                                                  date: ctrl
                                                                      .today,
                                                                  purpose:
                                                                      'Learning',
                                                                );
                                                                if (context
                                                                    .mounted) {
                                                                  ScaffoldMessenger.of(
                                                                          context)
                                                                      .showSnackBar(
                                                                    SnackBar(
                                                                      content:
                                                                          Text(
                                                                        'Added "${row.topicTitle}" to Planner.',
                                                                      ),
                                                                    ),
                                                                  );
                                                                }
                                                              },
                                                            ),
                                                            onTap: () =>
                                                                Navigator.of(
                                                                        context)
                                                                    .push(
                                                              MaterialPageRoute<
                                                                  void>(
                                                                builder: (_) =>
                                                                    TopicDetailScreen(
                                                                  topicId: row
                                                                      .topicId,
                                                                ),
                                                              ),
                                                            ),
                                                          );
                                                        }),
                                                      ],
                                                    ],
                                                  ],
                                                ),
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                    );
                                  }),
                            ],
                          );
                        }),
                      ],
                    );
                  }),
                ] else if (_tab == 'performance') ...[
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Performance Summary',
                            style: TrululuTypography.headlineMd(context)),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 20,
                          runSpacing: 8,
                          children: [
                            _PerfStat(
                              label: 'Scored papers',
                              value: '${scoredPapers.length}',
                            ),
                            _PerfStat(
                              label: 'Pending marks',
                              value:
                                  '${filteredPapers.length - scoredPapers.length}',
                            ),
                            _PerfStat(
                              label: 'Average',
                              value: avgPct == null
                                  ? '—'
                                  : '${avgPct.toStringAsFixed(1)}%',
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ] else if (_tab == 'revision') ...[
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Revision Outcomes',
                            style: TrululuTypography.headlineMd(context)),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 16,
                          runSpacing: 8,
                          children: [
                            _PerfStat(
                                label: 'Forgot',
                                value: '${reviewOutcomes['Forgot']}'),
                            _PerfStat(
                                label: 'Struggled',
                                value: '${reviewOutcomes['Struggled']}'),
                            _PerfStat(
                                label: 'Confident',
                                value: '${reviewOutcomes['Confident']}'),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Divider(color: c.outlineVariant),
                        Text('Due now (${dueReviews.length})',
                            style: TrululuTypography.titleMd(context)),
                        for (final r in dueReviews)
                          ListTile(
                            contentPadding: EdgeInsets.zero,
                            title: Text(r.topic.title ?? 'Topic'),
                            trailing: Text(
                              'Stage ${r.topic.schedule!.stage}',
                              style: TrululuTypography.monoSm(context,
                                  color: c.primary),
                            ),
                            onTap: () => Navigator.of(context).push(
                              MaterialPageRoute<void>(
                                builder: (_) =>
                                    TopicDetailScreen(topicId: r.topic.id),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ] else ...[
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Wrap(
                          alignment: WrapAlignment.spaceBetween,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          spacing: 8,
                          children: [
                            Text('Papers Log',
                                style: TrululuTypography.headlineMd(context)),
                            Wrap(
                              spacing: 4,
                              children: [
                                OutlinedButton.icon(
                                  onPressed: () =>
                                      _exportPapersCsv(context, ctrl),
                                  icon: const Icon(Icons.download, size: 16),
                                  label: const Text('CSV'),
                                ),
                                FilledButton.icon(
                                  onPressed: () =>
                                      _showAddAssessmentDialog(context),
                                  icon: const Icon(Icons.add, size: 16),
                                  label: const Text('Add paper'),
                                ),
                              ],
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        if (filteredPapers.isEmpty)
                          Text('No papers logged yet.',
                              style: TrululuTypography.bodyMd(context,
                                  color: c.onSurfaceVariant))
                        else
                          for (final p in filteredPapers) ...[
                            Divider(color: c.outlineVariant),
                            Padding(
                              padding: const EdgeInsets.symmetric(vertical: 8),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(p.title ?? 'Paper',
                                            style: TrululuTypography.titleMd(
                                                context)),
                                      ),
                                      if (p.score != null &&
                                          p.maximum != null &&
                                          p.maximum! > 0)
                                        Text(
                                          '${((p.score! / p.maximum!) * 100).round()}%',
                                          style: TrululuTypography.monoSm(
                                              context),
                                        )
                                      else
                                        Container(
                                          padding: const EdgeInsets.symmetric(
                                              horizontal: 6, vertical: 2),
                                          decoration: BoxDecoration(
                                            color: c.plannerNote,
                                            borderRadius:
                                                BorderRadius.circular(4),
                                          ),
                                          child: Text('Pending',
                                              style: TrululuTypography.labelSm(
                                                  context,
                                                  color: c.onSurface)),
                                        ),
                                    ],
                                  ),
                                  Text(
                                    '${p.paper ?? 'Paper'} · ${p.date ?? ''}',
                                    style: TrululuTypography.labelSm(context),
                                  ),
                                  if (p.correction != null &&
                                      p.correction!['completedOn'] == null)
                                    TextButton(
                                      onPressed: () =>
                                          ctrl.saveAssessmentCorrection(p,
                                              markComplete: true),
                                      child: const Text(
                                          'Mark corrections complete'),
                                    ),
                                ],
                              ),
                            ),
                          ],
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _PerfStat extends StatelessWidget {
  const _PerfStat({required this.label, required this.value});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: TrululuTypography.labelSm(context)),
        Text(value, style: TrululuTypography.monoLg(context, size: 20)),
      ],
    );
  }
}

class _NbLegend extends StatelessWidget {
  const _NbLegend({required this.color, required this.label});
  final Color color;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        StudySquare(color: color, size: 12, radius: 2),
        const SizedBox(width: 5),
        Text(label, style: TrululuTypography.labelSm(context)),
      ],
    );
  }
}

class _EvidenceRow extends StatelessWidget {
  const _EvidenceRow({
    required this.label,
    required this.value,
    this.emphasized = false,
  });

  final String label;
  final String value;
  final bool emphasized;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        children: [
          Expanded(
            child: Text(
              label,
              overflow: TextOverflow.ellipsis,
              style: TrululuTypography.bodyMd(context,
                  color: emphasized ? c.onSurface : c.onSurfaceVariant),
            ),
          ),
          const SizedBox(width: 8),
          Text(
            value,
            style: TrululuTypography.monoSm(context,
                color: emphasized ? c.onSurface : c.onSurfaceVariant),
          ),
        ],
      ),
    );
  }
}

class _CoverageBar extends StatelessWidget {
  const _CoverageBar({
    required this.label,
    required this.ratio,
    required this.color,
  });

  final String label;
  final double ratio;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                label,
                overflow: TextOverflow.ellipsis,
                style: TrululuTypography.labelSm(context, color: c.onSurface),
              ),
            ),
            const SizedBox(width: 8),
            Text('${(ratio * 100).round()}%',
                style: TrululuTypography.monoSm(context)),
          ],
        ),
        const SizedBox(height: 6),
        ClipRRect(
          borderRadius: BorderRadius.circular(999),
          child: LinearProgressIndicator(
            value: ratio,
            minHeight: 10,
            backgroundColor: c.surfaceContainerHigh,
            valueColor: AlwaysStoppedAnimation(color),
          ),
        ),
      ],
    );
  }
}

class _AnalyticsStat extends StatelessWidget {
  const _AnalyticsStat({required this.label, required this.value});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          overflow: TextOverflow.ellipsis,
          style: TrululuTypography.labelSm(context),
        ),
        Text(
          value,
          overflow: TextOverflow.ellipsis,
          style: TrululuTypography.monoSm(context, color: c.onSurface),
        ),
      ],
    );
  }
}
