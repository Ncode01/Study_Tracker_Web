import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../data/class_notification_service.dart';
import '../data/workspace_controller.dart';
import '../models/al_logic.dart';
import '../models/record_models.dart';
import '../theme/paper_widgets.dart';
import '../theme/trululu_theme.dart';
import 'app_shell.dart';
import 'class_checkin_sheet.dart';
import 'settings_screen.dart';
import 'topic_detail_screen.dart';

/// Studies screen — lean 2-tab mobile workspace (`Syllabus`, `Classes`).
///
/// Design rules:
/// - **No `Overview` or `Recovery` nagging tabs**: progress & Continue sit cleanly
///   at the top of `Syllabus`.
/// - **School coverage stays visible**, but school absences **never** trigger
///   catch-up or recovery reminders.
/// - **Future tuition classes** use Sri Lanka (`Asia/Colombo`) post-class
///   check-in notifications to log attendance and immediately schedule recording
///   watch time when missed.
class StudiesScreen extends StatefulWidget {
  const StudiesScreen({super.key});

  @override
  State<StudiesScreen> createState() => _StudiesScreenState();
}

class _StudiesScreenState extends State<StudiesScreen> {
  String _tab = 'syllabus'; // syllabus | classes
  String _selectedSubjectId = 'al-2028-subject-2';
  String _query = '';
  String _filter = 'All'; // All | Exam | To revise
  String _classFilter = 'All'; // All | school | tuition
  bool _allExpanded = false;
  bool _editingExamScope = false;
  String? _selectedExamId;
  final Set<String> _selectedTopicIds = {};
  final Set<String> _expandedIds = {};
  final Map<String, GlobalKey> _topicKeys = {};

  static const _learningDescriptions = {
    'Not started': "I haven't studied this yet.",
    'Learning': "I'm still understanding the theory.",
    'Practicing': 'I understand it but need more practice.',
    'Confident': 'I can handle questions independently.',
  };

  static const _weekdayNames = [
    '',
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
    'Sat',
    'Sun',
  ];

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

  String _nextLearningState(String current) {
    return switch (current) {
      'Not started' => 'Learning',
      'Learning' => 'Practicing',
      'Practicing' => 'Confident',
      _ => 'Not started',
    };
  }

  String _formatMinute(int minute) {
    final h24 = (minute ~/ 60) % 24;
    final m = minute % 60;
    final suffix = h24 >= 12 ? 'PM' : 'AM';
    final h12 = h24 == 0 ? 12 : (h24 > 12 ? h24 - 12 : h24);
    return '$h12:${m.toString().padLeft(2, '0')} $suffix';
  }

  List<StudyRecord> _sortedExamsFor(WorkspaceController ctrl) {
    final today = ctrl.today;
    final list = ctrl.exams
        .where((e) => e.subject == _selectedSubjectId && !e.archived)
        .toList();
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
          'Adds the official NIE A/L 2028 units and lessons from the bundled syllabus files. Existing topics are skipped. No study history is fabricated.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Import outline'),
          ),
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

  Future<void> _showExamDialog(
    BuildContext context, {
    StudyRecord? existing,
  }) async {
    final ctrl = WorkspaceScope.of(context);
    final result = await showDialog<_ExamDialogResult>(
      context: context,
      builder: (_) => _ExamDialog(existing: existing),
    );
    if (result == null || !context.mounted) return;
    if (result.archive && existing != null) {
      await ctrl.archiveExam(existing, true);
      if (mounted && _selectedExamId == existing.id) {
        setState(() {
          _selectedExamId = null;
          _editingExamScope = false;
        });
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

  Future<void> _showExamSheet(
    BuildContext context,
    List<StudyRecord> subjectExams,
    StudyRecord? activeExam,
  ) async {
    final c = context.trululu;
    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      useSafeArea: true,
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Exam scope', style: TrululuTypography.headlineMd(ctx)),
            const SizedBox(height: 8),
            if (subjectExams.isEmpty)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Text(
                  'No upcoming exams for ${c.subjectShortLabel(_selectedSubjectId)}.',
                  style: TrululuTypography.labelSm(ctx),
                ),
              )
            else
              for (final exam in subjectExams)
                ListTile(
                  dense: true,
                  leading: Icon(
                    exam.id == activeExam?.id
                        ? Icons.radio_button_checked
                        : Icons.radio_button_off,
                    color: exam.id == activeExam?.id ? c.primary : c.outline,
                  ),
                  title: Text(exam.title ?? 'Exam'),
                  subtitle: Text(
                    '${exam.topicIds.length} topics · ${exam.date ?? 'no date'}',
                  ),
                  trailing: IconButton(
                    tooltip: 'Exam details',
                    icon: const Icon(Icons.edit_outlined, size: 19),
                    onPressed: () {
                      Navigator.pop(ctx);
                      _showExamDialog(context, existing: exam);
                    },
                  ),
                  onTap: () {
                    setState(() => _selectedExamId = exam.id);
                    Navigator.pop(ctx);
                  },
                ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                FilledButton.icon(
                  onPressed: () {
                    Navigator.pop(ctx);
                    _showExamDialog(context);
                  },
                  icon: const Icon(Icons.add, size: 17),
                  label: const Text('New exam'),
                ),
                if (activeExam != null)
                  OutlinedButton.icon(
                    onPressed: () {
                      Navigator.pop(ctx);
                      setState(
                        () => _editingExamScope = !_editingExamScope,
                      );
                    },
                    icon: Icon(
                      _editingExamScope ? Icons.check : Icons.flag_outlined,
                      size: 17,
                    ),
                    label: Text(
                      _editingExamScope ? 'Done editing scope' : 'Edit scope',
                    ),
                  ),
                TextButton(
                  onPressed: () {
                    final ctrl = WorkspaceScope.of(context);
                    Navigator.pop(ctx);
                    setState(() {
                      _allExpanded = !_allExpanded;
                      if (_allExpanded) {
                        _expandedIds.removeWhere(
                          (k) => k.startsWith('collapsed:'),
                        );
                      } else {
                        for (final t in ctrl.topics) {
                          if (t.subject == _selectedSubjectId &&
                              (ctrl.topicIndex.children[t.id]?.isNotEmpty ??
                                  false)) {
                            _expandedIds.add('collapsed:${t.id}');
                          }
                        }
                      }
                    });
                  },
                  child: Text(_allExpanded ? 'Collapse all' : 'Expand all'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _confirmDeleteLesson(
    BuildContext context,
    StudyRecord lesson,
  ) async {
    final ctrl = WorkspaceScope.of(context);
    final label = lesson.source == 'school' ? 'school' : 'class';
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Delete $label log?'),
        content: Text(
          'This removes the $label log from ${lesson.date ?? 'this date'} (${lesson.topicIds.length} topic(s)). This cannot be undone.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: context.trululu.error,
              foregroundColor: context.trululu.onPrimary,
            ),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (confirmed == true && context.mounted) {
      await ctrl.deleteRecord(lesson.id);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Deleted $label log.')),
        );
      }
    }
  }

  Future<void> _showLessonDialog(
    BuildContext context, {
    StudyRecord? existing,
    List<String>? topicIds,
    String titleLabel = 'Lesson',
    String initialSource = 'tuition',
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
        ({
          bool delete,
          String source,
          String attendance,
          String date,
          String notes,
        })>(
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
    if (result.delete && existing != null) {
      await ctrl.deleteRecord(existing.id);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Deleted ${existing.source == 'school' ? 'school' : 'class'} log.',
            ),
          ),
        );
      }
      return;
    }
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

  Future<void> _showAddClassDialog(BuildContext context) async {
    final ctrl = WorkspaceScope.of(context);
    final result = await showDialog<
        ({String title, int weekday, int startMinute, int durationMinutes})>(
      context: context,
      builder: (_) => _AddClassDialog(
        defaultTitle: '${context.trululu.subjectShortLabel(_selectedSubjectId)} class',
      ),
    );
    if (result == null || !context.mounted) return;
    await ClassNotificationService.instance.requestPermission();
    await ctrl.saveCommitment(
      title: result.title,
      activity: 'tuition',
      subjectId: _selectedSubjectId,
      fromDate: ctrl.today,
      weekday: result.weekday,
      startMinute: result.startMinute,
      durationMinutes: result.durationMinutes,
      fixed: true,
      createdFromApp: true,
    );
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Class added — check-in notification scheduled (${_weekdayNames[result.weekday]} · Sri Lanka time).',
          ),
        ),
      );
    }
  }

  Future<void> _showBulkLearningSheet(BuildContext context) async {
    final ctrl = WorkspaceScope.of(context);
    final chosen = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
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
      if (mounted) setState(() => _selectedTopicIds.clear());
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final ctrl = WorkspaceScope.of(context);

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

    final subjectCommitments = ctrl.commitments
        .where((cm) =>
            !cm.archived &&
            cm.data['activity'] == 'tuition' &&
            (cm.subject == _selectedSubjectId ||
                cm.data['subjectGroup'] == 'combined-maths' &&
                    (_selectedSubjectId == 'al-2028-subject-0' ||
                        _selectedSubjectId == 'al-2028-subject-1')))
        .toList();

    final coveredCount = leaves
        .where((t) => t.learning == 'Practicing' || t.learning == 'Confident')
        .length;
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

    // 3 lean filters: All | Exam | To revise
    final qLower = _query.trim().toLowerCase();
    bool matchesLeaf(StudyRecord t) {
      if (qLower.isNotEmpty &&
          !(t.title ?? '').toLowerCase().contains(qLower)) {
        return false;
      }
      final due =
          t.schedule != null && t.schedule!.due.compareTo(ctrl.today) <= 0;
      return switch (_filter) {
        'Exam' => examTopicSet.contains(t.id),
        'To revise' => due,
        _ => true,
      };
    }

    final dueInSubject = AlCalculations.prioritizeDueReviews(
      leaves,
      subjectExams,
      ctrl.today,
    );
    final nextTopic = dueInSubject.firstOrNull?.topic ??
        leaves.where((t) => t.learning != 'Confident').firstOrNull;

    final topLevel = ctrl.topics
        .where((t) =>
            t.subject == _selectedSubjectId &&
            t.parent == null &&
            !t.archived)
        .toList()
      ..sort((a, b) => a.order.compareTo(b.order));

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
                        'Your syllabus & class check-ins.',
                        overflow: TextOverflow.ellipsis,
                        style: TrululuTypography.labelSm(context),
                      ),
                    ],
                  ),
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
                // 2-tab pill bar: Syllabus | Classes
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
                        ('syllabus', 'Syllabus'),
                        ('classes', 'Classes'),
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
                                t.$2,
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

                // Subject pills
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
                              _editingExamScope = false;
                              _selectedTopicIds.clear();
                            }),
                            child: Container(
                              height: 36,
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
                                    size: 15,
                                    color: c.onSurface,
                                  ),
                                  const SizedBox(width: 5),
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

                if (_tab == 'syllabus') ...[
                  // Slim Summary + Continue Learning header card
                  PaperCard(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(999),
                                child: LinearProgressIndicator(
                                  value: overallPct,
                                  minHeight: 8,
                                  backgroundColor: c.surfaceContainerHigh,
                                  valueColor: AlwaysStoppedAnimation(c.success),
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Text(
                              '${(overallPct * 100).round()}%',
                              style: TrululuTypography.monoLg(context, size: 16),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            _MiniStat(
                              label: 'Done',
                              value: '$coveredCount/${leaves.length}',
                            ),
                            _MiniStat(
                              label: 'Revised',
                              value: '$revisedOnceCount/$enrolledCount',
                            ),
                            _MiniStat(
                              label: 'School',
                              value: leaves.isEmpty
                                  ? '—'
                                  : '${((schoolCoveredCount / leaves.length) * 100).round()}%',
                            ),
                            _MiniStat(
                              label: 'Class',
                              value: leaves.isEmpty
                                  ? '—'
                                  : '${((tuitionCoveredCount / leaves.length) * 100).round()}%',
                            ),
                          ],
                        ),
                        if (nextTopic != null) ...[
                          const SizedBox(height: 10),
                          Divider(color: c.outlineVariant, height: 1),
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  nextTopic.title ?? 'Topic',
                                  overflow: TextOverflow.ellipsis,
                                  style: TrululuTypography.titleMd(context),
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
                                icon: const Icon(Icons.play_arrow, size: 17),
                                label: const Text('Study'),
                              ),
                            ],
                          ),
                        ],
                      ],
                    ),
                  ),

                  const SizedBox(height: TrululuSpacing.sm),

                  // Single compact exam bar + search row
                  PaperCard(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    child: InkWell(
                      onTap: () =>
                          _showExamSheet(context, subjectExams, activeExam),
                      child: Row(
                        children: [
                          Icon(
                            Icons.flag_outlined,
                            size: 18,
                            color: _editingExamScope
                                ? c.primary
                                : c.onSurfaceVariant,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              activeExam != null
                                  ? '${activeExam.title} · ${activeExam.topicIds.length} topics'
                                  : 'Add exam scope',
                              overflow: TextOverflow.ellipsis,
                              style: TrululuTypography.titleMd(context),
                            ),
                          ),
                          if (_editingExamScope)
                            Text(
                              'Editing',
                              style: TrululuTypography.labelSm(context,
                                  color: c.primary),
                            ),
                          Icon(Icons.expand_more,
                              size: 20, color: c.onSurfaceVariant),
                        ],
                      ),
                    ),
                  ),

                  const SizedBox(height: TrululuSpacing.sm),

                  // Search + 3 lean filter chips
                  TextField(
                    onChanged: (v) => setState(() => _query = v),
                    decoration: InputDecoration(
                      hintText: 'Search topics...',
                      prefixIcon: Icon(Icons.search,
                          size: 18, color: c.onSurfaceVariant),
                      fillColor: c.surfaceContainerLow,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 6,
                    children: [
                      for (final f in const ['All', 'Exam', 'To revise'])
                        ChoiceChip(
                          label: Text(f),
                          selected: _filter == f,
                          onSelected: (_) => setState(() => _filter = f),
                        ),
                    ],
                  ),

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
                    ..._buildTimeline(
                      context,
                      ctrl,
                      topLevel,
                      matchesLeaf,
                      activeExam,
                      examTopicSet,
                    ),
                ] else ...[
                  // ── TAB 2: CLASSES (Weekly schedule + check-ins + history) ──
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Weekly classes (Sri Lanka)',
                          style: TrululuTypography.headlineMd(context),
                        ),
                      ),
                      FilledButton.icon(
                        onPressed: () => _showAddClassDialog(context),
                        icon: const Icon(Icons.add, size: 16),
                        label: const Text('Add class'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  if (subjectCommitments.isEmpty)
                    PaperCard(
                      child: Text(
                        'Add your weekly ${c.subjectShortLabel(_selectedSubjectId)} class to get an automatic check-in notification 30 minutes before it starts.',
                        style: TrululuTypography.bodyMd(
                          context,
                          color: c.onSurfaceVariant,
                        ),
                      ),
                    )
                  else
                    for (final cm in subjectCommitments) ...[
                      Builder(builder: (_) {
                        final rules = cm.data['rules'];
                        final rule = rules is List && rules.isNotEmpty && rules.first is Map
                            ? rules.first as Map
                            : null;
                        final weekday = (rule?['weekday'] as num?)?.toInt() ?? 1;
                        final startMin =
                            (rule?['startMinute'] as num?)?.toInt() ?? 15 * 60;
                        final duration =
                            (rule?['durationMinutes'] as num?)?.toInt() ?? 120;
                        final endMin = (startMin + duration).clamp(0, 23 * 60 + 59);
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: PaperCard(
                            padding: const EdgeInsets.all(12),
                            child: Row(
                              children: [
                                Icon(Icons.notifications_active_outlined,
                                    color: c.primary, size: 20),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        cm.title ?? 'Class',
                                        style:
                                            TrululuTypography.titleMd(context),
                                      ),
                                      Text(
                                        '${_weekdayNames[weekday.clamp(1, 7)]} · ${_formatMinute(startMin)}–${_formatMinute(endMin)}',
                                        style:
                                            TrululuTypography.labelSm(context),
                                      ),
                                    ],
                                  ),
                                ),
                                FilledButton.tonal(
                                  onPressed: () => showClassCheckInSheet(
                                    context,
                                    payload: ClassCheckInPayload(
                                      commitmentId: cm.id,
                                      subjectId: _selectedSubjectId,
                                      title: cm.title ?? 'Class',
                                      durationMinutes: duration,
                                    ),
                                  ),
                                  child: const Text('Check in'),
                                ),
                              ],
                            ),
                          ),
                        );
                      }),
                    ],

                  const SizedBox(height: TrululuSpacing.md),

                  // Quick manual history section (All | School | Class)
                  Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      Wrap(
                        spacing: 6,
                        children: [
                          for (final cf in const [
                            ('All', 'All'),
                            ('school', 'School'),
                            ('tuition', 'Class'),
                          ])
                            ChoiceChip(
                              label: Text(cf.$2),
                              selected: _classFilter == cf.$1,
                              onSelected: (_) =>
                                  setState(() => _classFilter = cf.$1),
                            ),
                        ],
                      ),
                      TextButton.icon(
                        onPressed: () => _showLessonDialog(
                          context,
                          topicIds: leaves.take(1).map((t) => t.id).toList(),
                          titleLabel: c.subjectShortLabel(_selectedSubjectId),
                        ),
                        icon: const Icon(Icons.add, size: 16),
                        label: const Text('Log lesson'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Builder(builder: (_) {
                    final filtered = subjectLessons.where((l) {
                      if (_classFilter != 'All') {
                        return l.source == _classFilter;
                      }
                      return true;
                    }).toList();
                    if (filtered.isEmpty) {
                      return PaperCard(
                        child: Text(
                          'No lessons logged yet for this filter.',
                          style: TrululuTypography.bodyMd(
                            context,
                            color: c.onSurfaceVariant,
                          ),
                        ),
                      );
                    }
                    return Column(
                      children: [
                        for (final l in filtered)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: PaperCard(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 10,
                              ),
                              child: Row(
                                children: [
                                  Icon(
                                    l.source == 'school'
                                        ? Icons.school_outlined
                                        : Icons.groups_outlined,
                                    size: 18,
                                    color: l.attendance == 'missed'
                                        ? c.error
                                        : l.attendance == 'attended'
                                            ? (l.source == 'school'
                                                ? c.success
                                                : c.primary)
                                            : c.onSurfaceVariant,
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          '${l.source == 'school' ? 'School' : 'Class'} · ${l.date ?? ''}',
                                          style: TrululuTypography.titleMd(
                                              context),
                                        ),
                                        Text(
                                          '${l.topicIds.length} topic(s) · ${l.attendance}',
                                          style: TrululuTypography.labelSm(
                                            context,
                                            color: l.attendance == 'missed'
                                                ? c.error
                                                : l.attendance == 'attended'
                                                    ? (l.source == 'school'
                                                        ? c.success
                                                        : c.primary)
                                                    : c.onSurfaceVariant,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  IconButton(
                                    tooltip: 'Edit lesson',
                                    icon: const Icon(Icons.edit_outlined,
                                        size: 18),
                                    onPressed: () => _showLessonDialog(
                                      context,
                                      existing: l,
                                    ),
                                  ),
                                  IconButton(
                                    tooltip: 'Delete lesson',
                                    icon: Icon(Icons.delete_outline,
                                        size: 18, color: c.error),
                                    onPressed: () =>
                                        _confirmDeleteLesson(context, l),
                                  ),
                                ],
                              ),
                            ),
                          ),
                      ],
                    );
                  }),
                ],
              ],
            ),
          ),

          // Bulk action bar shown only during long-press selection mode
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

  /// Renders the entire syllabus as one continuous vertical 3D timeline:
  /// - Grade / Term nodes → bold timeline era markers on the spine
  /// - Unit / Chapter nodes → elevated 3D milestone cards on the spine
  /// - Leaf topics → interactive milestone nodes along the same spine
  List<Widget> _buildTimeline(
    BuildContext context,
    WorkspaceController ctrl,
    List<StudyRecord> topLevel,
    bool Function(StudyRecord) matchesLeaf,
    StudyRecord? activeExam,
    Set<String> examTopicSet,
  ) {
    final c = context.trululu;
    final items = <Widget>[];
    final selectionActive = _selectedTopicIds.isNotEmpty;

    void walk(StudyRecord node, int depth) {
      final children = (ctrl.topicIndex.children[node.id] ?? const [])
          .where((t) => !t.archived)
          .toList();

      if (children.isEmpty) {
        if (!matchesLeaf(node)) return;
        final nodeKey = _topicKeys.putIfAbsent(node.id, () => GlobalKey());
        items.add(
          Padding(
            key: nodeKey,
            padding: const EdgeInsets.only(bottom: 8),
            child: IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  SizedBox(
                    width: 28,
                    child: Column(
                      children: [
                        Container(width: 2.5, height: 14, color: c.outline),
                        Container(
                          width: 11,
                          height: 11,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: node.learning == 'Confident'
                                ? c.success
                                : node.learning == 'Practicing'
                                    ? c.warning
                                    : c.surfaceContainerHigh,
                            border: Border.all(color: c.onSurface, width: 1.5),
                          ),
                        ),
                        Expanded(
                          child: Container(width: 2.5, color: c.outline),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _LeanTopicRow(
                      topic: node,
                      ctrl: ctrl,
                      activeExam: activeExam,
                      inExam: examTopicSet.contains(node.id),
                      selected: _selectedTopicIds.contains(node.id),
                      selectionActive: selectionActive,
                      showExamFlag: _editingExamScope && activeExam != null,
                      onCycleLearning: () => ctrl.setTopicLearning(
                        node,
                        _nextLearningState(node.learning),
                      ),
                      onToggleSelect: () => setState(() {
                        if (!_selectedTopicIds.remove(node.id)) {
                          _selectedTopicIds.add(node.id);
                        }
                      }),
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
        return;
      }

      final descendantLeaves = ctrl.topicIndex.under(node.id);
      final matchingLeaves = descendantLeaves.where(matchesLeaf).toList();
      if (matchingLeaves.isEmpty && (_query.isNotEmpty || _filter != 'All')) {
        return;
      }

      final ready = descendantLeaves
          .where((l) => l.learning == 'Practicing' || l.learning == 'Confident')
          .length;
      final isEra = depth <= 1; // Grade / Term markers

      if (isEra) {
        items.add(
          Padding(
            padding: const EdgeInsets.only(top: 6, bottom: 8),
            child: Row(
              children: [
                Container(
                  width: 28,
                  height: 28,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: c.primary,
                    boxShadow: [
                      BoxShadow(
                        color: c.primary.withValues(alpha: 0.35),
                        blurRadius: 8,
                        offset: const Offset(0, 3),
                      ),
                    ],
                  ),
                  child: Icon(
                    depth == 0 ? Icons.school : Icons.calendar_today,
                    size: 14,
                    color: c.onPrimary,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    (node.title ?? 'Section').toUpperCase(),
                    style: TrululuTypography.labelSm(context, color: c.primary)
                        .copyWith(letterSpacing: 0.9),
                  ),
                ),
                Text(
                  '$ready/${descendantLeaves.length}',
                  style: TrululuTypography.monoSm(context),
                ),
              ],
            ),
          ),
        );
        for (final child in children) {
          walk(child, depth + 1);
        }
        return;
      }

      // Unit / Chapter 3D milestone card on the timeline spine
      final collapsed = _expandedIds.contains('collapsed:${node.id}') &&
          _query.isEmpty &&
          _filter == 'All';
      items.add(
        Padding(
          padding: const EdgeInsets.only(top: 4, bottom: 8),
          child: IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SizedBox(
                  width: 28,
                  child: Column(
                    children: [
                      Container(width: 2.5, height: 10, color: c.outline),
                      Container(
                        width: 18,
                        height: 18,
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(6),
                          color: c.plannerLavender,
                          border: Border.all(color: c.primary, width: 1.8),
                          boxShadow: [
                            BoxShadow(
                              color: c.shadowColor,
                              blurRadius: 4,
                              offset: const Offset(0, 2),
                            ),
                          ],
                        ),
                      ),
                      Expanded(
                        child: Container(width: 2.5, color: c.outline),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: InkWell(
                    borderRadius: BorderRadius.circular(14),
                    onTap: () => setState(() {
                      final key = 'collapsed:${node.id}';
                      if (!_expandedIds.remove(key)) _expandedIds.add(key);
                    }),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 10,
                      ),
                      decoration: BoxDecoration(
                        color: c.surfaceContainer,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: c.outline, width: 1.2),
                        boxShadow: [
                          BoxShadow(
                            color: c.shadowColor,
                            blurRadius: 8,
                            offset: const Offset(0, 4),
                          ),
                        ],
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              node.title ?? 'Unit',
                              style: TrululuTypography.titleMd(context),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Text(
                            '$ready/${descendantLeaves.length}',
                            style: TrululuTypography.monoSm(
                              context,
                              color: c.primary,
                            ),
                          ),
                          const SizedBox(width: 4),
                          Icon(
                            collapsed ? Icons.chevron_right : Icons.expand_more,
                            size: 18,
                            color: c.onSurfaceVariant,
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
      if (!collapsed) {
        for (final child in children) {
          walk(child, depth + 1);
        }
      }
    }

    for (final node in topLevel) {
      walk(node, 0);
    }
    return items;
  }
}

class _MiniStat extends StatelessWidget {
  const _MiniStat({required this.label, required this.value});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return Expanded(
      child: Column(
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
      ),
    );
  }
}

/// Lean topic row:
/// - Tap left ring → cycles `Not started → Learning → Practicing → Confident`
/// - Tap row → opens `TopicDetailScreen`
/// - Long-press row → toggles bulk selection mode
/// - School & Class coverage shown passively (zero popup clutter)
class _LeanTopicRow extends StatelessWidget {
  const _LeanTopicRow({
    required this.topic,
    required this.ctrl,
    required this.activeExam,
    required this.inExam,
    required this.selected,
    required this.selectionActive,
    required this.showExamFlag,
    required this.onCycleLearning,
    required this.onToggleSelect,
  });

  final StudyRecord topic;
  final WorkspaceController ctrl;
  final StudyRecord? activeExam;
  final bool inExam;
  final bool selected;
  final bool selectionActive;
  final bool showExamFlag;
  final VoidCallback onCycleLearning;
  final VoidCallback onToggleSelect;

  Color _coverageIconColor({
    required TrululuColors c,
    required SourceCoverage source,
    required String topicId,
    required Color attendedColor,
  }) {
    if (source.observations.isEmpty) return c.outlineVariant;
    final hasAttended = source.observations.any((l) => l.attendance == 'attended');
    final hasMissedUnresolved = source.observations.any(
      (l) =>
          l.attendance == 'missed' &&
          !l.caughtUpTopicIds.contains(topicId) &&
          l.recoveryDismissedOn == null,
    );
    final hasCaughtUp = source.observations.any(
      (l) => l.attendance == 'missed' && l.caughtUpTopicIds.contains(topicId),
    );
    if (hasMissedUnresolved) return c.error;
    if (hasAttended) return attendedColor;
    if (hasCaughtUp) return c.warning;
    return c.onSurfaceVariant;
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final cov = ctrl.lessonIndex.coverageFor(topic, ctrl.preferences);
    final schoolCovered = cov.school.observations.isNotEmpty;
    final classCovered = cov.tuition.observations.isNotEmpty;
    final schoolColor = _coverageIconColor(
      c: c,
      source: cov.school,
      topicId: topic.id,
      attendedColor: c.success,
    );
    final classColor = _coverageIconColor(
      c: c,
      source: cov.tuition,
      topicId: topic.id,
      attendedColor: c.primary,
    );

    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onLongPress: onToggleSelect,
      onTap: selectionActive
          ? onToggleSelect
          : () => Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => TopicDetailScreen(topicId: topic.id),
                ),
              ),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
        decoration: BoxDecoration(
          color: selected
              ? c.primaryContainer.withValues(alpha: 0.45)
              : c.surfaceContainerLow,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: selected ? c.primary : c.outlineVariant),
        ),
        child: Row(
          children: [
            if (selectionActive)
              Checkbox(
                visualDensity: VisualDensity.compact,
                value: selected,
                onChanged: (_) => onToggleSelect(),
              )
            else
              InkWell(
                customBorder: const CircleBorder(),
                onTap: onCycleLearning,
                child: _LearningRing(state: topic.learning),
              ),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                topic.title ?? 'Topic',
                style: TrululuTypography.titleMd(context),
              ),
            ),
            const SizedBox(width: 6),
            // Tappable School & Class coverage badges (green/blue = attended, red = missed, amber = caught up)
            InkWell(
              borderRadius: BorderRadius.circular(8),
              onTap: () async {
                final subj = topic.subject ?? 'al-2028-subject-2';
                if (schoolCovered) {
                  final reverted = await ctrl.undoQuickCoverage(
                    subjectId: subj,
                    source: 'school',
                    topicId: topic.id,
                  );
                  if (!reverted && context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text(
                          'Edit or delete formal school lesson logs in the Classes tab.',
                        ),
                      ),
                    );
                  }
                } else {
                  await ctrl.quickMarkCoverage(
                    subjectId: subj,
                    source: 'school',
                    topicIds: [topic.id],
                    attendance: 'attended',
                  );
                }
              },
              child: Padding(
                padding: const EdgeInsets.all(4),
                child: Icon(
                  schoolColor == c.error
                      ? Icons.school
                      : Icons.school_outlined,
                  size: 17,
                  color: schoolColor,
                ),
              ),
            ),
            InkWell(
              borderRadius: BorderRadius.circular(8),
              onTap: () async {
                final subj = topic.subject ?? 'al-2028-subject-2';
                if (classCovered) {
                  final reverted = await ctrl.undoQuickCoverage(
                    subjectId: subj,
                    source: 'tuition',
                    topicId: topic.id,
                  );
                  if (!reverted && context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text(
                          'Edit or delete formal class lesson logs in the Classes tab.',
                        ),
                      ),
                    );
                  }
                } else {
                  await ctrl.quickMarkCoverage(
                    subjectId: subj,
                    source: 'tuition',
                    topicIds: [topic.id],
                    attendance: 'attended',
                  );
                }
              },
              child: Padding(
                padding: const EdgeInsets.all(4),
                child: Icon(
                  classColor == c.error
                      ? Icons.groups
                      : Icons.groups_outlined,
                  size: 17,
                  color: classColor,
                ),
              ),
            ),
            if (showExamFlag)
              IconButton(
                visualDensity: VisualDensity.compact,
                icon: Icon(
                  inExam ? Icons.flag_rounded : Icons.outlined_flag,
                  size: 18,
                  color: inExam ? c.primary : c.outline,
                ),
                onPressed: () => ctrl.toggleExamTopic(activeExam!, topic.id),
              )
            else
              Icon(Icons.chevron_right, size: 18, color: c.onSurfaceVariant),
          ],
        ),
      ),
    );
  }
}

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
      width: 32,
      height: 32,
      child: Stack(
        alignment: Alignment.center,
        children: [
          CustomPaint(
            size: const Size(32, 32),
            painter: _RingPainter(
              fraction: fraction,
              trackColor: c.outlineVariant,
              color: color,
              filled: filled,
            ),
          ),
          if (filled)
            Icon(Icons.check, size: 16, color: c.onSuccess)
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
    final radius = size.width / 2 - 3;
    if (filled) {
      canvas.drawCircle(
        center + const Offset(0, 1.5),
        radius,
        Paint()..color = color.withValues(alpha: 0.35),
      );
      canvas.drawCircle(
        center,
        radius,
        Paint()
          ..shader = RadialGradient(
            center: const Alignment(-0.35, -0.4),
            radius: 0.95,
            colors: [
              Color.lerp(color, Colors.white, 0.3)!,
              color,
              Color.lerp(color, Colors.black, 0.18)!,
            ],
          ).createShader(Rect.fromCircle(center: center, radius: radius)),
      );
      return;
    }
    canvas.drawCircle(
      center + const Offset(0, 1.2),
      radius,
      Paint()
        ..color = Colors.black.withValues(alpha: 0.10)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3.6,
    );
    canvas.drawCircle(
      center,
      radius,
      Paint()
        ..color = trackColor
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3.2,
    );
    if (fraction > 0) {
      final rect = Rect.fromCircle(center: center, radius: radius);
      canvas.drawArc(
        rect.shift(const Offset(0, 1.2)),
        -math.pi / 2,
        2 * math.pi * fraction,
        false,
        Paint()
          ..color = Color.lerp(color, Colors.black, 0.28)!.withValues(alpha: 0.35)
          ..style = PaintingStyle.stroke
          ..strokeCap = StrokeCap.round
          ..strokeWidth = 3.8,
      );
      canvas.drawArc(
        rect,
        -math.pi / 2,
        2 * math.pi * fraction,
        false,
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeCap = StrokeCap.round
          ..strokeWidth = 3.4,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _RingPainter old) =>
      old.fraction != fraction || old.color != color || old.filled != filled;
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
                decoration: const InputDecoration(labelText: 'Parent chapter'),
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
              onChanged: (v) => setState(() => _difficulty = v ?? 'Medium'),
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
          'Hide "${existing.title ?? 'Exam'}" from the active exam list?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Keep exam'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: ctx.trululu.error),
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
              onChanged: (v) => setState(() => _dateStatus = v ?? 'tentative'),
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
              onChanged: (v) => setState(() => _scopeStatus = v ?? 'tentative'),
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
          ? 'Log lesson · ${widget.titleLabel}'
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
              onChanged: (v) => setState(() => _source = v ?? 'tuition'),
            ),
            const SizedBox(height: 10),
            DropdownButtonFormField<String>(
              initialValue: _attendance,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Attendance'),
              items: const [
                DropdownMenuItem(value: 'attended', child: Text('Attended')),
                DropdownMenuItem(value: 'missed', child: Text('Missed')),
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
            if (widget.existing != null) ...[
              const SizedBox(height: 12),
              Divider(color: c.outlineVariant),
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton.icon(
                  style: TextButton.styleFrom(foregroundColor: c.error),
                  onPressed: () async {
                    final label =
                        widget.existing!.source == 'school' ? 'school' : 'class';
                    final ok = await showDialog<bool>(
                      context: context,
                      builder: (ctx) => AlertDialog(
                        title: Text('Delete $label log?'),
                        content: const Text(
                          'This removes the log permanently. This cannot be undone.',
                        ),
                        actions: [
                          TextButton(
                            onPressed: () => Navigator.pop(ctx, false),
                            child: const Text('Cancel'),
                          ),
                          FilledButton(
                            style: FilledButton.styleFrom(
                              backgroundColor: c.error,
                              foregroundColor: c.onPrimary,
                            ),
                            onPressed: () => Navigator.pop(ctx, true),
                            child: const Text('Delete'),
                          ),
                        ],
                      ),
                    );
                    if (ok == true && context.mounted) {
                      Navigator.pop(context, (
                        delete: true,
                        source: _source,
                        attendance: _attendance,
                        date: _dateCtrl.text.trim(),
                        notes: _notesCtrl.text.trim(),
                      ));
                    }
                  },
                  icon: const Icon(Icons.delete_outline, size: 17),
                  label: const Text('Delete log'),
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
              delete: false,
              source: _source,
              attendance: _attendance,
              date: d,
              notes: _notesCtrl.text.trim(),
            ));
          },
          child: const Text('Save'),
        ),
      ],
    );
  }
}

class _AddClassDialog extends StatefulWidget {
  const _AddClassDialog({required this.defaultTitle});
  final String defaultTitle;

  @override
  State<_AddClassDialog> createState() => _AddClassDialogState();
}

class _AddClassDialogState extends State<_AddClassDialog> {
  late final TextEditingController _titleCtrl;
  int _weekday = DateTime.friday;
  int _startMinute = 15 * 60; // 3:00 PM
  int _durationMinutes = 120;

  @override
  void initState() {
    super.initState();
    _titleCtrl = TextEditingController(text: widget.defaultTitle);
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickStartTime() async {
    final picked = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(
        hour: _startMinute ~/ 60,
        minute: _startMinute % 60,
      ),
    );
    if (picked == null || !mounted) return;
    setState(() => _startMinute = picked.hour * 60 + picked.minute);
  }

  String _fmt(int min) {
    final h24 = (min ~/ 60) % 24;
    final m = min % 60;
    final s = h24 >= 12 ? 'PM' : 'AM';
    final h12 = h24 == 0 ? 12 : (h24 > 12 ? h24 - 12 : h24);
    return '$h12:${m.toString().padLeft(2, '0')} $s';
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Add weekly class'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            TextField(
              controller: _titleCtrl,
              decoration: const InputDecoration(labelText: 'Class title'),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<int>(
              initialValue: _weekday,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Day of week'),
              items: const [
                DropdownMenuItem(value: 1, child: Text('Monday')),
                DropdownMenuItem(value: 2, child: Text('Tuesday')),
                DropdownMenuItem(value: 3, child: Text('Wednesday')),
                DropdownMenuItem(value: 4, child: Text('Thursday')),
                DropdownMenuItem(value: 5, child: Text('Friday')),
                DropdownMenuItem(value: 6, child: Text('Saturday')),
                DropdownMenuItem(value: 7, child: Text('Sunday')),
              ],
              onChanged: (v) => setState(() => _weekday = v ?? 5),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: Text('Starts: ${_fmt(_startMinute)}'),
                ),
                TextButton(
                  onPressed: _pickStartTime,
                  child: const Text('Change'),
                ),
              ],
            ),
            const SizedBox(height: 8),
            DropdownButtonFormField<int>(
              initialValue: _durationMinutes,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Duration'),
              items: const [
                DropdownMenuItem(value: 60, child: Text('1 hour')),
                DropdownMenuItem(value: 90, child: Text('1.5 hours')),
                DropdownMenuItem(value: 120, child: Text('2 hours')),
                DropdownMenuItem(value: 150, child: Text('2.5 hours')),
                DropdownMenuItem(value: 180, child: Text('3 hours')),
              ],
              onChanged: (v) => setState(() => _durationMinutes = v ?? 120),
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
            final t = _titleCtrl.text.trim();
            if (t.isEmpty) return;
            Navigator.pop(context, (
              title: t,
              weekday: _weekday,
              startMinute: _startMinute,
              durationMinutes: _durationMinutes,
            ));
          },
          child: const Text('Save class'),
        ),
      ],
    );
  }
}
