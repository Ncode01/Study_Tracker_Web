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

/// Screen 3: Studies (Syllabus, Coverage & Exams) — full parity with web
/// `src/syllabus.tsx` and `src/pilot-map.tsx`.
class StudiesScreen extends StatefulWidget {
  const StudiesScreen({super.key});

  @override
  State<StudiesScreen> createState() => _StudiesScreenState();
}

class _StudiesScreenState extends State<StudiesScreen> {
  String _selectedSubjectId = 'al-2028-subject-2';
  String _query = '';
  String _filter = 'All'; // All | Exam | Revision due | Missed | Not started | Confident | Selected only
  bool _showJourney = false;
  String? _selectedExamId;
  final Set<String> _selectedTopicIds = {};
  final Set<String> _expandedChapterIds = {};

  static const _filters = [
    'All',
    'Exam',
    'Revision due',
    'Missed',
    'Not started',
    'Confident',
    'Selected only',
  ];

  Future<void> _showAddTopicDialog(BuildContext context) async {
    final titleCtrl = TextEditingController();
    final refCtrl = TextEditingController();
    final ctrl = WorkspaceScope.of(context);
    final chapters = ctrl.topics
        .where((t) =>
            t.subject == _selectedSubjectId &&
            t.parent == null &&
            !t.archived)
        .toList();
    String? parentId;
    var difficulty = 'Medium';

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: Text(
              'Add ${ctx.trululu.subjectShortLabel(_selectedSubjectId)} topic'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: titleCtrl,
                  autofocus: true,
                  decoration: const InputDecoration(
                    labelText: 'Topic or chapter title',
                    hintText: 'e.g. 2.4 Projectile Motion',
                  ),
                ),
                const SizedBox(height: 12),
                if (chapters.isNotEmpty) ...[
                  DropdownButtonFormField<String?>(
                    initialValue: parentId,
                    decoration:
                        const InputDecoration(labelText: 'Parent chapter'),
                    items: [
                      const DropdownMenuItem(
                          value: null, child: Text('Top-level chapter')),
                      for (final ch in chapters)
                        DropdownMenuItem(
                          value: ch.id,
                          child: Text(ch.title ?? 'Chapter'),
                        ),
                    ],
                    onChanged: (v) => setLocal(() => parentId = v),
                  ),
                  const SizedBox(height: 12),
                ],
                DropdownButtonFormField<String>(
                  initialValue: difficulty,
                  decoration: const InputDecoration(labelText: 'Difficulty'),
                  items: const [
                    DropdownMenuItem(value: 'Easy', child: Text('Easy')),
                    DropdownMenuItem(value: 'Medium', child: Text('Medium')),
                    DropdownMenuItem(value: 'Hard', child: Text('Hard')),
                  ],
                  onChanged: (v) => setLocal(() => difficulty = v ?? 'Medium'),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: refCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Practice reference (optional)',
                    hintText: 'e.g. 2019–2024 structured Qs',
                  ),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
                onPressed: () => Navigator.pop(ctx, false),
                child: const Text('Cancel')),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Add'),
            ),
          ],
        ),
      ),
    );
    if (saved == true && titleCtrl.text.trim().isNotEmpty && context.mounted) {
      final created = await ctrl.addTopic(
        subjectId: _selectedSubjectId,
        title: titleCtrl.text.trim(),
        parentId: parentId,
        difficulty: difficulty,
      );
      if (refCtrl.text.trim().isNotEmpty) {
        await ctrl.updateTopicMeta(created,
            practiceReference: refCtrl.text.trim());
      }
      if (parentId != null) {
        setState(() => _expandedChapterIds.add(parentId!));
      }
    }
  }

  Future<void> _showExamDialog(
    BuildContext context, {
    StudyRecord? existing,
  }) async {
    final ctrl = WorkspaceScope.of(context);
    final titleCtrl = TextEditingController(text: existing?.title ?? '');
    final dateCtrl = TextEditingController(text: existing?.date ?? '');
    final seriesCtrl =
        TextEditingController(text: existing?.data['series']?.toString() ?? '');
    final notesCtrl = TextEditingController(text: existing?.notes ?? '');
    var scopeStatus = existing?.scopeStatus ?? 'tentative';
    var dateStatus = existing?.dateStatus ?? 'tentative';

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: Text(existing == null ? 'New exam' : 'Exam details'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: titleCtrl,
                  autofocus: existing == null,
                  decoration: const InputDecoration(
                    labelText: 'Exam title',
                    hintText: 'e.g. Term 2 Physics Paper',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: dateCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Date (YYYY-MM-DD, optional)',
                  ),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: dateStatus,
                  decoration: const InputDecoration(labelText: 'Date certainty'),
                  items: const [
                    DropdownMenuItem(
                        value: 'tentative', child: Text('Tentative')),
                    DropdownMenuItem(
                        value: 'confirmed', child: Text('Confirmed')),
                  ],
                  onChanged: (v) =>
                      setLocal(() => dateStatus = v ?? 'tentative'),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: scopeStatus,
                  decoration:
                      const InputDecoration(labelText: 'Scope certainty'),
                  items: const [
                    DropdownMenuItem(value: 'unknown', child: Text('Unknown')),
                    DropdownMenuItem(
                        value: 'tentative', child: Text('Tentative')),
                    DropdownMenuItem(
                        value: 'confirmed', child: Text('Confirmed')),
                  ],
                  onChanged: (v) =>
                      setLocal(() => scopeStatus = v ?? 'tentative'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: seriesCtrl,
                  decoration:
                      const InputDecoration(labelText: 'Series (optional)'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: notesCtrl,
                  maxLines: 2,
                  decoration:
                      const InputDecoration(labelText: 'Notes (optional)'),
                ),
                if (existing == null && _selectedTopicIds.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Text(
                    'Will include ${_selectedTopicIds.length} currently selected topic(s).',
                    style: TrululuTypography.labelSm(ctx),
                  ),
                ],
              ],
            ),
          ),
          actions: [
            TextButton(
                onPressed: () => Navigator.pop(ctx, false),
                child: const Text('Cancel')),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Save exam'),
            ),
          ],
        ),
      ),
    );
    if (saved == true && titleCtrl.text.trim().isNotEmpty && context.mounted) {
      final topicIds = existing != null
          ? existing.topicIds
          : _selectedTopicIds.toList();
      await ctrl.saveExam(
        id: existing?.id,
        subjectId: existing?.subject ?? _selectedSubjectId,
        title: titleCtrl.text.trim(),
        date: dateCtrl.text.trim().isEmpty ? null : dateCtrl.text.trim(),
        dateStatus: dateStatus,
        scopeStatus: topicIds.isEmpty ? 'unknown' : scopeStatus,
        series: seriesCtrl.text.trim(),
        notes: notesCtrl.text.trim(),
        topicIds: topicIds,
      );
    }
  }

  Future<void> _showLogLessonDialog(
    BuildContext context,
    List<String> topicIds,
    String titleLabel,
  ) async {
    final ctrl = WorkspaceScope.of(context);
    var source = 'school';
    var attendance = 'attended';
    final dateCtrl = TextEditingController(text: ctrl.today);
    final notesCtrl = TextEditingController();

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: Text('Record lesson · $titleLabel'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<String>(
                  initialValue: source,
                  decoration: const InputDecoration(labelText: 'Source'),
                  items: const [
                    DropdownMenuItem(value: 'school', child: Text('School')),
                    DropdownMenuItem(value: 'tuition', child: Text('Class')),
                  ],
                  onChanged: (v) => setLocal(() => source = v ?? 'school'),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: attendance,
                  decoration: const InputDecoration(labelText: 'Attendance'),
                  items: const [
                    DropdownMenuItem(
                        value: 'attended', child: Text('Attended')),
                    DropdownMenuItem(value: 'missed', child: Text('Missed')),
                    DropdownMenuItem(value: 'unknown', child: Text('Unknown')),
                  ],
                  onChanged: (v) =>
                      setLocal(() => attendance = v ?? 'attended'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: dateCtrl,
                  decoration:
                      const InputDecoration(labelText: 'Date (YYYY-MM-DD)'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: notesCtrl,
                  maxLines: 2,
                  decoration:
                      const InputDecoration(labelText: 'Notes (optional)'),
                ),
                const SizedBox(height: 6),
                Text(
                  '${topicIds.length} topic(s) included (max 300).',
                  style: TrululuTypography.labelSm(ctx),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
                onPressed: () => Navigator.pop(ctx, false),
                child: const Text('Cancel')),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Save lesson'),
            ),
          ],
        ),
      ),
    );
    if (saved == true && context.mounted) {
      await ctrl.addLesson(
        subjectId: _selectedSubjectId,
        source: source,
        date: dateCtrl.text.trim().isEmpty ? ctrl.today : dateCtrl.text.trim(),
        attendance: attendance,
        topicIds: topicIds.take(300).toList(),
        notes: notesCtrl.text.trim(),
      );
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

    final subjectExams = ctrl.exams
        .where((e) => e.subject == _selectedSubjectId && !e.archived)
        .toList()
      ..sort((a, b) => (a.date ?? '~').compareTo(b.date ?? '~'));
    final activeExam = subjectExams
            .where((e) => e.id == _selectedExamId)
            .firstOrNull ??
        subjectExams.firstOrNull;
    final examTopicSet = activeExam?.topicIds.toSet() ?? const <String>{};

    final subjectTopics = ctrl.topics
        .where((t) => t.subject == _selectedSubjectId && !t.archived)
        .toList();
    final topLevel = subjectTopics.where((t) => t.parent == null).toList()
      ..sort((a, b) => a.order.compareTo(b.order));

    final queryLower = _query.trim().toLowerCase();

    bool matches(StudyRecord t) {
      if (queryLower.isNotEmpty &&
          !(t.title ?? '').toLowerCase().contains(queryLower)) {
        return false;
      }
      final cov = ctrl.lessonIndex.coverageFor(t, ctrl.preferences);
      return switch (_filter) {
        'Exam' => examTopicSet.contains(t.id),
        'Revision due' => t.schedule != null &&
            t.schedule!.due.compareTo(ctrl.today) <= 0,
        'Missed' =>
          cov.school.missed.isNotEmpty || cov.tuition.missed.isNotEmpty,
        'Not started' => t.learning == 'Not started',
        'Confident' => t.learning == 'Confident',
        'Selected only' => _selectedTopicIds.contains(t.id),
        _ => true,
      };
    }

    return NotebookGridBackground(
      child: Stack(
        children: [
          Column(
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
                          Text('A/L 2028',
                              style: TrululuTypography.labelSm(context)),
                        ],
                      ),
                    ),
                    SyncBadge(
                      label: ctrl.syncLabel,
                      dotColor:
                          ctrl.mode == WorkspaceMode.cloud && !ctrl.fromCache
                              ? c.success
                              : c.warning,
                    ),
                    IconButton(
                      tooltip: 'Add topic',
                      visualDensity: VisualDensity.compact,
                      icon: Icon(Icons.add_circle_outline,
                          size: 22, color: c.primary),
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
                  padding: const EdgeInsets.fromLTRB(
                    TrululuSpacing.pageMargin,
                    TrululuSpacing.md,
                    TrululuSpacing.pageMargin,
                    200,
                  ),
                  children: [
                    // Segmented Switch: Syllabus | Journey
                    Container(
                      padding: const EdgeInsets.all(4),
                      decoration: BoxDecoration(
                        color: c.surfaceContainerHigh,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: c.outline),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Container(
                              height: 38,
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                color: c.surfaceContainerLow,
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(color: c.outline),
                              ),
                              child: Text(
                                'Syllabus',
                                style: TrululuTypography.labelLg(
                                  context,
                                  color: c.primary,
                                ),
                              ),
                            ),
                          ),
                          Expanded(
                            child: InkWell(
                              borderRadius: BorderRadius.circular(999),
                              onTap: () => setState(() => _showJourney = true),
                              child: Container(
                                height: 38,
                                alignment: Alignment.center,
                                child: Text(
                                  'Journey',
                                  style: TrululuTypography.labelLg(
                                    context,
                                    color: c.onSurfaceVariant,
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),

                    const SizedBox(height: TrululuSpacing.md),

                    // Horizontal Subject Pills
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: [
                          for (final subj in [
                            ('al-2028-subject-2', 'Physics'),
                            ('al-2028-subject-0', 'Pure Maths'),
                            ('al-2028-subject-1', 'Applied Maths'),
                            ('al-2028-subject-3', 'Chemistry'),
                          ])
                            Padding(
                              padding: const EdgeInsets.only(right: 8),
                              child: InkWell(
                                borderRadius: BorderRadius.circular(999),
                                onTap: () => setState(() {
                                  _selectedSubjectId = subj.$1;
                                  _selectedExamId = null;
                                }),
                                child: Container(
                                  height: 38,
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 14),
                                  decoration: BoxDecoration(
                                    color: _selectedSubjectId == subj.$1
                                        ? c.primary
                                        : c.surfaceContainerLow,
                                    borderRadius: BorderRadius.circular(999),
                                    border: Border.all(
                                      color: _selectedSubjectId == subj.$1
                                          ? c.primary
                                          : c.outline,
                                    ),
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      SubjectDot(
                                        color: c.subjectColor(subj.$1),
                                        size: 9,
                                      ),
                                      const SizedBox(width: 6),
                                      Text(
                                        subj.$2,
                                        style: TrululuTypography.labelSm(
                                          context,
                                          color: _selectedSubjectId == subj.$1
                                              ? c.onPrimary
                                              : c.onSurface,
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

                    // Exam Scope Bar
                    PaperCard(
                      padding: const EdgeInsets.all(TrululuSpacing.md),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: activeExam == null
                                    ? Text(
                                        'No exam scope set for ${c.subjectShortLabel(_selectedSubjectId)}',
                                        style: TrululuTypography.labelSm(
                                            context),
                                      )
                                    : DropdownButton<String>(
                                        isExpanded: true,
                                        value: activeExam.id,
                                        underline: const SizedBox.shrink(),
                                        items: subjectExams
                                            .map((e) => DropdownMenuItem(
                                                  value: e.id,
                                                  child: Text(
                                                    '${e.title} (${e.scopeStatus})',
                                                    overflow:
                                                        TextOverflow.ellipsis,
                                                  ),
                                                ))
                                            .toList(),
                                        onChanged: (v) => setState(
                                            () => _selectedExamId = v),
                                      ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Wrap(
                            spacing: 8,
                            runSpacing: 6,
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
                            ],
                          ),
                        ],
                      ),
                    ),

                    const SizedBox(height: TrululuSpacing.md),

                    // Search + Filter Chips
                    TextField(
                      onChanged: (v) => setState(() => _query = v),
                      decoration: InputDecoration(
                        hintText:
                            'Search ${c.subjectShortLabel(_selectedSubjectId)} topics...',
                        prefixIcon: Icon(Icons.search,
                            size: 18, color: c.onSurfaceVariant),
                        fillColor: c.surfaceContainerLow,
                      ),
                    ),
                    const SizedBox(height: TrululuSpacing.sm),
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: _filters.map((f) {
                          final sel = _filter == f;
                          return Padding(
                            padding: const EdgeInsets.only(right: 6),
                            child: ChoiceChip(
                              label: Text(f),
                              selected: sel,
                              onSelected: (_) => setState(() => _filter = f),
                            ),
                          );
                        }).toList(),
                      ),
                    ),

                    const SizedBox(height: TrululuSpacing.md),

                    if (topLevel.isEmpty)
                      PaperCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'No ${c.subjectShortLabel(_selectedSubjectId)} topics yet',
                              style: TrululuTypography.titleMd(context),
                            ),
                            const SizedBox(height: 6),
                            Text(
                              'Add chapters manually, import a StudyForge JSON v3 backup in Settings, or browse the NIE A/L 2028 syllabus in Journey.',
                              style: TrululuTypography.bodyMd(
                                context,
                                color: c.onSurfaceVariant,
                              ),
                            ),
                            const SizedBox(height: 12),
                            Wrap(
                              spacing: 8,
                              runSpacing: 8,
                              children: [
                                FilledButton.icon(
                                  onPressed: () => _showAddTopicDialog(context),
                                  icon: const Icon(Icons.add, size: 18),
                                  label: const Text('Add topic'),
                                ),
                                OutlinedButton(
                                  onPressed: () =>
                                      setState(() => _showJourney = true),
                                  child: const Text('Browse Journey'),
                                ),
                              ],
                            ),
                          ],
                        ),
                      )
                    else
                      for (final node in topLevel) ...[
                        _buildNodeSection(
                            context, ctrl, node, matches, examTopicSet),
                        const SizedBox(height: TrululuSpacing.md),
                      ],
                  ],
                ),
              ),
            ],
          ),

          // Floating Bulk Action Bar
          if (_selectedTopicIds.isNotEmpty)
            Positioned(
              left: TrululuSpacing.pageMargin,
              right: TrululuSpacing.pageMargin,
              bottom: 132,
              child: Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: c.onSurface,
                  borderRadius: BorderRadius.circular(TrululuSpacing.radiusLg),
                  boxShadow: [
                    BoxShadow(
                      color: c.shadowColor,
                      blurRadius: 12,
                      offset: const Offset(0, 4),
                    ),
                  ],
                ),
                child: Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: 6,
                  runSpacing: 4,
                  children: [
                    Text(
                      '${_selectedTopicIds.length} selected',
                      style: TrululuTypography.labelSm(
                        context,
                        color: c.surface,
                      ),
                    ),
                    Wrap(
                      spacing: 4,
                      children: [
                        TextButton(
                          style: TextButton.styleFrom(
                            backgroundColor: c.surface,
                            foregroundColor: c.onSurface,
                          ),
                          onPressed: () => _showLogLessonDialog(
                            context,
                            _selectedTopicIds.toList(),
                            '${_selectedTopicIds.length} topics',
                          ),
                          child: const Text('Lesson'),
                        ),
                        if (activeExam != null)
                          TextButton(
                            style: TextButton.styleFrom(
                              backgroundColor: c.primaryContainer,
                              foregroundColor: c.onPrimaryContainer,
                            ),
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
                                dateStatus: activeExam.dateStatus,
                                scopeStatus:
                                    activeExam.scopeStatus == 'unknown'
                                        ? 'tentative'
                                        : activeExam.scopeStatus,
                                topicIds: merged,
                              );
                              setState(() => _selectedTopicIds.clear());
                            },
                            child: const Text('+ Exam'),
                          ),
                        TextButton(
                          style:
                              TextButton.styleFrom(foregroundColor: c.surface),
                          onPressed: () async {
                            final selected = ctrl.topics
                                .where((t) => _selectedTopicIds.contains(t.id));
                            await ctrl.setBulkTopicLearning(
                                selected, 'Learning');
                            setState(() => _selectedTopicIds.clear());
                          },
                          child: const Text('Learning'),
                        ),
                        IconButton(
                          icon: Icon(Icons.close, size: 18, color: c.surface),
                          onPressed: () =>
                              setState(() => _selectedTopicIds.clear()),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildNodeSection(
    BuildContext context,
    WorkspaceController ctrl,
    StudyRecord chapter,
    bool Function(StudyRecord) matches,
    Set<String> examTopicSet,
  ) {
    final c = context.trululu;
    final children = (ctrl.topicIndex.children[chapter.id] ?? const [])
        .where((t) => !t.archived)
        .toList();
    if (children.isEmpty) {
      if (!matches(chapter)) return const SizedBox.shrink();
      return PaperCard(
        padding: EdgeInsets.zero,
        child: _LeafTopicRow(
          topic: chapter,
          ctrl: ctrl,
          inExam: examTopicSet.contains(chapter.id),
          selected: _selectedTopicIds.contains(chapter.id),
          onToggleSelect: () => setState(() {
            if (!_selectedTopicIds.remove(chapter.id)) {
              _selectedTopicIds.add(chapter.id);
            }
          }),
          onLogLesson: () =>
              _showLogLessonDialog(context, [chapter.id], chapter.title ?? ''),
        ),
      );
    }

    final leaves = ctrl.topicIndex.under(chapter.id);
    final readyCount = leaves
        .where(
            (l) => l.learning == 'Practicing' || l.learning == 'Confident')
        .length;
    final visibleChildren = children.where(matches).toList();
    final expanded = _expandedChapterIds.contains(chapter.id) ||
        _query.isNotEmpty ||
        _filter != 'All';

    return PaperCard(
      padding: EdgeInsets.zero,
      clip: true,
      child: Column(
        children: [
          InkWell(
            onTap: () => setState(() {
              if (!_expandedChapterIds.remove(chapter.id)) {
                _expandedChapterIds.add(chapter.id);
              }
            }),
            child: Container(
              color: c.surfaceContainer,
              padding: const EdgeInsets.symmetric(
                horizontal: TrululuSpacing.lg,
                vertical: 14,
              ),
              child: Row(
                children: [
                  Icon(
                    expanded ? Icons.expand_more : Icons.chevron_right,
                    size: 18,
                    color: c.onSurface,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      chapter.title ?? 'Chapter',
                      style: TrululuTypography.titleMd(context),
                    ),
                  ),
                  Text(
                    '$readyCount / ${leaves.length}',
                    style: TrululuTypography.monoSm(context),
                  ),
                ],
              ),
            ),
          ),
          if (expanded) ...[
            Divider(color: c.outline),
            for (var i = 0; i < visibleChildren.length; i++) ...[
              if (i > 0) Divider(color: c.outlineVariant),
              _LeafTopicRow(
                topic: visibleChildren[i],
                ctrl: ctrl,
                inExam: examTopicSet.contains(visibleChildren[i].id),
                selected: _selectedTopicIds.contains(visibleChildren[i].id),
                onToggleSelect: () => setState(() {
                  final id = visibleChildren[i].id;
                  if (!_selectedTopicIds.remove(id)) _selectedTopicIds.add(id);
                }),
                onLogLesson: () => _showLogLessonDialog(
                  context,
                  [visibleChildren[i].id],
                  visibleChildren[i].title ?? '',
                ),
              ),
            ],
          ],
        ],
      ),
    );
  }
}

class _LeafTopicRow extends StatelessWidget {
  const _LeafTopicRow({
    required this.topic,
    required this.ctrl,
    required this.inExam,
    required this.selected,
    required this.onToggleSelect,
    required this.onLogLesson,
  });

  final StudyRecord topic;
  final WorkspaceController ctrl;
  final bool inExam;
  final bool selected;
  final VoidCallback onToggleSelect;
  final VoidCallback onLogLesson;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final cov = ctrl.lessonIndex.coverageFor(topic, ctrl.preferences);
    final schoolLabel = cov.school.missed.isNotEmpty
        ? 'Missed'
        : cov.school.observations.isNotEmpty
            ? 'Covered'
            : cov.school.status == 'not-recorded'
                ? 'Not rec.'
                : 'Unknown';
    final tuitionLabel = cov.tuition.status == 'not-applicable'
        ? 'N/A'
        : cov.tuition.missed.isNotEmpty
            ? 'Missed'
            : cov.tuition.observations.isNotEmpty
                ? 'Covered'
                : 'Unknown';
    final due = topic.schedule?.due;
    final overdueDays =
        due != null ? ColomboTime.dayDistance(due, ctrl.today) : null;

    return InkWell(
      onTap: () => Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => TopicDetailScreen(topicId: topic.id),
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.all(TrululuSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Checkbox(value: selected, onChanged: (_) => onToggleSelect()),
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
                        spacing: 8,
                        runSpacing: 2,
                        children: [
                          Text(
                            'School: $schoolLabel',
                            style: TrululuTypography.labelSm(
                              context,
                              color: schoolLabel == 'Missed'
                                  ? c.error
                                  : c.onSurfaceVariant,
                            ),
                          ),
                          Text(
                            'Class: $tuitionLabel',
                            style: TrululuTypography.labelSm(
                              context,
                              color: tuitionLabel == 'Missed'
                                  ? c.error
                                  : c.onSurfaceVariant,
                            ),
                          ),
                          if (inExam)
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 6, vertical: 1),
                              decoration: BoxDecoration(
                                color: c.plannerNote,
                                borderRadius: BorderRadius.circular(4),
                              ),
                              child: Text(
                                'Exam',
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
                const SizedBox(width: 6),
                PopupMenuButton<String>(
                  initialValue: topic.learning,
                  onSelected: (state) => ctrl.setTopicLearning(topic, state),
                  itemBuilder: (_) => StudySchema.learningStates
                      .map((s) => PopupMenuItem(value: s, child: Text(s)))
                      .toList(),
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: topic.learning == 'Confident'
                          ? c.primaryContainer
                          : topic.learning == 'Not started'
                              ? Colors.transparent
                              : c.surfaceContainerHigh,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: c.outline),
                    ),
                    child: Text(
                      topic.learning,
                      style: TrululuTypography.labelSm(
                        context,
                        color: topic.learning == 'Confident'
                            ? c.onPrimaryContainer
                            : c.onSurfaceVariant,
                      ),
                    ),
                  ),
                ),
              ],
            ),
            Padding(
              padding: const EdgeInsets.only(left: 40),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      overdueDays != null && overdueDays > 0
                          ? 'Review overdue ${overdueDays}d'
                          : overdueDays == 0
                              ? 'Review due today'
                              : '',
                      style: TrululuTypography.labelSm(
                        context,
                        color: overdueDays != null && overdueDays > 0
                            ? c.error
                            : c.onSurfaceVariant,
                      ),
                    ),
                  ),
                  TextButton(
                    onPressed: () => AppShell.maybeOf(context)?.openFocus(
                      subjectId: topic.subject,
                      topicId: topic.id,
                      topicTitle: topic.title,
                    ),
                    child: Text('Start',
                        style: TrululuTypography.labelSm(context,
                            color: c.primary)),
                  ),
                  TextButton(
                    onPressed: onLogLesson,
                    child: Text('Lesson',
                        style: TrululuTypography.labelSm(context)),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
