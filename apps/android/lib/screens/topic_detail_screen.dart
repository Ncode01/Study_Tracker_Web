import 'package:material_ui/material_ui.dart';

import '../data/workspace_controller.dart';
import '../models/al_logic.dart';
import '../models/record_models.dart';
import '../theme/paper_widgets.dart';
import '../theme/trululu_theme.dart';
import 'focus_timer_screen.dart';

/// Screen 4: Topic Detail — full parity with web `src/topic-detail.tsx`.
class TopicDetailScreen extends StatefulWidget {
  const TopicDetailScreen({super.key, required this.topicId});
  final String topicId;

  @override
  State<TopicDetailScreen> createState() => _TopicDetailScreenState();
}

class _TopicDetailScreenState extends State<TopicDetailScreen> {
  final _noteCtrl = TextEditingController();
  final _practiceRefCtrl = TextEditingController();
  bool _noteDirty = false;
  bool _initialized = false;

  static const _mistakeCategories = [
    'Conceptual',
    'Calculation',
    'Careless',
    'Wrong method',
    'Time management',
    'Incomplete solution',
    'Forgotten theory',
    'Programming logic',
    'Syntax',
    'Other',
  ];

  @override
  void dispose() {
    _noteCtrl.dispose();
    _practiceRefCtrl.dispose();
    super.dispose();
  }

  Future<void> _showAddNoteDialog(
      BuildContext context, StudyRecord topic) async {
    final result =
        await showManagedDialog<({String title, String content})>(
      context: context,
      builder: (ctx, scope) {
        final titleCtrl = scope.controller('title');
        final contentCtrl = scope.controller('content');
        return AlertDialog(
          title: const Text('Add note'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: titleCtrl,
                autofocus: true,
                decoration: const InputDecoration(labelText: 'Title'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: contentCtrl,
                maxLines: 4,
                decoration:
                    const InputDecoration(labelText: 'Content (Markdown)'),
              ),
            ],
          ),
          actions: [
            TextButton(
                onPressed: () => safePop(ctx),
                child: const Text('Cancel')),
            FilledButton(
                onPressed: () => safePop(ctx, (
                      title: titleCtrl.text.trim(),
                      content: contentCtrl.text.trim(),
                    )),
                child: const Text('Save')),
          ],
        );
      },
    );
    if (result != null && result.title.isNotEmpty && context.mounted) {
      await WorkspaceScope.of(context).saveNote(
        subjectId: topic.subject!,
        topicId: topic.id,
        title: result.title,
        content: result.content,
      );
    }
  }

  Future<void> _showAddMistakeDialog(
      BuildContext context, StudyRecord topic) async {
    var category = 'Conceptual';
    final result = await showManagedDialog<
        ({String title, String cause, String approach, String category})>(
      context: context,
      builder: (ctx, scope) {
        final titleCtrl = scope.controller('title');
        final causeCtrl = scope.controller('cause');
        final approachCtrl = scope.controller('approach');
        return StatefulBuilder(
          builder: (ctx, setLocal) => AlertDialog(
            title: const Text('Add mistake'),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TextField(
                    controller: titleCtrl,
                    autofocus: true,
                    decoration:
                        const InputDecoration(labelText: 'Mistake title'),
                  ),
                  const SizedBox(height: 10),
                  DropdownButtonFormField<String>(
                    initialValue: category,
                    decoration: const InputDecoration(labelText: 'Category'),
                    items: _mistakeCategories
                        .map((k) => DropdownMenuItem(value: k, child: Text(k)))
                        .toList(),
                    onChanged: (v) =>
                        setLocal(() => category = v ?? 'Conceptual'),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: causeCtrl,
                    maxLines: 2,
                    decoration:
                        const InputDecoration(labelText: 'Why it happened'),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: approachCtrl,
                    maxLines: 2,
                    decoration:
                        const InputDecoration(labelText: 'Better approach'),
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
                        cause: causeCtrl.text.trim(),
                        approach: approachCtrl.text.trim(),
                        category: category,
                      )),
                  child: const Text('Save')),
            ],
          ),
        );
      },
    );
    if (result != null && result.title.isNotEmpty && context.mounted) {
      await WorkspaceScope.of(context).saveMistake(
        subjectId: topic.subject!,
        topicId: topic.id,
        title: result.title,
        category: result.category,
        cause: result.cause,
        approach: result.approach,
      );
    }
  }

  Future<void> _showRetestDialog(
    BuildContext context,
    StudyRecord topic,
    StudyRecord mistake,
  ) async {
    var outcome = 'Needs practice';
    final result = await showManagedDialog<({String outcome, String notes})>(
      context: context,
      builder: (ctx, scope) {
        final notesCtrl = scope.controller('notes');
        return StatefulBuilder(
          builder: (ctx, setLocal) => AlertDialog(
            title: Text('Try again · ${mistake.title}'),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<String>(
                  initialValue: outcome,
                  decoration: const InputDecoration(labelText: 'Outcome'),
                  items: const [
                    DropdownMenuItem(
                        value: 'Needs practice', child: Text('Needs practice')),
                    DropdownMenuItem(
                        value: 'Solved independently',
                        child: Text('Solved independently')),
                  ],
                  onChanged: (v) =>
                      setLocal(() => outcome = v ?? 'Needs practice'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: notesCtrl,
                  maxLines: 2,
                  decoration:
                      const InputDecoration(labelText: 'Notes (optional)'),
                ),
              ],
            ),
            actions: [
              TextButton(
                  onPressed: () => safePop(ctx),
                  child: const Text('Cancel')),
              FilledButton(
                  onPressed: () => safePop(ctx, (
                        outcome: outcome,
                        notes: notesCtrl.text.trim(),
                      )),
                  child: const Text('Record attempt')),
            ],
          ),
        );
      },
    );
    if (result != null && context.mounted) {
      await WorkspaceScope.of(context).addRetest(
        mistakeId: mistake.id,
        subjectId: topic.subject!,
        topicId: topic.id,
        outcome: result.outcome,
        notes: result.notes,
      );
    }
  }

  Future<void> _showDismissRecoveryDialog(
    BuildContext context,
    StudyRecord lesson,
  ) async {
    final reason = await showManagedDialog<String>(
      context: context,
      builder: (ctx, scope) {
        final reasonCtrl = scope.controller('reason');
        return AlertDialog(
          title: const Text('Dismiss recovery'),
          content: TextField(
            controller: reasonCtrl,
            decoration: const InputDecoration(
              labelText: 'Reason (optional)',
              hintText: 'e.g. covered separately',
            ),
          ),
          actions: [
            TextButton(
                onPressed: () => safePop(ctx),
                child: const Text('Cancel')),
            FilledButton(
                onPressed: () => safePop(ctx, reasonCtrl.text.trim()),
                child: const Text('Dismiss')),
          ],
        );
      },
    );
    if (reason != null && context.mounted) {
      await WorkspaceScope.of(context).dismissLessonRecovery(lesson, reason);
    }
  }

  Future<void> _showCorrectOutcomeDialog(
    BuildContext context,
    StudyRecord topic,
  ) async {
    final chosen = await showDialog<String>(
      context: context,
      builder: (ctx) => SimpleDialog(
        title: const Text('Correct last outcome'),
        children: [
          for (final o in StudySchema.reviewOutcomes)
            SimpleDialogOption(
              onPressed: () => Navigator.pop(ctx, o),
              child: Text(o),
            ),
        ],
      ),
    );
    if (chosen != null && context.mounted) {
      await WorkspaceScope.of(context).correctLastReviewOutcome(topic, chosen);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final ctrl = WorkspaceScope.of(context);
    final topic = ctrl.topicIndex.byId[widget.topicId];

    if (topic == null) {
      return Scaffold(
        body: NotebookGridBackground(
          child: Center(
            child: TextButton.icon(
              onPressed: () => Navigator.of(context).pop(),
              icon: const Icon(Icons.arrow_back),
              label: const Text('Topic not found · Go back'),
            ),
          ),
        ),
      );
    }

    if (!_initialized) {
      _noteCtrl.text = topic.studyNote ?? '';
      _practiceRefCtrl.text = topic.practiceReference ?? '';
      _initialized = true;
    } else if (!_noteDirty) {
      final incomingNote = topic.studyNote ?? '';
      final incomingRef = topic.practiceReference ?? '';
      if (_noteCtrl.text != incomingNote) _noteCtrl.text = incomingNote;
      if (_practiceRefCtrl.text != incomingRef) {
        _practiceRefCtrl.text = incomingRef;
      }
    }

    final crumbs =
        ctrl.topicIndex.breadcrumb(topic.id).map((t) => t.title ?? '').toList();
    final subjectName = c.subjectShortLabel(topic.subject);
    final breadcrumbText = crumbs.length > 1
        ? '$subjectName › ${crumbs.sublist(0, crumbs.length - 1).join(' › ')}'
        : subjectName;
    final coverage = ctrl.lessonIndex.coverageFor(topic, ctrl.preferences);
    final schedule = topic.schedule;
    final canUndoEnroll = schedule != null && schedule.lastReviewed == null;
    final canCorrectLast = schedule != null && schedule.lastReviewed != null;
    final allObs = [
      ...coverage.school.observations,
      ...coverage.tuition.observations,
    ]..sort((a, b) => (b.date ?? '').compareTo(a.date ?? ''));

    final topicNotes =
        ctrl.notes.where((n) => n.topic == topic.id).toList();
    final topicMistakes =
        ctrl.mistakes.where((m) => m.topic == topic.id).toList();
    final linkedExams = ctrl.exams
        .where((e) => !e.archived && e.topicIds.contains(topic.id))
        .toList();

    return Scaffold(
      body: NotebookGridBackground(
        child: Column(
          children: [
            FrostedTopBar(
              child: Row(
                children: [
                  IconButton(
                    icon: Icon(Icons.arrow_back, color: c.onSurface),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            SubjectDot(
                                color: c.subjectColor(topic.subject), size: 8),
                            const SizedBox(width: 6),
                            Flexible(
                              child: Text(
                                breadcrumbText,
                                overflow: TextOverflow.ellipsis,
                                style: TrululuTypography.labelSm(context),
                              ),
                            ),
                          ],
                        ),
                        Text(
                          topic.title ?? 'Topic',
                          overflow: TextOverflow.ellipsis,
                          style: TrululuTypography.titleMd(context),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  FilledButton(
                    onPressed: () {
                      ctrl.startFocus(
                        subjectId: topic.subject ?? 'al-2028-subject-2',
                        topicId: topic.id,
                        topicTitle: topic.title,
                        purpose: schedule != null &&
                                schedule.due.compareTo(ctrl.today) <= 0
                            ? 'Revising'
                            : 'Practicing',
                      );
                      Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => const FocusTimerScreen(),
                        ),
                      );
                    },
                    style: FilledButton.styleFrom(
                      backgroundColor: c.primary,
                      foregroundColor: c.onPrimary,
                    ),
                    child: const Text('Start'),
                  ),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(TrululuSpacing.pageMargin),
                children: [
                  // 1. My learning 4-state selector
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('My learning state',
                            style: TrululuTypography.titleMd(context)),
                        Text(
                          'Changing learning state never auto-enrolls spaced revision.',
                          style: TrululuTypography.labelSm(context),
                        ),
                        const SizedBox(height: TrululuSpacing.md),
                        GridView.count(
                          crossAxisCount: 2,
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          mainAxisSpacing: 8,
                          crossAxisSpacing: 8,
                          childAspectRatio: 3.6,
                          children: StudySchema.learningStates.map((state) {
                            final selected = topic.learning == state;
                            return InkWell(
                              borderRadius: BorderRadius.circular(8),
                              onTap: () => ctrl.setTopicLearning(topic, state),
                              child: Container(
                                alignment: Alignment.center,
                                decoration: BoxDecoration(
                                  color: selected
                                      ? c.primaryContainer
                                      : c.surface,
                                  borderRadius: BorderRadius.circular(8),
                                  border: Border.all(
                                    color: selected ? c.primary : c.outline,
                                  ),
                                ),
                                child: Text(
                                  state,
                                  style: TrululuTypography.labelSm(
                                    context,
                                    color: selected
                                        ? c.onPrimaryContainer
                                        : c.onSurfaceVariant,
                                  ),
                                ),
                              ),
                            );
                          }).toList(),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: TrululuSpacing.section),

                  // 2. Spaced Revision Card (full lifecycle: Enroll / Undo / Correct)
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text('Spaced revision',
                                      style:
                                          TrululuTypography.titleMd(context)),
                                  Text(
                                    schedule == null
                                        ? 'Not yet enrolled in review cycle'
                                        : 'Stage ${schedule.stage} of 6 · Next: ${ColomboTime.formatShortDate(schedule.due)}',
                                    style: TrululuTypography.monoSm(context),
                                  ),
                                ],
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 10, vertical: 4),
                              decoration: BoxDecoration(
                                color: c.surfaceContainerHigh,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                schedule == null ? 'Not enrolled' : 'Enrolled',
                                style: TrululuTypography.labelSm(
                                  context,
                                  color: c.onSurface,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: TrululuSpacing.md),
                        if (schedule == null)
                          SizedBox(
                            width: double.infinity,
                            height: 44,
                            child: OutlinedButton.icon(
                              onPressed: () => ctrl.recordTopicReview(
                                topic: topic,
                                outcome: 'Learned',
                              ),
                              icon: const Icon(Icons.auto_awesome_outlined,
                                  size: 18),
                              label: const Text(
                                  'Mark as learned (review tomorrow)'),
                            ),
                          )
                        else ...[
                          Row(
                            children: [
                              Expanded(
                                child: OutlinedButton(
                                  onPressed: () => ctrl.recordTopicReview(
                                    topic: topic,
                                    outcome: 'Forgot',
                                  ),
                                  child: Text('Forgot',
                                      style: TextStyle(color: c.error)),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: OutlinedButton(
                                  onPressed: () => ctrl.recordTopicReview(
                                    topic: topic,
                                    outcome: 'Struggled',
                                  ),
                                  child: const Text('Struggled'),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: FilledButton(
                                  onPressed: () => ctrl.recordTopicReview(
                                    topic: topic,
                                    outcome: 'Confident',
                                  ),
                                  style: FilledButton.styleFrom(
                                    backgroundColor: c.primary,
                                    foregroundColor: c.onPrimary,
                                  ),
                                  child: const Text('Confident'),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Divider(color: c.outlineVariant),
                          Wrap(
                            alignment: WrapAlignment.spaceBetween,
                            spacing: 8,
                            children: [
                              if (canCorrectLast)
                                TextButton(
                                  onPressed: () =>
                                      _showCorrectOutcomeDialog(context, topic),
                                  child: const Text('Correct last outcome'),
                                ),
                              if (canUndoEnroll)
                                TextButton(
                                  onPressed: () async {
                                    final ok =
                                        await ctrl.undoTopicEnrollment(topic);
                                    if (!ok && context.mounted) {
                                      ScaffoldMessenger.of(context)
                                          .showSnackBar(
                                        const SnackBar(
                                          content: Text(
                                            'Cannot undo enrollment after reviews have been logged.',
                                          ),
                                        ),
                                      );
                                    }
                                  },
                                  child: Text('Undo enrollment',
                                      style: TextStyle(color: c.error)),
                                ),
                            ],
                          ),
                        ],
                      ],
                    ),
                  ),

                  const SizedBox(height: TrululuSpacing.section),

                  // 3. Class Coverage (School vs Class)
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Class coverage',
                            style: TrululuTypography.titleMd(context)),
                        const SizedBox(height: 8),
                        if (allObs.isEmpty)
                          Text(
                            'No school or class lessons recorded for this topic.',
                            style: TrululuTypography.bodyMd(context,
                                color: c.onSurfaceVariant),
                          )
                        else
                          for (final lesson in allObs)
                            Padding(
                              padding: const EdgeInsets.symmetric(vertical: 6),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          '${lesson.source == 'school' ? 'School' : 'Class'} · ${lesson.date ?? ''}',
                                          style: TrululuTypography.bodyMd(
                                              context),
                                        ),
                                      ),
                                      Text(
                                        lesson.attendance == 'missed'
                                            ? (lesson.caughtUpTopicIds
                                                    .contains(topic.id)
                                                ? 'Caught up'
                                                : lesson.recoveryDismissedOn !=
                                                        null
                                                    ? 'Dismissed'
                                                    : 'Missed')
                                            : lesson.attendance,
                                        style: TrululuTypography.labelSm(
                                          context,
                                          color: lesson.attendance == 'missed' &&
                                                  !lesson.caughtUpTopicIds
                                                      .contains(topic.id) &&
                                                  lesson.recoveryDismissedOn ==
                                                      null
                                              ? c.error
                                              : c.onSurfaceVariant,
                                        ),
                                      ),
                                      IconButton(
                                        tooltip: 'Delete log',
                                        visualDensity: VisualDensity.compact,
                                        icon: Icon(Icons.delete_outline,
                                            size: 18, color: c.error),
                                        onPressed: () async {
                                          final label =
                                              lesson.source == 'school'
                                                  ? 'school'
                                                  : 'class';
                                          final ok = await showDialog<bool>(
                                            context: context,
                                            builder: (ctx) => AlertDialog(
                                              title:
                                                  Text('Delete $label log?'),
                                              content: Text(
                                                'Remove this $label log from ${lesson.date ?? 'this date'}? This cannot be undone.',
                                              ),
                                              actions: [
                                                TextButton(
                                                  onPressed: () =>
                                                      Navigator.pop(ctx, false),
                                                  child: const Text('Cancel'),
                                                ),
                                                FilledButton(
                                                  style:
                                                      FilledButton.styleFrom(
                                                    backgroundColor: c.error,
                                                    foregroundColor:
                                                        c.onPrimary,
                                                  ),
                                                  onPressed: () =>
                                                      Navigator.pop(ctx, true),
                                                  child: const Text('Delete'),
                                                ),
                                              ],
                                            ),
                                          );
                                          if (ok == true) {
                                            await ctrl.deleteRecord(lesson.id);
                                          }
                                        },
                                      ),
                                    ],
                                  ),
                                  if (lesson.attendance == 'missed' &&
                                      lesson.caughtUpTopicIds
                                          .contains(topic.id))
                                    Align(
                                      alignment: Alignment.centerLeft,
                                      child: TextButton(
                                        onPressed: () =>
                                            ctrl.markTopicCaughtUp(
                                                lesson, topic.id, false),
                                        child: const Text('Undo catch-up'),
                                      ),
                                    ),
                                  if (lesson.attendance == 'missed' &&
                                      !lesson.caughtUpTopicIds
                                          .contains(topic.id) &&
                                      lesson.recoveryDismissedOn == null)
                                    Wrap(
                                      spacing: 8,
                                      children: [
                                        TextButton(
                                          onPressed: () =>
                                              ctrl.markTopicCaughtUp(
                                                  lesson, topic.id, true),
                                          child: const Text('Mark caught up'),
                                        ),
                                        TextButton(
                                          onPressed: () =>
                                              _showDismissRecoveryDialog(
                                                  context, lesson),
                                          child: const Text('Dismiss recovery'),
                                        ),
                                      ],
                                    ),
                                ],
                              ),
                            ),
                      ],
                    ),
                  ),

                  const SizedBox(height: TrululuSpacing.section),

                  // 4. Short study note & practice reference
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text('Study note & reference',
                                  overflow: TextOverflow.ellipsis,
                                  style: TrululuTypography.titleMd(context)),
                            ),
                            if (_noteDirty)
                              TextButton(
                                onPressed: () async {
                                  await ctrl.updateTopicNote(
                                      topic, _noteCtrl.text);
                                  await ctrl.updateTopicMeta(topic,
                                      practiceReference:
                                          _practiceRefCtrl.text.trim());
                                  setState(() => _noteDirty = false);
                                },
                                child: const Text('Save'),
                              )
                            else
                              Text('Saved',
                                  style: TrululuTypography.labelSm(context)),
                          ],
                        ),
                        const SizedBox(height: 6),
                        TextField(
                          controller: _noteCtrl,
                          maxLines: 3,
                          onChanged: (_) => setState(() => _noteDirty = true),
                          decoration: const InputDecoration(
                            hintText: 'Key formulas, pitfalls, reminders...',
                          ),
                        ),
                        const SizedBox(height: 8),
                        TextField(
                          controller: _practiceRefCtrl,
                          onChanged: (_) => setState(() => _noteDirty = true),
                          decoration: const InputDecoration(
                            labelText: 'Practice reference',
                            hintText: 'e.g. Ex 4B / 2022 P2 Q4',
                          ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: TrululuSpacing.section),

                  // 5. Linked Notes CRUD
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text('Notes (${topicNotes.length})',
                                  overflow: TextOverflow.ellipsis,
                                  style: TrululuTypography.titleMd(context)),
                            ),
                            TextButton.icon(
                              onPressed: () =>
                                  _showAddNoteDialog(context, topic),
                              icon: const Icon(Icons.add, size: 16),
                              label: const Text('Add note'),
                            ),
                          ],
                        ),
                        for (final n in topicNotes)
                          ListTile(
                            contentPadding: EdgeInsets.zero,
                            title: Text(n.title ?? 'Note'),
                            subtitle: Text(
                              n.data['content']?.toString() ?? '',
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                            ),
                            trailing: IconButton(
                              icon: Icon(Icons.delete_outline,
                                  size: 18, color: c.error),
                              onPressed: () async {
                                final ok = await showDialog<bool>(
                                  context: context,
                                  builder: (ctx) => AlertDialog(
                                    title: const Text('Delete note?'),
                                    actions: [
                                      TextButton(
                                          onPressed: () =>
                                              Navigator.pop(ctx, false),
                                          child: const Text('Cancel')),
                                      FilledButton(
                                          onPressed: () =>
                                              Navigator.pop(ctx, true),
                                          child: const Text('Delete')),
                                    ],
                                  ),
                                );
                                if (ok == true) await ctrl.deleteRecord(n.id);
                              },
                            ),
                          ),
                      ],
                    ),
                  ),

                  const SizedBox(height: TrululuSpacing.section),

                  // 6. Things to practise / Mistakes & Retests
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                'Things to practise (${topicMistakes.length})',
                                style: TrululuTypography.titleMd(context),
                              ),
                            ),
                            TextButton.icon(
                              onPressed: () =>
                                  _showAddMistakeDialog(context, topic),
                              icon: const Icon(Icons.add, size: 16),
                              label: const Text('Mistake'),
                            ),
                          ],
                        ),
                        for (final m in topicMistakes)
                          Builder(builder: (_) {
                            final attempts = ctrl.retests
                                .where((r) => r.data['mistake'] == m.id)
                                .toList()
                              ..sort((a, b) {
                                final d = (b.date ?? '').compareTo(a.date ?? '');
                                if (d != 0) return d;
                                return b.created.compareTo(a.created);
                              });
                            final resolved = attempts.isNotEmpty &&
                                attempts.first.outcome ==
                                    'Solved independently';
                            return Padding(
                              padding: const EdgeInsets.symmetric(vertical: 6),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          '${m.title} · ${m.data['category']}',
                                          style: TrululuTypography.titleMd(
                                              context),
                                        ),
                                      ),
                                      Text(
                                        resolved ? 'Resolved' : 'Open',
                                        style: TrululuTypography.labelSm(
                                          context,
                                          color: resolved
                                              ? c.success
                                              : c.error,
                                        ),
                                      ),
                                    ],
                                  ),
                                  if ((m.data['cause']?.toString() ?? '')
                                      .isNotEmpty)
                                    Text('Why: ${m.data['cause']}',
                                        style:
                                            TrululuTypography.labelSm(context)),
                                  if ((m.data['approach']?.toString() ?? '')
                                      .isNotEmpty)
                                    Text('Approach: ${m.data['approach']}',
                                        style:
                                            TrululuTypography.labelSm(context)),
                                  Row(
                                    children: [
                                      Text('${attempts.length} attempt(s)',
                                          style: TrululuTypography.monoSm(
                                              context)),
                                      const Spacer(),
                                      TextButton(
                                        onPressed: () => _showRetestDialog(
                                            context, topic, m),
                                        child: const Text('Try again'),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            );
                          }),
                      ],
                    ),
                  ),

                  if (linkedExams.isNotEmpty) ...[
                    const SizedBox(height: TrululuSpacing.section),
                    PaperCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Linked exams',
                              style: TrululuTypography.titleMd(context)),
                          const SizedBox(height: 6),
                          for (final e in linkedExams)
                            ListTile(
                              contentPadding: EdgeInsets.zero,
                              title: Text(e.title ?? 'Exam'),
                              subtitle: Text(e.scopeStatus),
                              trailing: Text(e.date ?? ''),
                            ),
                        ],
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
