import 'package:material_ui/material_ui.dart';

import '../data/workspace_controller.dart';
import '../models/al_logic.dart';
import '../models/record_models.dart';
import '../theme/paper_widgets.dart';
import '../theme/trululu_theme.dart';
import 'app_shell.dart';
import 'journey_screen.dart';
import 'settings_screen.dart';
import 'topic_detail_screen.dart';

/// Screen 1: Today (Home) — full parity with web `src/today.tsx` and
/// `src/pilot-today.tsx`. Zero fabricated study records.
class TodayScreen extends StatefulWidget {
  const TodayScreen({super.key});

  @override
  State<TodayScreen> createState() => _TodayScreenState();
}

class _TodayScreenState extends State<TodayScreen> {
  bool _pendingExpanded = false;
  bool _attentionExpanded = false;
  final Set<String> _dismissedToday = {};
  String _reviewFilter = 'due'; // due | overdue | today | upcoming

  String _greeting(String username) {
    final minute = ColomboTime.minutesNow();
    final tod = minute < 720
        ? 'morning'
        : minute < 1080
            ? 'afternoon'
            : 'evening';
    final short = username.toLowerCase() == 'nadula'
        ? 'Nadu'
        : username.isNotEmpty
            ? '${username[0].toUpperCase()}${username.substring(1)}'
            : 'there';
    return 'Good $tod, $short.';
  }

  Future<void> _showEnterMarksDialog(
    BuildContext context,
    StudyRecord assessment,
  ) async {
    final scoreCtrl = TextEditingController();
    final maxCtrl = TextEditingController(text: '100');
    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(assessment.title ?? 'Enter marks'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: scoreCtrl,
              keyboardType:
                  const TextInputType.numberWithOptions(decimal: true),
              autofocus: true,
              decoration: const InputDecoration(labelText: 'Score'),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: maxCtrl,
              keyboardType:
                  const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(labelText: 'Maximum marks'),
            ),
          ],
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Cancel')),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Save marks'),
          ),
        ],
      ),
    );
    if (saved == true && context.mounted) {
      final score = double.tryParse(scoreCtrl.text.trim());
      final max = double.tryParse(maxCtrl.text.trim());
      if (score != null && max != null && max > 0 && score >= 0 && score <= max) {
        await WorkspaceScope.of(context)
            .saveAssessmentMarks(assessment, score, max);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final ctrl = WorkspaceScope.of(context);
    final today = ctrl.today;
    final prefs = ctrl.preferences;
    final timer = ctrl.activeTimer;

    // 1. Real actual study seconds (independent only)
    final todaySeconds = AlCalculations.secondsForDay(ctrl.sessions, today);
    final weekSeconds =
        AlCalculations.weekIndependentSeconds(ctrl.sessions, today);
    final bySubject =
        AlCalculations.subjectSecondsForDay(ctrl.sessions, today);
    final todayMinutes = todaySeconds ~/ 60;
    final targetMinutes = prefs.dailyTargetMinutes;
    final confirmedDay = ctrl.plannerDayFor(today);
    final dayBudget = confirmedDay != null
        ? (confirmedDay.data['focusBudgetMinutes'] as num?)?.toInt()
        : (targetMinutes > 0 ? targetMinutes : null);
    final dayType = AlCalculations.routineDayType(today, prefs);
    final isRestDay = dayBudget == 0 || (confirmedDay == null && dayType == 'rest');

    // Study squares (1 sq = 30m, Combined Maths shares amber #E99C49)
    final combinedMathsSecs =
        (bySubject['al-2028-subject-0'] ?? 0) + (bySubject['al-2028-subject-1'] ?? 0);
    final squareGroups = <(String, Color, int)>[
      ('Combined Maths', c.subjectMaths, combinedMathsSecs),
      ('Physics', c.subjectPhysics, bySubject['al-2028-subject-2'] ?? 0),
      ('Chemistry', c.subjectChemistry, bySubject['al-2028-subject-3'] ?? 0),
    ];
    final squares = <(Color, String)>[];
    for (final g in squareGroups) {
      final count = (g.$3 ~/ 1800).clamp(0, 12);
      for (var i = 0; i < count; i++) {
        squares.add((g.$2, '${g.$1} · 30m'));
      }
    }
    final capacityMins = dayBudget ?? (targetMinutes > 0 ? targetMinutes : 180);
    final targetSquares = (capacityMins / 30).ceil().clamp(4, 12);
    final emptyCount = (targetSquares - squares.length).clamp(0, targetSquares);

    // 2. Due & upcoming reviews
    final allDue =
        AlCalculations.prioritizeDueReviews(ctrl.topics, ctrl.exams, today);
    final upcomingReviews = ctrl.topics
        .where((t) =>
            !t.archived &&
            t.schedule != null &&
            t.schedule!.due.compareTo(today) > 0)
        .toList()
      ..sort((a, b) => a.schedule!.due.compareTo(b.schedule!.due));

    final filteredReviews = switch (_reviewFilter) {
      'overdue' => allDue
          .where((r) => ColomboTime.dayDistance(r.topic.schedule!.due, today) > 0)
          .toList(),
      'today' =>
        allDue.where((r) => r.topic.schedule!.due == today).toList(),
      'upcoming' => upcomingReviews
          .map((t) => PrioritizedReview(topic: t, tier: 'ordinary'))
          .toList(),
      _ => allDue,
    };

    final reviewBudget = prefs.reviewBudgetMinutes;
    final actualReviewMins = AlCalculations.secondsForDay(
          ctrl.sessions.where((s) => s.purpose == 'Revising').toList(),
          today,
        ) ~/
        60;
    final reviewRatio =
        reviewBudget > 0 ? (actualReviewMins / reviewBudget).clamp(0.0, 1.0) : 0.0;

    // 3. Pending paper marks
    final pendingPapers = ctrl.assessments
        .where((a) => a.score == null || a.maximum == null)
        .toList()
      ..sort((a, b) => (b.date ?? '').compareTo(a.date ?? ''));

    // 4. Needs attention (missed school/tuition lessons)
    final attentionItems = <({StudyRecord topic, String badge})>[];
    for (final topic in ctrl.topicIndex.leaves) {
      final cov = ctrl.lessonIndex.coverageFor(topic, prefs);
      if (cov.school.missed.isNotEmpty) {
        attentionItems.add((topic: topic, badge: 'Missed school'));
      } else if (cov.tuition.missed.isNotEmpty) {
        attentionItems.add((topic: topic, badge: 'Class backlog'));
      }
    }
    final visibleAttention = _attentionExpanded
        ? attentionItems
        : attentionItems.take(2).toList();

    // 5. Today's plan snapshot
    final todayTasks = ctrl.tasks
        .where((t) => (t.date ?? today) == today)
        .toList()
      ..sort((a, b) => (a.startMinute ?? 9999).compareTo(b.startMinute ?? 9999));
    final unfinishedCount = todayTasks.where((t) => t.completed == null).length;

    // 6. Upcoming exams
    final upcomingExams = ctrl.exams
        .where((e) => !e.archived && (e.date == null || e.date!.compareTo(today) >= 0))
        .toList()
      ..sort((a, b) => (a.date ?? '~').compareTo(b.date ?? '~'));

    // 7. Lead suggestion (active timer takes top priority)
    final candidateReview = allDue
        .where((r) => !_dismissedToday.contains(r.topic.id))
        .firstOrNull;
    final candidateAttention = attentionItems
        .where((a) => !_dismissedToday.contains(a.topic.id))
        .firstOrNull;
    final fallbackLeaf = ctrl.topicIndex.leaves
        .where((t) => !_dismissedToday.contains(t.id) && t.learning != 'Confident')
        .firstOrNull;
    final leadTopic = candidateReview?.topic ??
        candidateAttention?.topic ??
        fallbackLeaf;
    final leadReason = timer != null
        ? (ctrl.finishDraft != null
            ? 'Time frozen on this device'
            : timer.isRunning
                ? 'Focus session running locally'
                : 'Session paused on this device')
        : candidateReview != null
            ? (candidateReview.reason ?? 'Due review')
            : candidateAttention != null
                ? candidateAttention.badge
                : leadTopic != null
                    ? 'Continue where you left off'
                    : null;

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
                      HighlighterTitle('Today'),
                      const SizedBox(height: 2),
                      Text(
                        '${_greeting(ctrl.username)} · ${ColomboTime.formatShortDate(today)}',
                        overflow: TextOverflow.ellipsis,
                        style: TrululuTypography.labelSm(context),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                SyncBadge(
                  label: ctrl.syncLabel,
                  dotColor: ctrl.mode == WorkspaceMode.cloud && !ctrl.fromCache
                      ? c.success
                      : c.warning,
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                        builder: (_) => const SettingsScreen()),
                  ),
                ),
                IconButton(
                  tooltip: 'Settings',
                  visualDensity: VisualDensity.compact,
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
                160,
              ),
              children: [
                // Quick Academic Journey link
                Align(
                  alignment: Alignment.centerLeft,
                  child: ActionChip(
                    avatar: Icon(Icons.explore_outlined,
                        size: 16, color: c.primary),
                    label: Text(
                      'Open Academic Journey',
                      style: TrululuTypography.labelSm(
                        context,
                        color: c.primary,
                      ),
                    ),
                    backgroundColor: c.surfaceContainerLow,
                    side: BorderSide(color: c.outline),
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => Scaffold(
                          body: JourneyScreen(
                            onBackToOutline: () => Navigator.of(context).pop(),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),

                const SizedBox(height: TrululuSpacing.sm),

                // 1. Lead "Next step" Hero Card
                PaperCard(
                  borderColor: timer != null ? c.primary : c.outline,
                  borderWidth: timer != null ? 1.5 : 1,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  isRestDay && timer == null
                                      ? 'REST DAY · OPTIONAL STUDY'
                                      : 'NEXT STEP',
                                  style: TrululuTypography.monoSm(
                                    context,
                                    color: c.primary,
                                  ),
                                ),
                                const SizedBox(height: 6),
                                Wrap(
                                  spacing: 8,
                                  runSpacing: 4,
                                  crossAxisAlignment: WrapCrossAlignment.center,
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                          horizontal: 8, vertical: 3),
                                      decoration: BoxDecoration(
                                        color: c.surfaceContainer,
                                        borderRadius: BorderRadius.circular(999),
                                        border: Border.all(color: c.outline),
                                      ),
                                      child: Row(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          SubjectDot(
                                            color: c.subjectColor(
                                                timer?.subject ??
                                                    leadTopic?.subject),
                                            size: 8,
                                          ),
                                          const SizedBox(width: 6),
                                          Text(
                                            timer != null
                                                ? c.subjectShortLabel(
                                                    timer.subject)
                                                : leadTopic != null
                                                    ? c.subjectShortLabel(
                                                        leadTopic.subject)
                                                    : 'A/L 2028',
                                            style: TrululuTypography.labelSm(
                                              context,
                                              color: c.onSurface,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                    if (leadReason != null)
                                      Text(
                                        leadReason,
                                        style:
                                            TrululuTypography.labelSm(context),
                                      ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  timer != null
                                      ? (ctrl.finishDraft != null
                                          ? 'Finish saving your session'
                                          : timer.isRunning
                                              ? 'Focus in progress'
                                              : 'Session paused')
                                      : (leadTopic?.title ??
                                          'Choose your first step'),
                                  style: TrululuTypography.headlineMd(context),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 12),
                          const FlorkSketch(
                            assetPath: 'assets/images/sketch_flork_study.jpg',
                            size: 72,
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Text(
                        timer != null
                            ? '${timer.topicTitle ?? c.subjectShortLabel(timer.subject)} · ${timer.purpose} · ${ColomboTime.formatHMS(timer.elapsedMs() ~/ 1000)}'
                            : leadTopic != null
                                ? '${leadTopic.learning} · Est. ${AlCalculations.reviewEstimate(leadTopic, prefs)}m'
                                : 'Add topics in Studies or plan a study session to get started.',
                        style: TrululuTypography.bodyMd(
                          context,
                          color: c.onSurfaceVariant,
                        ),
                      ),
                      const SizedBox(height: 14),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          FilledButton.icon(
                            onPressed: () =>
                                AppShell.maybeOf(context)?.openFocus(
                              subjectId: timer?.subject ??
                                  leadTopic?.subject ??
                                  'al-2028-subject-2',
                              topicId: timer?.topic ?? leadTopic?.id,
                              topicTitle: timer?.topicTitle ?? leadTopic?.title,
                              purpose: candidateReview != null
                                  ? 'Revising'
                                  : 'Practicing',
                            ),
                            icon: Icon(Icons.play_arrow,
                                size: 18, color: c.onPrimary),
                            label: Text(
                              timer != null
                                  ? 'View timer'
                                  : leadTopic != null
                                      ? 'Start now'
                                      : 'Choose subject',
                              style: TrululuTypography.labelLg(
                                context,
                                color: c.onPrimary,
                              ),
                            ),
                            style: FilledButton.styleFrom(
                              backgroundColor: c.primary,
                              foregroundColor: c.onPrimary,
                            ),
                          ),
                          OutlinedButton(
                            onPressed: () {
                              if (leadTopic != null) {
                                Navigator.of(context).push(
                                  MaterialPageRoute<void>(
                                    builder: (_) => TopicDetailScreen(
                                        topicId: leadTopic.id),
                                  ),
                                );
                              } else {
                                AppShell.maybeOf(context)?.selectTab(1);
                              }
                            },
                            child: Text(leadTopic != null ? 'Open' : 'Studies'),
                          ),
                          if (timer == null && leadTopic != null)
                            TextButton(
                              onPressed: () => setState(
                                  () => _dismissedToday.add(leadTopic.id)),
                              child: const Text('Dismiss'),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: TrululuSpacing.section),

                // 2. Actual Study Card (3 metrics + Combined Maths amber squares)
                PaperCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 16,
                        runSpacing: 8,
                        children: [
                          _MetricChip(
                            label: 'Studied today',
                            value: ColomboTime.formatDuration(todaySeconds),
                          ),
                          InkWell(
                            onTap: targetMinutes == 0
                                ? () => Navigator.of(context).push(
                                      MaterialPageRoute<void>(
                                        builder: (_) => const SettingsScreen(),
                                      ),
                                    )
                                : null,
                            child: _MetricChip(
                              label: 'Daily target',
                              value: targetMinutes > 0
                                  ? ColomboTime.formatDuration(targetMinutes * 60)
                                  : 'Set target',
                              valueColor:
                                  targetMinutes > 0 ? null : c.primary,
                            ),
                          ),
                          _MetricChip(
                            label: 'This week',
                            value: ColomboTime.formatDuration(weekSeconds),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Divider(color: c.outlineVariant),
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 4,
                        runSpacing: 4,
                        children: [
                          for (final sq in squares)
                            StudySquare(color: sq.$1, tooltip: sq.$2),
                          for (var i = 0; i < emptyCount; i++)
                            const DashedSquare(),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Wrap(
                        alignment: WrapAlignment.spaceBetween,
                        spacing: 12,
                        runSpacing: 6,
                        children: [
                          Wrap(
                            spacing: 12,
                            runSpacing: 4,
                            children: [
                              _LegendItem(
                                  color: c.subjectMaths,
                                  label: 'Combined Maths'),
                              _LegendItem(
                                  color: c.subjectPhysics, label: 'Physics'),
                              _LegendItem(
                                  color: c.subjectChemistry, label: 'Chemistry'),
                            ],
                          ),
                          Text('1 sq = 30m',
                              style: TrululuTypography.monoSm(context)),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Text(
                        '${isRestDay ? 'Rest day · 0 min available' : dayBudget != null ? '$dayBudget min available · ${(dayBudget - todayMinutes).clamp(0, 1440)} min left' : 'No availability set'} · $unfinishedCount unfinished study ${unfinishedCount == 1 ? 'entry' : 'entries'}',
                        style: TrululuTypography.labelSm(context),
                      ),
                    ],
                  ),
                ),

                // 3. Pending Paper Marks (collapsible)
                if (pendingPapers.isNotEmpty) ...[
                  const SizedBox(height: TrululuSpacing.section),
                  PaperCard(
                    padding: EdgeInsets.zero,
                    clip: true,
                    child: Column(
                      children: [
                        InkWell(
                          onTap: () => setState(
                              () => _pendingExpanded = !_pendingExpanded),
                          child: Padding(
                            padding: const EdgeInsets.all(TrululuSpacing.lg),
                            child: Row(
                              children: [
                                Icon(Icons.assignment_late_outlined,
                                    size: 18, color: c.warning),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text('Pending paper marks',
                                          style: TrululuTypography.titleMd(
                                              context)),
                                      Text(
                                        '${pendingPapers.length} written · separate from study workload',
                                        style:
                                            TrululuTypography.labelSm(context),
                                      ),
                                    ],
                                  ),
                                ),
                                Icon(
                                  _pendingExpanded
                                      ? Icons.expand_less
                                      : Icons.expand_more,
                                  color: c.onSurfaceVariant,
                                ),
                              ],
                            ),
                          ),
                        ),
                        if (_pendingExpanded) ...[
                          Divider(color: c.outline),
                          for (final paper in pendingPapers)
                            ListTile(
                              leading: SubjectDot(
                                color: c.subjectColor(paper.subject),
                                size: 10,
                              ),
                              title: Text(paper.title ?? 'Assessment'),
                              subtitle: Text(paper.date ?? ''),
                              trailing: Text(
                                'Enter marks',
                                style: TrululuTypography.labelSm(
                                  context,
                                  color: c.primary,
                                ),
                              ),
                              onTap: () =>
                                  _showEnterMarksDialog(context, paper),
                            ),
                        ],
                      ],
                    ),
                  ),
                ],

                const SizedBox(height: TrululuSpacing.section),

                // 4. Due Reviews Queue with Filter Dropdown + Budget Bar
                Row(
                  children: [
                    Expanded(
                      child: Text('Due reviews',
                          style: TrululuTypography.headlineMd(context)),
                    ),
                    DropdownButton<String>(
                      value: _reviewFilter,
                      underline: const SizedBox.shrink(),
                      items: const [
                        DropdownMenuItem(value: 'due', child: Text('All due')),
                        DropdownMenuItem(
                            value: 'overdue', child: Text('Overdue')),
                        DropdownMenuItem(
                            value: 'today', child: Text('Due today')),
                        DropdownMenuItem(
                            value: 'upcoming', child: Text('Upcoming')),
                      ],
                      onChanged: (v) =>
                          setState(() => _reviewFilter = v ?? 'due'),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      isRestDay
                          ? 'Review suggestions paused on rest day'
                          : 'Daily review budget',
                      style: TrululuTypography.labelSm(context),
                    ),
                    Text(
                      '$actualReviewMins / ${reviewBudget}m',
                      style: TrululuTypography.monoSm(context),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                ClipRRect(
                  borderRadius: BorderRadius.circular(999),
                  child: LinearProgressIndicator(
                    value: reviewRatio,
                    minHeight: 6,
                    backgroundColor: c.surfaceContainerHigh,
                    valueColor: AlwaysStoppedAnimation(c.primary),
                  ),
                ),
                const SizedBox(height: 10),
                PaperCard(
                  padding: EdgeInsets.zero,
                  child: filteredReviews.isEmpty
                      ? Padding(
                          padding: const EdgeInsets.all(TrululuSpacing.lg),
                          child: Text(
                            _reviewFilter == 'upcoming'
                                ? 'No upcoming scheduled reviews.'
                                : 'No spaced reviews matching this filter.',
                            style: TrululuTypography.bodyMd(
                              context,
                              color: c.onSurfaceVariant,
                            ),
                          ),
                        )
                      : Column(
                          children: [
                            for (var i = 0; i < filteredReviews.length; i++) ...[
                              if (i > 0) Divider(color: c.outlineVariant),
                              _DueReviewRow(
                                review: filteredReviews[i],
                                today: today,
                                estMinutes: AlCalculations.reviewEstimate(
                                    filteredReviews[i].topic, prefs),
                                onOpen: () => Navigator.of(context).push(
                                  MaterialPageRoute<void>(
                                    builder: (_) => TopicDetailScreen(
                                        topicId: filteredReviews[i].topic.id),
                                  ),
                                ),
                                onReview: () =>
                                    AppShell.maybeOf(context)?.openFocus(
                                  subjectId: filteredReviews[i].topic.subject,
                                  topicId: filteredReviews[i].topic.id,
                                  topicTitle: filteredReviews[i].topic.title,
                                  purpose: 'Revising',
                                ),
                              ),
                            ],
                          ],
                        ),
                ),

                const SizedBox(height: TrululuSpacing.section),

                // 5. Needs Attention / Coverage Gaps
                Row(
                  children: [
                    Expanded(
                      child: Text('Needs attention',
                          style: TrululuTypography.headlineMd(context)),
                    ),
                    if (attentionItems.length > 2)
                      TextButton(
                        onPressed: () => setState(
                            () => _attentionExpanded = !_attentionExpanded),
                        child: Text(_attentionExpanded
                            ? 'Show less'
                            : 'Show all (${attentionItems.length})'),
                      ),
                  ],
                ),
                const SizedBox(height: 6),
                PaperCard(
                  padding: EdgeInsets.zero,
                  child: attentionItems.isEmpty
                      ? Padding(
                          padding: const EdgeInsets.all(TrululuSpacing.lg),
                          child: Text(
                            'No missed school or tuition coverage gaps right now.',
                            style: TrululuTypography.bodyMd(
                              context,
                              color: c.onSurfaceVariant,
                            ),
                          ),
                        )
                      : Column(
                          children: [
                            for (var i = 0;
                                i < visibleAttention.length;
                                i++) ...[
                              if (i > 0) Divider(color: c.outlineVariant),
                              ListTile(
                                leading: SubjectDot(
                                  color: c.subjectColor(
                                      visibleAttention[i].topic.subject),
                                  size: 10,
                                ),
                                title: Text(
                                  visibleAttention[i].topic.title ?? 'Topic',
                                ),
                                trailing: Container(
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 8, vertical: 3),
                                  decoration: BoxDecoration(
                                    color: c.surfaceContainerHigh,
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Text(
                                    visibleAttention[i].badge,
                                    style: TrululuTypography.labelSm(context),
                                  ),
                                ),
                                onTap: () => Navigator.of(context).push(
                                  MaterialPageRoute<void>(
                                    builder: (_) => TopicDetailScreen(
                                        topicId: visibleAttention[i].topic.id),
                                  ),
                                ),
                              ),
                            ],
                          ],
                        ),
                ),

                const SizedBox(height: TrululuSpacing.section),

                // 6. Today's Plan Snapshot (Dashed = Planned != Actual)
                Row(
                  children: [
                    Expanded(
                      child: Text("Today's plan",
                          style: TrululuTypography.headlineMd(context)),
                    ),
                    TextButton(
                      onPressed: () =>
                          AppShell.maybeOf(context)?.selectTab(2),
                      child: const Text('Open Planner'),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                DashedPaperCard(
                  child: todayTasks.isEmpty
                      ? Padding(
                          padding: const EdgeInsets.all(TrululuSpacing.lg),
                          child: Text(
                            'No study blocks scheduled for today. Add blocks in Planner.',
                            style: TrululuTypography.bodyMd(
                              context,
                              color: c.onSurfaceVariant,
                            ),
                          ),
                        )
                      : Column(
                          children: [
                            for (var i = 0; i < todayTasks.length; i++) ...[
                              if (i > 0) Divider(color: c.outlineVariant),
                              ListTile(
                                leading: Checkbox(
                                  value: todayTasks[i].completed != null,
                                  onChanged: (_) =>
                                      ctrl.toggleTaskCompleted(todayTasks[i]),
                                ),
                                title: Text(
                                  todayTasks[i].title ?? 'Study block',
                                  style: TrululuTypography.bodyMd(
                                    context,
                                    decoration:
                                        todayTasks[i].completed != null
                                            ? TextDecoration.lineThrough
                                            : null,
                                  ),
                                ),
                                subtitle: Text(
                                  todayTasks[i].startMinute != null
                                      ? '${ColomboTime.formatMinutesOfDay(todayTasks[i].startMinute!)}–${ColomboTime.formatMinutesOfDay(todayTasks[i].startMinute! + (todayTasks[i].slotMinutes ?? 45))} · ${todayTasks[i].purpose ?? 'Planned'}'
                                      : (todayTasks[i].purpose ?? 'Planned'),
                                  style: TrululuTypography.monoSm(context),
                                ),
                              ),
                            ],
                          ],
                        ),
                ),

                // 7. Upcoming Exams
                if (upcomingExams.isNotEmpty) ...[
                  const SizedBox(height: TrululuSpacing.section),
                  Text('Upcoming exams',
                      style: TrululuTypography.headlineMd(context)),
                  const SizedBox(height: 8),
                  PaperCard(
                    padding: EdgeInsets.zero,
                    child: Column(
                      children: [
                        for (var i = 0; i < upcomingExams.length; i++) ...[
                          if (i > 0) Divider(color: c.outlineVariant),
                          Builder(builder: (_) {
                            final exam = upcomingExams[i];
                            final days = exam.date != null
                                ? ColomboTime.dayDistance(today, exam.date!)
                                : null;
                            final conf = exam.topicIds
                                .where((id) =>
                                    ctrl.topicIndex.byId[id]?.learning ==
                                    'Confident')
                                .length;
                            return ListTile(
                              leading: SubjectDot(
                                color: c.subjectColor(exam.subject),
                                size: 10,
                              ),
                              title: Text(exam.title ?? 'Exam'),
                              subtitle: Text(
                                '${exam.scopeStatus} scope · $conf/${exam.topicIds.length} confident',
                                style: TrululuTypography.labelSm(context),
                              ),
                              trailing: Text(
                                days == null ? 'Undated' : '${days}d',
                                style: TrululuTypography.monoSm(
                                  context,
                                  color: c.primary,
                                ),
                              ),
                            );
                          }),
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

class _MetricChip extends StatelessWidget {
  const _MetricChip({
    required this.label,
    required this.value,
    this.valueColor,
  });

  final String label;
  final String value;
  final Color? valueColor;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: TrululuTypography.labelSm(context)),
        Text(
          value,
          style: TrululuTypography.monoLg(context,
              size: 18, color: valueColor),
        ),
      ],
    );
  }
}

class _LegendItem extends StatelessWidget {
  const _LegendItem({required this.color, required this.label});
  final Color color;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        StudySquare(color: color, size: 10, radius: 2),
        const SizedBox(width: 4),
        Text(label, style: TrululuTypography.labelSm(context)),
      ],
    );
  }
}

class _DueReviewRow extends StatelessWidget {
  const _DueReviewRow({
    required this.review,
    required this.today,
    required this.estMinutes,
    required this.onOpen,
    required this.onReview,
  });

  final PrioritizedReview review;
  final String today;
  final int estMinutes;
  final VoidCallback onOpen;
  final VoidCallback onReview;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final sched = review.topic.schedule!;
    final delta = ColomboTime.dayDistance(sched.due, today);
    final dueLabel = delta > 0
        ? 'Overdue ${delta}d'
        : delta == 0
            ? 'Due today'
            : 'In ${-delta}d';

    return InkWell(
      onTap: onOpen,
      child: Padding(
        padding: const EdgeInsets.all(TrululuSpacing.md),
        child: Row(
          children: [
            SubjectDot(color: c.subjectColor(review.topic.subject), size: 10),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    review.topic.title ?? 'Topic',
                    style: TrululuTypography.titleMd(context),
                  ),
                  Wrap(
                    spacing: 6,
                    runSpacing: 2,
                    children: [
                      Text(
                        dueLabel,
                        style: TrululuTypography.labelSm(
                          context,
                          color: delta > 0 ? c.error : c.onSurfaceVariant,
                        ),
                      ),
                      Text(
                        '· ${estMinutes}m · Stage ${sched.stage}',
                        style: TrululuTypography.monoSm(context),
                      ),
                      if (review.reason != null)
                        Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 6, vertical: 1),
                          decoration: BoxDecoration(
                            color: c.plannerNote,
                            borderRadius: BorderRadius.circular(4),
                          ),
                          child: Text(
                            review.reason!,
                            style: TrululuTypography.labelSm(
                              context,
                              color: c.onSurface,
                            ),
                          ),
                        ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            OutlinedButton(
              onPressed: onReview,
              style: OutlinedButton.styleFrom(
                backgroundColor: c.primaryContainer,
                side: BorderSide(color: c.outline),
                shape: const StadiumBorder(),
              ),
              child: Text(
                'Review',
                style: TrululuTypography.labelSm(
                  context,
                  color: c.onPrimaryContainer,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
