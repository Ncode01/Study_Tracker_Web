import 'dart:math' as math;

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

/// Studies screen — 4-tab notebook workspace (`Overview`, `Syllabus`, `Classes`,
/// `Recovery`) combining the Trululu visual hierarchy with full web parity
/// (`src/syllabus.tsx`, `src/pilot-map.tsx`, `src/study-row.tsx`, `src/ink-lessons.tsx`).
class StudiesScreen extends StatefulWidget {
  const StudiesScreen({super.key});

  @override
  State<StudiesScreen> createState() => _StudiesScreenState();
}

class _StudiesScreenState extends State<StudiesScreen> {
  String _tab = 'overview'; // overview | syllabus | classes | recovery
  String _selectedSubjectId = 'al-2028-subject-2';
  String _query = '';
  String _filter = 'All';
  String _classFilter = 'All'; // All | school | tuition | missed
  bool _showJourney = false;
  bool _showFilters = false;
  bool _allExpanded = false;
  String? _selectedExamId;
  final Set<String> _selectedTopicIds = {};
  final Set<String> _expandedIds = {};

  static const _learningDescriptions = {
    'Not started': "I haven't studied this yet.",
    'Learning': "I'm still understanding the theory.",
    'Practicing': 'I understand it but need more practice.',
    'Confident': 'I can handle questions independently.',
  };

  String _shortPill(String title) {
    final lower = title.toLowerCase();
    if (lower.contains('pure')) return 'Pure';
    if (lower.contains('applied')) return 'Applied';
    if (lower.contains('phys')) return 'Physics';
    if (lower.contains('chem')) return 'Chemistry';
    return title;
  }

  IconData _subjectIcon(String subjectId) {
    if (subjectId == 'al-2028-subject-2') return Icons.science_outlined;
    if (subjectId == 'al-2028-subject-3') return Icons.biotech_outlined;
    if (subjectId == 'al-2028-subject-0') return Icons.functions_outlined;
    return Icons.architecture_outlined;
  }

  List<StudyRecord> _sortedExamsFor(WorkspaceController ctrl) {
    final today = ctrl.today;
    final list = ctrl.exams
        .where((e) => e.subject == _selectedSubjectId && !e.archived)
        .toList();
    // Upcoming dated exams first, then undated, then past exams (matches web upcomingExams)
    list.sort((a, b) {
      int rank(StudyRecord e) {
        if (e.date == null) return 1;
        return e.date!.compareTo(today) >= 0 ? 0 : 2;
      }

      final r = rank(a).compareTo(rank(b));
      if (r != 0) return r;
      return (a.date ?? '~').compareTo(b.date ?? '~');
    });
    return list;
  }

  Future<void> _importStarterOutline(BuildContext context) async {
    final ctrl = WorkspaceScope.of(context);
    final subjectName = context.trululu.subjectShortLabel(_selectedSubjectId);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Import $subjectName outline?'),
        content: const Text(
          'Adds the official NIE A/L 2028 units and lessons from the bundled syllabus files. Existing topics with matching keys or titles are skipped. No study history or attendance is fabricated.',
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Cancel')),
          FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Import outline')),
        ],
      ),
    );
    if (ok != true || !context.mounted) return;
    final added =
        await ctrl.importStarterOutlineFromCatalog(_selectedSubjectId);
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(added > 0
              ? 'Imported $added syllabus nodes for $subjectName.'
              : 'All syllabus nodes are already present.'),
        ),
      );
    }
  }

  Future<void> _showAddTopicDialog(BuildContext context) async {
    final ctrl = WorkspaceScope.of(context);
    final parents = ctrl.topics
        .where((t) => t.subject == _selectedSubjectId && !t.archived)
        .toList();
    final result = await showDialog<
        ({String title, String? parentId, String difficulty, String ref})>(
      context: context,
      builder: (_) => _AddTopicDialog(
        subjectLabel: context.trululu.subjectShortLabel(_selectedSubjectId),
        parents: parents,
      ),
    );
    if (result == null || result.title.isEmpty || !context.mounted) return;
    final created = await ctrl.addTopic(
      subjectId: _selectedSubjectId,
      title: result.title,
      parentId: result.parentId,
      difficulty: result.difficulty,
    );
    if (result.ref.isNotEmpty) {
      await ctrl.updateTopicMeta(created, practiceReference: result.ref);
    }
    if (result.parentId != null && mounted) {
      setState(() => _expandedIds.add(result.parentId!));
    }
  }

  Future<void> _showExamDialog(BuildContext context,
      {StudyRecord? existing}) async {
    final ctrl = WorkspaceScope.of(context);
    final result = await showDialog<_ExamDialogResult>(
      context: context,
      builder: (_) => _ExamDialog(existing: existing),
    );
    if (result == null || !context.mounted) return;
    if (result.archive && existing != null) {
      await ctrl.archiveExam(existing, true);
      if (mounted && _selectedExamId == existing.id) {
        setState(() => _selectedExamId = null);
      }
      return;
    }
    if (!result.save) return;
    final topicIds = existing != null
        ? existing.topicIds
        : _selectedTopicIds.toList();
    await ctrl.saveExam(
      id: existing?.id,
      subjectId: existing?.subject ?? _selectedSubjectId,
      title: result.title,
      date: result.date.isEmpty ? null : result.date,
      time: existing?.time,
      durationMinutes: existing?.durationMinutes,
      dateStatus: result.dateStatus,
      scopeStatus: topicIds.isEmpty ? 'unknown' : result.scopeStatus,
      series: result.series,
      notes: result.notes,
      topicIds: topicIds,
    );
  }

  Future<void> _showLessonDialog(
    BuildContext context, {
    StudyRecord? existing,
    List<String>? topicIds,
    String titleLabel = 'Lesson',
    String initialSource = 'school',
    String initialAttendance = 'attended',
  }) async {
    final ctrl = WorkspaceScope.of(context);
    final ids = (existing?.topicIds ?? topicIds ?? const <String>[]).toList();
    if (ids.length > 300) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'A lesson supports up to 300 topics (${ids.length} selected). Narrow your selection first.',
          ),
        ),
      );
      return;
    }
    final result = await showDialog<
        ({String source, String attendance, String date, String notes})>(
      context: context,
      builder: (_) => _LessonDialog(
        existing: existing,
        titleLabel: titleLabel,
        initialSource: existing?.source ?? initialSource,
        initialAttendance: existing?.attendance ?? initialAttendance,
        initialDate: existing?.date ?? ctrl.today,
        topicCount: ids.length,
      ),
    );
    if (result == null || !context.mounted) return;
    if (existing != null) {
      await ctrl.updateLesson(
        existing,
        source: result.source,
        date: result.date,
        attendance: result.attendance,
        topicIds: ids,
        notes: result.notes,
      );
    } else {
      await ctrl.addLesson(
        subjectId: _selectedSubjectId,
        source: result.source,
        date: result.date,
        attendance: result.attendance,
        topicIds: ids,
        notes: result.notes,
      );
      if (mounted) setState(() => _selectedTopicIds.clear());
    }
  }

  Future<void> _showBulkLearningSheet(BuildContext context) async {
    final ctrl = WorkspaceScope.of(context);
    final chosen = await showModalBottomSheet<String>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Padding(
              padding: EdgeInsets.all(16),
              child: Text('Set learning state for selected topics'),
            ),
            for (final state in StudySchema.learningStates)
              ListTile(
                title: Text(state),
                subtitle: Text(_learningDescriptions[state] ?? ''),
                onTap: () => Navigator.pop(ctx, state),
              ),
          ],
        ),
      ),
    );
    if (chosen != null && context.mounted) {
      final targets =
          ctrl.topics.where((t) => _selectedTopicIds.contains(t.id));
      await ctrl.setBulkTopicLearning(targets, chosen);
      setState(() => _selectedTopicIds.clear());
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final ctrl = WorkspaceScope.of(context);

    if (_showJourney) {
      return JourneyScreen(
        initialSubjectId: _selectedSubjectId,
        onBackToOutline: () => setState(() => _showJourney = false),
      );
    }

    final subjectExams = _sortedExamsFor(ctrl);
    final activeExam = subjectExams
            .where((e) => e.id == _selectedExamId)
            .firstOrNull ??
        subjectExams.firstOrNull;
    final examTopicSet = activeExam?.topicIds.toSet() ?? const <String>{};

    final leaves = ctrl.topicIndex.under(_selectedSubjectId);
    final subjectLessons = ctrl.lessons
        .where((l) => l.subject == _selectedSubjectId)
        .toList()
      ..sort((a, b) => (b.date ?? '').compareTo(a.date ?? ''));

    // Real metrics for Overview tab
    final coveredCount = leaves
        .where((t) =>
            t.learning == 'Practicing' || t.learning == 'Confident')
        .length;
    final confidentCount =
        leaves.where((t) => t.learning == 'Confident').length;
    final enrolledCount = leaves.where((t) => t.schedule != null).length;
    final revisedOnceCount =
        leaves.where((t) => t.schedule?.lastReviewed != null).length;
    final schoolCoveredCount = leaves
        .where((t) =>
            ctrl.lessonIndex
                .coverageFor(t, ctrl.preferences)
                .school
                .status ==
            'covered')
        .length;
    final tuitionCoveredCount = leaves
        .where((t) =>
            ctrl.lessonIndex
                .coverageFor(t, ctrl.preferences)
                .tuition
                .status ==
            'covered')
        .length;
    final overallPct = leaves.isEmpty ? 0.0 : coveredCount / leaves.length;

    // Filter predicate
    final qLower = _query.trim().toLowerCase();
    bool matchesLeaf(StudyRecord t) {
      if (qLower.isNotEmpty &&
          !(t.title ?? '').toLowerCase().contains(qLower)) {
        return false;
      }
      final cov = ctrl.lessonIndex.coverageFor(t, ctrl.preferences);
      final missed =
          cov.school.missed.isNotEmpty || cov.tuition.missed.isNotEmpty;
      final due = t.schedule != null &&
          t.schedule!.due.compareTo(ctrl.today) <= 0;
      return switch (_filter) {
        'Exam' => examTopicSet.contains(t.id),
        'Gaps' => missed || due || t.learning == 'Not started',
        'Revision due' => due,
        'Missed' => missed,
        'School backlog' => cov.school.missed.isNotEmpty,
        'Class backlog' => cov.tuition.missed.isNotEmpty,
        'Not started' => t.learning == 'Not started',
        'Confident' => t.learning == 'Confident',
        'Selected only' => _selectedTopicIds.contains(t.id),
        _ => true,
      };
    }

    int countForFilter(String f) {
      final old = _filter;
      _filter = f;
      final count = leaves.where(matchesLeaf).length;
      _filter = old;
      return count;
    }

    // Missed recovery groups
    final missedLessons = subjectLessons
        .where((l) =>
            l.attendance == 'missed' &&
            l.recoveryDismissedOn == null &&
            l.topicIds.any((id) => !l.caughtUpTopicIds.contains(id)))
        .toList();

    // Next best action for Overview
    final dueInSubject = AlCalculations.prioritizeDueReviews(
      leaves,
      subjectExams,
      ctrl.today,
    );
    final nextTopic = dueInSubject.firstOrNull?.topic ??
        missedLessons
            .expand((l) => l.topicIds
                .where((id) => !l.caughtUpTopicIds.contains(id))
                .map((id) => ctrl.topicIndex.byId[id])
                .whereType<StudyRecord>())
            .firstOrNull ??
        leaves.where((t) => t.learning != 'Confident').firstOrNull;

    final topLevel = ctrl.topics
        .where((t) =>
            t.subject == _selectedSubjectId &&
            t.parent == null &&
            !t.archived)
        .toList()
      ..sort((a, b) => a.order.compareTo(b.order));

    final subjectTarget = ctrl.academicTargets
        .where((t) =>
            !t.archived &&
            (t.data['subjectScope'] == _selectedSubjectId ||
                t.data['subjectScope'] == 'all'))
        .firstOrNull;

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
                      Text('Studies',
                          style: TrululuTypography.display(context)),
                      Text(
                        'Your syllabus, progress and next steps.',
                        overflow: TextOverflow.ellipsis,
                        style: TrululuTypography.labelSm(context),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: 'Academic Journey',
                  visualDensity: VisualDensity.compact,
                  icon: Icon(Icons.explore_outlined,
                      size: 21, color: c.primary),
                  onPressed: () => setState(() => _showJourney = true),
                ),
                IconButton(
                  tooltip: 'Add topic',
                  visualDensity: VisualDensity.compact,
                  icon: Icon(Icons.add_circle_outline,
                      size: 21, color: c.primary),
                  onPressed: () => _showAddTopicDialog(context),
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
              padding: EdgeInsets.fromLTRB(
                TrululuSpacing.pageMargin,
                TrululuSpacing.md,
                TrululuSpacing.pageMargin,
                _selectedTopicIds.isNotEmpty ? 16 : 96,
              ),
              children: [
                // Search + filter button
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        onChanged: (v) => setState(() => _query = v),
                        decoration: InputDecoration(
                          hintText: 'Search topics...',
                          prefixIcon: Icon(Icons.search,
                              size: 18, color: c.onSurfaceVariant),
                          fillColor: c.surfaceContainerLow,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton.outlined(
                      tooltip: 'Filters',
                      isSelected: _showFilters || _filter != 'All',
                      icon: Icon(Icons.tune, color: c.onSurface),
                      onPressed: () =>
                          setState(() => _showFilters = !_showFilters),
                    ),
                  ],
                ),

                const SizedBox(height: TrululuSpacing.md),

                // 4-tab pill bar: Overview | Syllabus | Classes | Recovery
                Container(
                  padding: const EdgeInsets.all(3),
                  decoration: BoxDecoration(
                    color: c.surfaceContainerHigh,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: c.outline),
                  ),
                  child: Row(
                    children: [
                      for (final t in [
                        ('overview', 'Overview'),
                        ('syllabus', 'Syllabus'),
                        ('classes', 'Classes'),
                        ('recovery', 'Recovery'),
                      ])
                        Expanded(
                          child: InkWell(
                            borderRadius: BorderRadius.circular(999),
                            onTap: () => setState(() => _tab = t.$1),
                            child: Container(
                              height: 36,
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                color: _tab == t.$1
                                    ? c.plannerLavender
                                    : Colors.transparent,
                                borderRadius: BorderRadius.circular(999),
                                border: _tab == t.$1
                                    ? Border.all(color: c.outline)
                                    : null,
                              ),
                              child: Text(
                                t.$1 == 'recovery' && missedLessons.isNotEmpty
                                    ? '${t.$2} (${missedLessons.length})'
                                    : t.$2,
                                overflow: TextOverflow.ellipsis,
                                style: TrululuTypography.labelSm(
                                  context,
                                  color: _tab == t.$1
                                      ? c.primary
                                      : c.onSurfaceVariant,
                                ),
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),

                const SizedBox(height: TrululuSpacing.md),

                // Subject pills in canonical ctrl.subjects order
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      for (final subj in ctrl.subjects)
                        Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: InkWell(
                            borderRadius: BorderRadius.circular(999),
                            onTap: () => setState(() {
                              _selectedSubjectId = subj.id;
                              _selectedExamId = null;
                              _selectedTopicIds.clear();
                            }),
                            child: Container(
                              height: 38,
                              padding:
                                  const EdgeInsets.symmetric(horizontal: 12),
                              decoration: BoxDecoration(
                                color: _selectedSubjectId == subj.id
                                    ? c.subjectColor(subj.id)
                                        .withValues(alpha: 0.22)
                                    : c.surfaceContainerLow,
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(
                                  color: _selectedSubjectId == subj.id
                                      ? c.subjectColor(subj.id)
                                      : c.outline,
                                  width:
                                      _selectedSubjectId == subj.id ? 1.6 : 1,
                                ),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(
                                    _subjectIcon(subj.id),
                                    size: 16,
                                    color: c.onSurface,
                                  ),
                                  const SizedBox(width: 6),
                                  Text(
                                    _shortPill(subj.title ?? subj.id),
                                    style: TrululuTypography.labelSm(
                                      context,
                                      color: c.onSurface,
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

                const SizedBox(height: TrululuSpacing.md),

                // Class tracking disabled notice
                if (ctrl.preferences.tuitionEnabled[_selectedSubjectId] ==
                    false) ...[
                  PaperCard(
                    color: c.plannerNote,
                    padding: const EdgeInsets.symmetric(
                        horizontal: 12, vertical: 8),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            'Class tracking is off for ${c.subjectShortLabel(_selectedSubjectId)}.',
                            style: TrululuTypography.labelSm(context),
                          ),
                        ),
                        TextButton(
                          onPressed: () =>
                              ctrl.setTuitionEnabled(_selectedSubjectId, true),
                          child: const Text('Enable'),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: TrululuSpacing.md),
                ],

                if (_tab == 'overview') ...[
                  // ── TAB 1: OVERVIEW (Reference-inspired, 100% real data) ──
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              width: 44,
                              height: 44,
                              decoration: BoxDecoration(
                                color: c.subjectColor(_selectedSubjectId)
                                    .withValues(alpha: 0.2),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Icon(_subjectIcon(_selectedSubjectId),
                                  color: c.onSurface),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    c.subjectShortLabel(_selectedSubjectId),
                                    style:
                                        TrululuTypography.headlineMd(context),
                                  ),
                                  Text(
                                    leaves.isEmpty
                                        ? 'Empty syllabus'
                                        : '${leaves.length} topics · $confidentCount confident',
                                    style: TrululuTypography.labelSm(context),
                                  ),
                                ],
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 10, vertical: 4),
                              decoration: BoxDecoration(
                                color: leaves.isEmpty
                                    ? c.surfaceContainerHigh
                                    : missedLessons.isEmpty
                                        ? c.success.withValues(alpha: 0.22)
                                        : c.plannerNote,
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(color: c.outline),
                              ),
                              child: Text(
                                leaves.isEmpty
                                    ? 'Setup'
                                    : missedLessons.isEmpty
                                        ? 'On Track'
                                        : '${missedLessons.length} missed',
                                style: TrululuTypography.labelSm(
                                  context,
                                  color: c.onSurface,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(999),
                                child: LinearProgressIndicator(
                                  value: overallPct,
                                  minHeight: 10,
                                  backgroundColor: c.surfaceContainerHigh,
                                  valueColor: AlwaysStoppedAnimation(c.success),
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Text(
                              '${(overallPct * 100).round()}%',
                              style: TrululuTypography.monoLg(context, size: 18),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Divider(color: c.outlineVariant),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            _OverviewKpi(
                              icon: Icons.menu_book_outlined,
                              label: 'Covered',
                              value: '$coveredCount / ${leaves.length}',
                            ),
                            _OverviewKpi(
                              icon: Icons.refresh,
                              label: 'Revision R1',
                              value: '$revisedOnceCount / $enrolledCount',
                            ),
                            _OverviewKpi(
                              icon: Icons.school_outlined,
                              label: 'School',
                              value: leaves.isEmpty
                                  ? '—'
                                  : '${((schoolCoveredCount / leaves.length) * 100).round()}%',
                            ),
                            _OverviewKpi(
                              icon: Icons.groups_outlined,
                              label: 'Class',
                              value: leaves.isEmpty
                                  ? '—'
                                  : '${((tuitionCoveredCount / leaves.length) * 100).round()}%',
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: TrululuSpacing.lg),

                  // Starter outline prompt when subject is empty
                  if (leaves.isEmpty) ...[
                    PaperCard(
                      color: c.plannerNote,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Import the official A/L 2028 syllabus',
                              style: TrululuTypography.titleMd(context)),
                          const SizedBox(height: 4),
                          Text(
                            'Populate real units & lessons from the bundled NIE 2017-based curriculum files (no fabricated study progress).',
                            style: TrululuTypography.labelSm(context),
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              FilledButton.icon(
                                onPressed: () => _importStarterOutline(context),
                                icon: const Icon(Icons.download_outlined,
                                    size: 18),
                                label: const Text('Preview & import outline'),
                              ),
                              OutlinedButton.icon(
                                onPressed: () => _showAddTopicDialog(context),
                                icon: const Icon(Icons.add, size: 18),
                                label: const Text('Add manually'),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: TrululuSpacing.lg),
                  ],

                  // Continue Learning (Next Best Action)
                  if (nextTopic != null) ...[
                    Row(
                      children: [
                        Expanded(
                          child: Text('Continue Learning',
                              style: TrululuTypography.headlineMd(context)),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: c.plannerNote,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: c.outline),
                          ),
                          child: Text(
                            dueInSubject.isNotEmpty
                                ? 'Review due'
                                : 'Next Best Action',
                            style: TrululuTypography.labelSm(context,
                                color: c.onSurface),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    PaperCard(
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  nextTopic.title ?? 'Topic',
                                  style: TrululuTypography.titleMd(context),
                                ),
                                const SizedBox(height: 3),
                                Text(
                                  '${nextTopic.learning} · Est. ${AlCalculations.reviewEstimate(nextTopic, ctrl.preferences)}m',
                                  style: TrululuTypography.labelSm(context),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 8),
                          FilledButton.icon(
                            onPressed: () =>
                                AppShell.maybeOf(context)?.openFocus(
                              subjectId: nextTopic.subject,
                              topicId: nextTopic.id,
                              topicTitle: nextTopic.title,
                              purpose: dueInSubject.isNotEmpty
                                  ? 'Revising'
                                  : 'Learning',
                            ),
                            icon: const Icon(Icons.play_arrow, size: 18),
                            label: const Text('Study'),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: TrululuSpacing.lg),
                  ],

                  // Syllabus Progress unit list
                  if (topLevel.isNotEmpty) ...[
                    Row(
                      children: [
                        Expanded(
                          child: Text('Syllabus Progress',
                              style: TrululuTypography.headlineMd(context)),
                        ),
                        TextButton(
                          onPressed: () => setState(() {
                            _tab = 'syllabus';
                            _allExpanded = true;
                          }),
                          child: const Text('Expand all'),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    for (final unit in topLevel) ...[
                      Builder(builder: (_) {
                        final uLeaves = ctrl.topicIndex.under(unit.id);
                        final done = uLeaves
                            .where((l) =>
                                l.learning == 'Practicing' ||
                                l.learning == 'Confident')
                            .length;
                        final pct =
                            uLeaves.isEmpty ? 0.0 : done / uLeaves.length;
                        final statusText = done == uLeaves.length && uLeaves.isNotEmpty
                            ? 'Completed'
                            : done > 0
                                ? 'In progress'
                                : 'Not started';
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: PaperCard(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 12, vertical: 12),
                            child: InkWell(
                              onTap: () => setState(() {
                                _tab = 'syllabus';
                                _expandedIds.add(unit.id);
                              }),
                              child: Row(
                                children: [
                                  Icon(
                                    pct >= 1.0 && uLeaves.isNotEmpty
                                        ? Icons.check_circle
                                        : done > 0
                                            ? Icons.play_circle_fill
                                            : Icons.radio_button_unchecked,
                                    color: pct >= 1.0 && uLeaves.isNotEmpty
                                        ? c.success
                                        : done > 0
                                            ? c.warning
                                            : c.outline,
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          unit.title ?? 'Unit',
                                          overflow: TextOverflow.ellipsis,
                                          style: TrululuTypography.titleMd(
                                              context),
                                        ),
                                        Text(
                                          '$done / ${uLeaves.length} lessons · $statusText',
                                          style: TrululuTypography.labelSm(
                                              context),
                                        ),
                                      ],
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  SizedBox(
                                    width: 64,
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.end,
                                      children: [
                                        Text(
                                          '${(pct * 100).round()}%',
                                          style: TrululuTypography.monoSm(
                                              context),
                                        ),
                                        const SizedBox(height: 4),
                                        ClipRRect(
                                          borderRadius:
                                              BorderRadius.circular(999),
                                          child: LinearProgressIndicator(
                                            value: pct,
                                            minHeight: 6,
                                            backgroundColor:
                                                c.surfaceContainerHigh,
                                            valueColor: AlwaysStoppedAnimation(
                                                c.success),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  Icon(Icons.chevron_right,
                                      color: c.onSurfaceVariant),
                                ],
                              ),
                            ),
                          ),
                        );
                      }),
                    ],
                  ],

                  // Active Target Banner (real record or clean CTA)
                  const SizedBox(height: TrululuSpacing.sm),
                  PaperCard(
                    color: c.success.withValues(alpha: 0.14),
                    child: Row(
                      children: [
                        Icon(Icons.flag_outlined, color: c.onSurface),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                subjectTarget?.title ?? 'No active target',
                                style: TrululuTypography.titleMd(context),
                              ),
                              Text(
                                subjectTarget != null
                                    ? 'Deadline: ${subjectTarget.data['deadline']}'
                                    : 'Set a target in Notebook → Catch-up to track pace.',
                                style: TrululuTypography.labelSm(context),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ] else if (_tab == 'syllabus') ...[
                  // ── TAB 2: SYLLABUS (Recursive N-level tree + full CRUD) ──
                  PaperCard(
                    padding: const EdgeInsets.all(TrululuSpacing.md),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        if (activeExam != null)
                          DropdownButton<String>(
                            isExpanded: true,
                            value: activeExam.id,
                            underline: const SizedBox.shrink(),
                            items: subjectExams
                                .map((e) => DropdownMenuItem(
                                      value: e.id,
                                      child: Text(
                                        '${e.title} · ${e.scopeStatus} (${e.topicIds.length})',
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ))
                                .toList(),
                            onChanged: (v) =>
                                setState(() => _selectedExamId = v),
                          )
                        else
                          Text(
                            'No upcoming exam scope for ${c.subjectShortLabel(_selectedSubjectId)}',
                            style: TrululuTypography.labelSm(context),
                          ),
                        Wrap(
                          spacing: 6,
                          runSpacing: 4,
                          children: [
                            if (activeExam != null)
                              OutlinedButton(
                                onPressed: () => _showExamDialog(context,
                                    existing: activeExam),
                                child: const Text('Exam details'),
                              ),
                            OutlinedButton.icon(
                              onPressed: () => _showExamDialog(context),
                              icon: const Icon(Icons.add, size: 16),
                              label: const Text('New exam'),
                            ),
                            TextButton(
                              onPressed: () =>
                                  setState(() => _allExpanded = !_allExpanded),
                              child: Text(_allExpanded
                                  ? 'Collapse all'
                                  : 'Expand all'),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),

                  if (_showFilters || _filter != 'All') ...[
                    const SizedBox(height: TrululuSpacing.sm),
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: [
                          for (final f in [
                            'All',
                            'Exam',
                            'Gaps',
                            'Revision due',
                            'Missed',
                            'School backlog',
                            'Class backlog',
                            'Not started',
                            'Confident',
                            'Selected only',
                          ])
                            Padding(
                              padding: const EdgeInsets.only(right: 6),
                              child: ChoiceChip(
                                label: Text('$f (${countForFilter(f)})'),
                                selected: _filter == f,
                                onSelected: (_) => setState(() => _filter = f),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ],

                  const SizedBox(height: TrululuSpacing.md),

                  if (topLevel.isEmpty)
                    PaperCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Empty syllabus',
                              style: TrululuTypography.titleMd(context)),
                          const SizedBox(height: 6),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              FilledButton.icon(
                                onPressed: () => _importStarterOutline(context),
                                icon: const Icon(Icons.download_outlined,
                                    size: 18),
                                label: const Text('Import 2017 outline'),
                              ),
                              OutlinedButton.icon(
                                onPressed: () => _showAddTopicDialog(context),
                                icon: const Icon(Icons.add, size: 18),
                                label: const Text('Add topic'),
                              ),
                            ],
                          ),
                        ],
                      ),
                    )
                  else
                    for (final node in topLevel)
                      _buildRecursiveNode(
                        context,
                        ctrl,
                        node,
                        matchesLeaf,
                        activeExam,
                        examTopicSet,
                        0,
                      ),
                ] else if (_tab == 'classes') ...[
                  // ── TAB 3: CLASSES (Icon filter counts + crisp v2 cards) ──
                  Builder(builder: (_) {
                    final schoolCnt = subjectLessons
                        .where((l) => l.source == 'school')
                        .length;
                    final classCnt = subjectLessons
                        .where((l) => l.source == 'tuition')
                        .length;
                    final missedCnt = subjectLessons
                        .where((l) => l.attendance == 'missed')
                        .length;
                    return Wrap(
                      alignment: WrapAlignment.spaceBetween,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            for (final cf in [
                              ('All', 'All', subjectLessons.length),
                              ('school', 'School', schoolCnt),
                              ('tuition', 'Class', classCnt),
                              ('missed', 'Missed', missedCnt),
                            ])
                              ChoiceChip(
                                label: Text('${cf.$2} ${cf.$3}'),
                                selected: _classFilter == cf.$1,
                                onSelected: (_) =>
                                    setState(() => _classFilter = cf.$1),
                              ),
                          ],
                        ),
                        FilledButton.icon(
                          onPressed: () => _showLessonDialog(
                            context,
                            topicIds: leaves.take(1).map((t) => t.id).toList(),
                            titleLabel: c.subjectShortLabel(_selectedSubjectId),
                          ),
                          icon: const Icon(Icons.add, size: 16),
                          label: const Text('Record'),
                        ),
                      ],
                    );
                  }),
                  const SizedBox(height: TrululuSpacing.md),
                  Builder(builder: (_) {
                    final filtered = subjectLessons.where((l) {
                      if (_classFilter == 'missed') {
                        return l.attendance == 'missed';
                      }
                      if (_classFilter != 'All') {
                        return l.source == _classFilter;
                      }
                      return true;
                    }).toList();
                    if (filtered.isEmpty) {
                      return PaperCard(
                        child: Text(
                          'No lessons recorded for this filter.',
                          style: TrululuTypography.bodyMd(context,
                              color: c.onSurfaceVariant),
                        ),
                      );
                    }
                    return Column(
                      children: [
                        for (final l in filtered)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 10),
                            child: PaperCard(
                              padding: const EdgeInsets.all(TrululuSpacing.md),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          '${l.source == 'school' ? 'School' : 'Class'} · ${l.date ?? ''}',
                                          style: TrululuTypography.titleMd(
                                              context),
                                        ),
                                      ),
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                            horizontal: 8, vertical: 2),
                                        decoration: BoxDecoration(
                                          color: l.attendance == 'missed'
                                              ? c.error.withValues(alpha: 0.14)
                                              : c.surfaceContainerHigh,
                                          borderRadius:
                                              BorderRadius.circular(999),
                                        ),
                                        child: Text(
                                          l.attendance,
                                          style: TrululuTypography.labelSm(
                                            context,
                                            color: l.attendance == 'missed'
                                                ? c.error
                                                : c.onSurfaceVariant,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    '${l.topicIds.length} topic(s)${l.caughtUpTopicIds.isNotEmpty ? ' · ${l.caughtUpTopicIds.length} caught up' : ''}',
                                    style: TrululuTypography.monoSm(context),
                                  ),
                                  if ((l.notes ?? '').isNotEmpty)
                                    Padding(
                                      padding: const EdgeInsets.only(top: 4),
                                      child: Text(l.notes!,
                                          style: TrululuTypography.labelSm(
                                              context)),
                                    ),
                                  Row(
                                    mainAxisAlignment: MainAxisAlignment.end,
                                    children: [
                                      TextButton(
                                        onPressed: () => _showLessonDialog(
                                            context,
                                            existing: l),
                                        child: const Text('Edit'),
                                      ),
                                      TextButton(
                                        onPressed: () async {
                                          final ok = await showDialog<bool>(
                                            context: context,
                                            builder: (ctx) => AlertDialog(
                                              title:
                                                  const Text('Delete lesson?'),
                                              actions: [
                                                TextButton(
                                                  onPressed: () =>
                                                      Navigator.pop(ctx, false),
                                                  child: const Text('Cancel'),
                                                ),
                                                FilledButton(
                                                  onPressed: () =>
                                                      Navigator.pop(ctx, true),
                                                  child: const Text('Delete'),
                                                ),
                                              ],
                                            ),
                                          );
                                          if (ok == true) {
                                            await ctrl.deleteRecord(l.id);
                                          }
                                        },
                                        child: Text('Delete',
                                            style: TextStyle(color: c.error)),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          ),
                      ],
                    );
                  }),
                ] else ...[
                  // ── TAB 4: RECOVERY (Missed lessons catch-up queue) ──
                  if (missedLessons.isEmpty)
                    PaperCard(
                      child: Text(
                        'All missed school and class topics in ${c.subjectShortLabel(_selectedSubjectId)} are caught up!',
                        style: TrululuTypography.bodyMd(context,
                            color: c.onSurfaceVariant),
                      ),
                    )
                  else
                    for (final lesson in missedLessons)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: PaperCard(
                          padding: const EdgeInsets.all(TrululuSpacing.md),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      'Missed ${lesson.source == 'school' ? 'School' : 'Class'} · ${lesson.date ?? ''}',
                                      style:
                                          TrululuTypography.titleMd(context),
                                    ),
                                  ),
                                  TextButton(
                                    onPressed: () => ctrl.dismissLessonRecovery(
                                        lesson, 'Dismissed from Recovery'),
                                    child: const Text('Dismiss'),
                                  ),
                                ],
                              ),
                              for (final tid in lesson.topicIds)
                                Builder(builder: (_) {
                                  final topic = ctrl.topicIndex.byId[tid];
                                  if (topic == null) {
                                    return const SizedBox.shrink();
                                  }
                                  final caught =
                                      lesson.caughtUpTopicIds.contains(tid);
                                  return ListTile(
                                    contentPadding: EdgeInsets.zero,
                                    leading: Checkbox(
                                      value: caught,
                                      onChanged: (v) => ctrl.markTopicCaughtUp(
                                          lesson, tid, v == true),
                                    ),
                                    title: Text(topic.title ?? 'Topic'),
                                    trailing: Wrap(
                                      spacing: 4,
                                      children: [
                                        IconButton(
                                          tooltip: 'Send to Planner',
                                          icon: const Icon(
                                              Icons.calendar_today_outlined,
                                              size: 18),
                                          onPressed: () => ctrl.addTask(
                                            title: 'Catch up: ${topic.title}',
                                            subjectId: topic.subject,
                                            topicId: topic.id,
                                            date: ctrl.today,
                                            purpose: 'Learning',
                                          ),
                                        ),
                                        IconButton(
                                          tooltip: 'Start focus',
                                          icon: const Icon(Icons.play_arrow,
                                              size: 20),
                                          onPressed: () =>
                                              AppShell.maybeOf(context)
                                                  ?.openFocus(
                                            subjectId: topic.subject,
                                            topicId: topic.id,
                                            topicTitle: topic.title,
                                          ),
                                        ),
                                      ],
                                    ),
                                  );
                                }),
                            ],
                          ),
                        ),
                      ),
                ],
              ],
            ),
          ),

          // Bulk action bar docked cleanly above 5-tab bottom bar (zero overlap)
          if (_selectedTopicIds.isNotEmpty)
            Container(
              margin: const EdgeInsets.fromLTRB(12, 0, 12, 74),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              decoration: BoxDecoration(
                color: c.onSurface,
                borderRadius: BorderRadius.circular(14),
                boxShadow: [
                  BoxShadow(
                    color: c.shadowColor,
                    blurRadius: 10,
                    offset: const Offset(0, 3),
                  ),
                ],
              ),
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    Text(
                      '${_selectedTopicIds.length} sel',
                      style:
                          TrululuTypography.labelSm(context, color: c.surface),
                    ),
                    const SizedBox(width: 8),
                    TextButton(
                      style: TextButton.styleFrom(
                        backgroundColor: c.surface,
                        foregroundColor: c.onSurface,
                      ),
                      onPressed: () => _showLessonDialog(
                        context,
                        topicIds: _selectedTopicIds.toList(),
                        titleLabel: '${_selectedTopicIds.length} topics',
                      ),
                      child: const Text('Lesson'),
                    ),
                    const SizedBox(width: 6),
                    TextButton(
                      style: TextButton.styleFrom(
                        backgroundColor: c.primaryContainer,
                        foregroundColor: c.onPrimaryContainer,
                      ),
                      onPressed: () => _showBulkLearningSheet(context),
                      child: const Text('Learning'),
                    ),
                    if (activeExam != null) ...[
                      const SizedBox(width: 6),
                      TextButton(
                        style: TextButton.styleFrom(foregroundColor: c.surface),
                        onPressed: () async {
                          final merged = {
                            ...activeExam.topicIds,
                            ..._selectedTopicIds,
                          }.toList();
                          await ctrl.saveExam(
                            id: activeExam.id,
                            subjectId: activeExam.subject!,
                            title: activeExam.title ?? 'Exam',
                            date: activeExam.date,
                            time: activeExam.time,
                            durationMinutes: activeExam.durationMinutes,
                            dateStatus: activeExam.dateStatus,
                            scopeStatus: activeExam.scopeStatus == 'unknown'
                                ? 'tentative'
                                : activeExam.scopeStatus,
                            series: activeExam.data['series']?.toString(),
                            notes: activeExam.notes,
                            topicIds: merged,
                          );
                          setState(() => _selectedTopicIds.clear());
                        },
                        child: const Text('+ Exam'),
                      ),
                      TextButton(
                        style: TextButton.styleFrom(foregroundColor: c.surface),
                        onPressed: () async {
                          final remaining = activeExam.topicIds
                              .where((id) => !_selectedTopicIds.contains(id))
                              .toList();
                          await ctrl.saveExam(
                            id: activeExam.id,
                            subjectId: activeExam.subject!,
                            title: activeExam.title ?? 'Exam',
                            date: activeExam.date,
                            time: activeExam.time,
                            durationMinutes: activeExam.durationMinutes,
                            dateStatus: activeExam.dateStatus,
                            scopeStatus: remaining.isEmpty
                                ? 'unknown'
                                : activeExam.scopeStatus,
                            series: activeExam.data['series']?.toString(),
                            notes: activeExam.notes,
                            topicIds: remaining,
                          );
                          setState(() => _selectedTopicIds.clear());
                        },
                        child: const Text('- Exam'),
                      ),
                    ],
                    IconButton(
                      icon: Icon(Icons.close, size: 18, color: c.surface),
                      onPressed: () =>
                          setState(() => _selectedTopicIds.clear()),
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }

  /// Recursive N-level chapter & topic builder (fixes P0-1 & P0-3!).
  Widget _buildRecursiveNode(
    BuildContext context,
    WorkspaceController ctrl,
    StudyRecord node,
    bool Function(StudyRecord) matchesLeaf,
    StudyRecord? activeExam,
    Set<String> examTopicSet,
    int depth,
  ) {
    final c = context.trululu;
    final children = (ctrl.topicIndex.children[node.id] ?? const [])
        .where((t) => !t.archived)
        .toList();

    if (children.isEmpty) {
      if (!matchesLeaf(node)) return const SizedBox.shrink();
      return Padding(
        padding: EdgeInsets.only(left: depth * 12.0, bottom: 6),
        child: _CompactTopicRow(
          topic: node,
          ctrl: ctrl,
          activeExam: activeExam,
          inExam: examTopicSet.contains(node.id),
          selected: _selectedTopicIds.contains(node.id),
          onToggleSelect: () => setState(() {
            if (!_selectedTopicIds.remove(node.id)) {
              _selectedTopicIds.add(node.id);
            }
          }),
          onQuickCoverage: (source, attendance) => ctrl.quickMarkCoverage(
            subjectId: node.subject ?? _selectedSubjectId,
            source: source,
            topicIds: [node.id],
            attendance: attendance,
          ),
          onLogLesson: (source) => _showLessonDialog(
            context,
            topicIds: [node.id],
            titleLabel: node.title ?? 'Topic',
            initialSource: source,
          ),
        ),
      );
    }

    final descendantLeaves = ctrl.topicIndex.under(node.id);
    final matchingLeaves = descendantLeaves.where(matchesLeaf).toList();
    if (matchingLeaves.isEmpty && (_query.isNotEmpty || _filter != 'All')) {
      return const SizedBox.shrink();
    }

    final ready = descendantLeaves
        .where(
            (l) => l.learning == 'Practicing' || l.learning == 'Confident')
        .length;
    final allSelected = descendantLeaves.isNotEmpty &&
        descendantLeaves.every((l) => _selectedTopicIds.contains(l.id));
    final someSelected =
        descendantLeaves.any((l) => _selectedTopicIds.contains(l.id));
    final expanded = _allExpanded ||
        _expandedIds.contains(node.id) ||
        _query.isNotEmpty ||
        _filter != 'All';

    return Padding(
      padding: EdgeInsets.only(left: depth * 10.0, bottom: 8),
      child: PaperCard(
        padding: EdgeInsets.zero,
        clip: true,
        child: Column(
          children: [
            InkWell(
              onTap: () => setState(() {
                if (!_expandedIds.remove(node.id)) _expandedIds.add(node.id);
              }),
              child: Container(
                color: depth == 0 ? c.surfaceContainer : c.surfaceContainerLow,
                padding:
                    const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
                child: Row(
                  children: [
                    Checkbox(
                      tristate: true,
                      value: allSelected
                          ? true
                          : someSelected
                              ? null
                              : false,
                      onChanged: (_) => setState(() {
                        if (allSelected) {
                          for (final l in descendantLeaves) {
                            _selectedTopicIds.remove(l.id);
                          }
                        } else {
                          for (final l in matchingLeaves) {
                            _selectedTopicIds.add(l.id);
                          }
                        }
                      }),
                    ),
                    Icon(
                      expanded ? Icons.expand_more : Icons.chevron_right,
                      size: 18,
                      color: c.onSurface,
                    ),
                    const SizedBox(width: 4),
                    Expanded(
                      child: Text(
                        node.title ?? 'Chapter',
                        style: TrululuTypography.titleMd(context),
                      ),
                    ),
                    Text(
                      '$ready / ${descendantLeaves.length}',
                      style: TrululuTypography.monoSm(context),
                    ),
                    const SizedBox(width: 6),
                  ],
                ),
              ),
            ),
            if (expanded) ...[
              Divider(color: c.outlineVariant),
              Padding(
                padding: const EdgeInsets.all(6),
                child: Column(
                  children: [
                    for (final child in children)
                      _buildRecursiveNode(
                        context,
                        ctrl,
                        child,
                        matchesLeaf,
                        activeExam,
                        examTopicSet,
                        depth + 1,
                      ),
                  ],
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _OverviewKpi extends StatelessWidget {
  const _OverviewKpi({
    required this.icon,
    required this.label,
    required this.value,
  });

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return Expanded(
      child: Column(
        children: [
          Icon(icon, size: 17, color: c.onSurfaceVariant),
          const SizedBox(height: 2),
          Text(label,
              overflow: TextOverflow.ellipsis,
              style: TrululuTypography.labelSm(context)),
          Text(value,
              overflow: TextOverflow.ellipsis,
              style: TrululuTypography.monoSm(context, color: c.onSurface)),
        ],
      ),
    );
  }
}

class _CompactTopicRow extends StatelessWidget {
  const _CompactTopicRow({
    required this.topic,
    required this.ctrl,
    required this.activeExam,
    required this.inExam,
    required this.selected,
    required this.onToggleSelect,
    required this.onQuickCoverage,
    required this.onLogLesson,
  });

  final StudyRecord topic;
  final WorkspaceController ctrl;
  final StudyRecord? activeExam;
  final bool inExam;
  final bool selected;
  final VoidCallback onToggleSelect;
  final void Function(String source, String attendance) onQuickCoverage;
  final void Function(String source) onLogLesson;

  String _covLabel(SourceCoverage cov, String topicId) {
    if (cov.status == 'not-applicable') return 'N/A';
    if (cov.missed.isNotEmpty) return 'Missed';
    final caughtUp = cov.observations.any(
        (l) => l.attendance == 'missed' && l.caughtUpTopicIds.contains(topicId));
    if (caughtUp) return 'Caught up';
    if (cov.observations.isNotEmpty) return 'Covered';
    if (cov.status == 'not-recorded') return 'Not rec.';
    return 'Unknown';
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final cov = ctrl.lessonIndex.coverageFor(topic, ctrl.preferences);
    final schoolLbl = _covLabel(cov.school, topic.id);
    final classLbl = _covLabel(cov.tuition, topic.id);
    final due = topic.schedule?.due;
    final delta = due != null ? ColomboTime.dayDistance(due, ctrl.today) : null;
    final revText = delta == null
        ? ''
        : delta > 0
            ? 'Overdue ${delta}d'
            : delta == 0
                ? 'Due'
                : 'In ${-delta}d';

    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: () => Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => TopicDetailScreen(topicId: topic.id),
        ),
      ),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
        decoration: BoxDecoration(
          color: selected
              ? c.primaryContainer.withValues(alpha: 0.45)
              : c.surfaceContainerLow,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: selected ? c.primary : c.outlineVariant),
        ),
        child: Row(
          children: [
            Checkbox(
              visualDensity: VisualDensity.compact,
              value: selected,
              onChanged: (_) => onToggleSelect(),
            ),
            // v3 icon-first Learning progress ring (tappable to change 4 states)
            PopupMenuButton<String>(
              tooltip: 'My learning: ${topic.learning}',
              initialValue: topic.learning,
              onSelected: (s) => ctrl.setTopicLearning(topic, s),
              itemBuilder: (_) => StudySchema.learningStates
                  .map((s) => PopupMenuItem(value: s, child: Text(s)))
                  .toList(),
              child: _LearningRing(state: topic.learning),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    topic.title ?? 'Topic',
                    style: TrululuTypography.titleMd(context),
                  ),
                  const SizedBox(height: 3),
                  Wrap(
                    spacing: 6,
                    runSpacing: 4,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      _CovIconBadge(
                        icon: Icons.school_outlined,
                        label: schoolLbl,
                        onSelected: (cmd) {
                          if (cmd == 'cover') {
                            onQuickCoverage('school', 'attended');
                          } else if (cmd == 'missed') {
                            onQuickCoverage('school', 'missed');
                          } else if (cmd == 'record') {
                            onLogLesson('school');
                          }
                        },
                      ),
                      _CovIconBadge(
                        icon: Icons.groups_outlined,
                        label: classLbl,
                        onSelected: (cmd) {
                          if (cmd == 'cover') {
                            onQuickCoverage('tuition', 'attended');
                          } else if (cmd == 'missed') {
                            onQuickCoverage('tuition', 'missed');
                          } else if (cmd == 'record') {
                            onLogLesson('tuition');
                          }
                        },
                      ),
                      if (revText.isNotEmpty)
                        Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 6, vertical: 1),
                          decoration: BoxDecoration(
                            color: delta != null && delta > 0
                                ? c.error.withValues(alpha: 0.14)
                                : c.surfaceContainerHigh,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            revText,
                            style: TrululuTypography.monoSm(
                              context,
                              color: delta != null && delta > 0
                                  ? c.error
                                  : c.onSurfaceVariant,
                            ),
                          ),
                        ),
                    ],
                  ),
                ],
              ),
            ),
            if (activeExam != null)
              IconButton(
                visualDensity: VisualDensity.compact,
                tooltip: inExam ? 'Remove from exam' : 'Include in exam',
                icon: Icon(
                  inExam ? Icons.flag_rounded : Icons.outlined_flag,
                  size: 18,
                  color: inExam ? c.primary : c.outline,
                ),
                onPressed: () => ctrl.toggleExamTopic(activeExam!, topic.id),
              ),
            Icon(Icons.chevron_right, size: 18, color: c.onSurfaceVariant),
          ],
        ),
      ),
    );
  }
}

/// Tactile v3 quarter-ring learning indicator:
/// Not started = empty | Learning = 1/4 | Practicing = 3/4 | Confident = full ✓
class _LearningRing extends StatelessWidget {
  const _LearningRing({required this.state});
  final String state;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final (double fraction, String short, Color color, bool filled) =
        switch (state) {
      'Confident' => (1.0, '', c.success, true),
      'Practicing' => (0.75, '3/4', c.warning, false),
      'Learning' => (0.25, '1/4', c.primary, false),
      _ => (0.0, '0/4', c.outline, false),
    };
    return SizedBox(
      width: 34,
      height: 34,
      child: Stack(
        alignment: Alignment.center,
        children: [
          CustomPaint(
            size: const Size(34, 34),
            painter: _RingPainter(
              fraction: fraction,
              trackColor: c.outlineVariant,
              color: color,
              filled: filled,
            ),
          ),
          if (filled)
            Icon(Icons.check, size: 17, color: c.onSuccess)
          else
            Text(
              short,
              style: TrululuTypography.monoSm(
                context,
                color: c.onSurfaceVariant,
              ).copyWith(fontSize: 9),
            ),
        ],
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  const _RingPainter({
    required this.fraction,
    required this.trackColor,
    required this.color,
    required this.filled,
  });

  final double fraction;
  final Color trackColor;
  final Color color;
  final bool filled;

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = size.width / 2 - 2.5;
    if (filled) {
      canvas.drawCircle(center, radius, Paint()..color = color);
      return;
    }
    canvas.drawCircle(
      center,
      radius,
      Paint()
        ..color = trackColor
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3,
    );
    if (fraction > 0) {
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: radius),
        -math.pi / 2,
        2 * math.pi * fraction,
        false,
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeCap = StrokeCap.round
          ..strokeWidth = 3,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _RingPainter old) =>
      old.fraction != fraction || old.color != color || old.filled != filled;
}

class _CovIconBadge extends StatelessWidget {
  const _CovIconBadge({
    required this.icon,
    required this.label,
    required this.onSelected,
  });

  final IconData icon;
  final String label;
  final void Function(String cmd) onSelected;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final (IconData statusIcon, Color color) = switch (label) {
      'Covered' => (Icons.check, c.success),
      'Caught up' => (Icons.done_all, c.primary),
      'Missed' => (Icons.priority_high, c.error),
      'N/A' => (Icons.remove, c.outline),
      _ => (Icons.help_outline, c.onSurfaceVariant),
    };
    return PopupMenuButton<String>(
      tooltip: '$label — tap to mark',
      onSelected: onSelected,
      itemBuilder: (_) => const [
        PopupMenuItem(value: 'cover', child: Text('Mark covered')),
        PopupMenuItem(value: 'missed', child: Text('Mark missed')),
        PopupMenuItem(value: 'record', child: Text('Record lesson details')),
      ],
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
        decoration: BoxDecoration(
          color: label == 'Missed'
              ? c.error.withValues(alpha: 0.12)
              : c.surfaceContainerHigh,
          borderRadius: BorderRadius.circular(6),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 13, color: c.onSurfaceVariant),
            const SizedBox(width: 2),
            Icon(statusIcon, size: 13, color: color),
          ],
        ),
      ),
    );
  }
}

class _ExamDialogResult {
  const _ExamDialogResult({
    this.save = false,
    this.archive = false,
    this.title = '',
    this.date = '',
    this.dateStatus = 'tentative',
    this.scopeStatus = 'tentative',
    this.series = '',
    this.notes = '',
  });

  final bool save;
  final bool archive;
  final String title;
  final String date;
  final String dateStatus;
  final String scopeStatus;
  final String series;
  final String notes;
}

/// Stateful dialog widget so TextEditingControllers are always disposed in
/// `State.dispose()` AFTER the exit animation completes (prevents
/// `_dependents.isEmpty` assertion crashes on Cancel/Save).
class _AddTopicDialog extends StatefulWidget {
  const _AddTopicDialog({
    required this.subjectLabel,
    required this.parents,
  });

  final String subjectLabel;
  final List<StudyRecord> parents;

  @override
  State<_AddTopicDialog> createState() => _AddTopicDialogState();
}

class _AddTopicDialogState extends State<_AddTopicDialog> {
  late final TextEditingController _titleCtrl;
  late final TextEditingController _refCtrl;
  String? _parentId;
  String _difficulty = 'Medium';

  @override
  void initState() {
    super.initState();
    _titleCtrl = TextEditingController();
    _refCtrl = TextEditingController();
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _refCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text('Add ${widget.subjectLabel} topic'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: _titleCtrl,
              autofocus: true,
              decoration: const InputDecoration(
                labelText: 'Topic or chapter title',
                hintText: 'e.g. 2.4 Circular Motion',
              ),
            ),
            const SizedBox(height: 12),
            if (widget.parents.isNotEmpty) ...[
              DropdownButtonFormField<String?>(
                initialValue: _parentId,
                isExpanded: true,
                decoration:
                    const InputDecoration(labelText: 'Parent chapter'),
                items: [
                  const DropdownMenuItem(
                      value: null, child: Text('Top-level chapter')),
                  for (final ch in widget.parents)
                    DropdownMenuItem(
                      value: ch.id,
                      child: Text(ch.title ?? 'Chapter',
                          overflow: TextOverflow.ellipsis),
                    ),
                ],
                onChanged: (v) => setState(() => _parentId = v),
              ),
              const SizedBox(height: 12),
            ],
            DropdownButtonFormField<String>(
              initialValue: _difficulty,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Difficulty'),
              items: const [
                DropdownMenuItem(value: 'Easy', child: Text('Easy')),
                DropdownMenuItem(value: 'Medium', child: Text('Medium')),
                DropdownMenuItem(value: 'Hard', child: Text('Hard')),
              ],
              onChanged: (v) =>
                  setState(() => _difficulty = v ?? 'Medium'),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _refCtrl,
              decoration: const InputDecoration(
                labelText: 'Practice reference (optional)',
              ),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(context, (
            title: _titleCtrl.text.trim(),
            parentId: _parentId,
            difficulty: _difficulty,
            ref: _refCtrl.text.trim(),
          )),
          child: const Text('Add'),
        ),
      ],
    );
  }
}

class _ExamDialog extends StatefulWidget {
  const _ExamDialog({this.existing});

  final StudyRecord? existing;

  @override
  State<_ExamDialog> createState() => _ExamDialogState();
}

class _ExamDialogState extends State<_ExamDialog> {
  static final _datePattern = RegExp(r'^[0-9]{4}-[0-9]{2}-[0-9]{2}$');

  late final TextEditingController _titleCtrl;
  late final TextEditingController _dateCtrl;
  late final TextEditingController _seriesCtrl;
  late final TextEditingController _notesCtrl;
  late String _scopeStatus;
  late String _dateStatus;
  String? _errorMsg;

  @override
  void initState() {
    super.initState();
    final e = widget.existing;
    _titleCtrl = TextEditingController(text: e?.title ?? '');
    _dateCtrl = TextEditingController(text: e?.date ?? '');
    _seriesCtrl =
        TextEditingController(text: e?.data['series']?.toString() ?? '');
    _notesCtrl = TextEditingController(text: e?.notes ?? '');
    _scopeStatus = e?.scopeStatus ?? 'tentative';
    _dateStatus = e?.dateStatus ?? 'tentative';
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _dateCtrl.dispose();
    _seriesCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  Future<void> _confirmArchive() async {
    final existing = widget.existing;
    if (existing == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Archive exam?'),
        content: Text(
          'Hide "${existing.title ?? 'Exam'}" from the active exam list? You can keep all study records intact.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Keep exam'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: ctx.trululu.error,
            ),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Archive'),
          ),
        ],
      ),
    );
    if (confirmed == true && mounted) {
      Navigator.pop(context, const _ExamDialogResult(archive: true));
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final existing = widget.existing;
    return AlertDialog(
      title: Text(existing == null ? 'New exam' : 'Exam details'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (_errorMsg != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Text(_errorMsg!, style: TextStyle(color: c.error)),
              ),
            TextField(
              controller: _titleCtrl,
              autofocus: existing == null,
              decoration: const InputDecoration(
                labelText: 'Exam title',
                hintText: 'e.g. Term 2 Physics Paper',
              ),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _dateCtrl,
              decoration: const InputDecoration(
                labelText: 'Date (YYYY-MM-DD, optional)',
              ),
            ),
            const SizedBox(height: 10),
            DropdownButtonFormField<String>(
              initialValue: _dateStatus,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Date certainty'),
              items: const [
                DropdownMenuItem(value: 'tentative', child: Text('Tentative')),
                DropdownMenuItem(value: 'confirmed', child: Text('Confirmed')),
              ],
              onChanged: (v) =>
                  setState(() => _dateStatus = v ?? 'tentative'),
            ),
            const SizedBox(height: 10),
            DropdownButtonFormField<String>(
              initialValue: _scopeStatus,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Scope certainty'),
              items: const [
                DropdownMenuItem(
                  value: 'unknown',
                  child: Text('Unknown (clears topics)',
                      overflow: TextOverflow.ellipsis),
                ),
                DropdownMenuItem(value: 'tentative', child: Text('Tentative')),
                DropdownMenuItem(value: 'confirmed', child: Text('Confirmed')),
              ],
              onChanged: (v) =>
                  setState(() => _scopeStatus = v ?? 'tentative'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _seriesCtrl,
              decoration: const InputDecoration(labelText: 'Series (optional)'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _notesCtrl,
              maxLines: 2,
              decoration: const InputDecoration(labelText: 'Notes (optional)'),
            ),
            if (existing != null &&
                _scopeStatus == 'unknown' &&
                existing.topicIds.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(
                  'Warning: Unknown scope clears ${existing.topicIds.length} linked topic(s).',
                  style: TrululuTypography.labelSm(context, color: c.error),
                ),
              ),
            if (existing != null) ...[
              const SizedBox(height: 14),
              Divider(color: c.outlineVariant),
              const SizedBox(height: 4),
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton.icon(
                  style: TextButton.styleFrom(foregroundColor: c.error),
                  onPressed: _confirmArchive,
                  icon: const Icon(Icons.archive_outlined, size: 17),
                  label: const Text('Archive exam'),
                ),
              ),
            ],
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: () {
            final title = _titleCtrl.text.trim();
            if (title.isEmpty) {
              setState(() => _errorMsg = 'Enter an exam title.');
              return;
            }
            final date = _dateCtrl.text.trim();
            if (date.isNotEmpty && !_datePattern.hasMatch(date)) {
              setState(() => _errorMsg = 'Use YYYY-MM-DD date format.');
              return;
            }
            Navigator.pop(
              context,
              _ExamDialogResult(
                save: true,
                title: title,
                date: date,
                dateStatus: _dateStatus,
                scopeStatus: _scopeStatus,
                series: _seriesCtrl.text.trim(),
                notes: _notesCtrl.text.trim(),
              ),
            );
          },
          child: const Text('Save exam'),
        ),
      ],
    );
  }
}

class _LessonDialog extends StatefulWidget {
  const _LessonDialog({
    this.existing,
    required this.titleLabel,
    required this.initialSource,
    required this.initialAttendance,
    required this.initialDate,
    required this.topicCount,
  });

  final StudyRecord? existing;
  final String titleLabel;
  final String initialSource;
  final String initialAttendance;
  final String initialDate;
  final int topicCount;

  @override
  State<_LessonDialog> createState() => _LessonDialogState();
}

class _LessonDialogState extends State<_LessonDialog> {
  static final _datePattern = RegExp(r'^[0-9]{4}-[0-9]{2}-[0-9]{2}$');

  late final TextEditingController _dateCtrl;
  late final TextEditingController _notesCtrl;
  late String _source;
  late String _attendance;
  String? _errorMsg;

  @override
  void initState() {
    super.initState();
    _source = widget.initialSource;
    _attendance = widget.initialAttendance;
    _dateCtrl = TextEditingController(text: widget.initialDate);
    _notesCtrl = TextEditingController(text: widget.existing?.notes ?? '');
  }

  @override
  void dispose() {
    _dateCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return AlertDialog(
      title: Text(widget.existing == null
          ? 'Record lesson · ${widget.titleLabel}'
          : 'Edit lesson'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (_errorMsg != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Text(_errorMsg!, style: TextStyle(color: c.error)),
              ),
            DropdownButtonFormField<String>(
              initialValue: _source,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Source'),
              items: const [
                DropdownMenuItem(value: 'school', child: Text('School')),
                DropdownMenuItem(value: 'tuition', child: Text('Class')),
              ],
              onChanged: (v) => setState(() => _source = v ?? 'school'),
            ),
            const SizedBox(height: 10),
            DropdownButtonFormField<String>(
              initialValue: _attendance,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Attendance'),
              items: const [
                DropdownMenuItem(value: 'attended', child: Text('Attended')),
                DropdownMenuItem(value: 'missed', child: Text('Missed')),
                DropdownMenuItem(value: 'unknown', child: Text('Unknown')),
              ],
              onChanged: (v) => setState(() => _attendance = v ?? 'attended'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _dateCtrl,
              decoration: const InputDecoration(labelText: 'Date (YYYY-MM-DD)'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _notesCtrl,
              maxLines: 2,
              decoration: const InputDecoration(labelText: 'Notes (optional)'),
            ),
            const SizedBox(height: 6),
            Text(
              '${widget.topicCount} topic(s) included (max 300).',
              style: TrululuTypography.labelSm(context),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: () {
            final d = _dateCtrl.text.trim();
            if (!_datePattern.hasMatch(d)) {
              setState(() => _errorMsg = 'Use YYYY-MM-DD date format.');
              return;
            }
            if (widget.topicCount == 0 && _attendance == 'attended') {
              setState(() => _errorMsg = 'Select at least one topic.');
              return;
            }
            Navigator.pop(context, (
              source: _source,
              attendance: _attendance,
              date: d,
              notes: _notesCtrl.text.trim(),
            ));
          },
          child: const Text('Save lesson'),
        ),
      ],
    );
  }
}
