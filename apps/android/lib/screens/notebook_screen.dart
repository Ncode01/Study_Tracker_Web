import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../data/workspace_controller.dart';
import '../models/al_logic.dart';
import '../models/record_models.dart';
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
  State<NotebookScreen> createState() => _NotebookScreenState();
}

class _NotebookScreenState extends State<NotebookScreen> {
  String _tab = 'journal'; // journal | coverage | catchup | performance | revision | papers
  String _range = '7'; // 7 | 14 | 30 | week | month
  String _subjectFilter = 'all'; // all | combined-maths | al-2028-subject-X
  int _squareUnitMins = 30; // 15 | 30 | 60
  bool _gapsOnly = false;
  String? _selectedDay;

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
    final titleCtrl = TextEditingController();
    final scoreCtrl = TextEditingController();
    final maxCtrl = TextEditingController(text: '100');
    final dateCtrl = TextEditingController(text: ctrl.today);
    var subjectId = 'al-2028-subject-2';
    var paper = 'Class weekly paper';
    String? term;

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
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
                onPressed: () => Navigator.pop(ctx, false),
                child: const Text('Cancel')),
            FilledButton(
                onPressed: () => Navigator.pop(ctx, true),
                child: const Text('Save')),
          ],
        ),
      ),
    );
    if (saved == true && context.mounted) {
      final score = double.tryParse(scoreCtrl.text.trim());
      final max = double.tryParse(maxCtrl.text.trim());
      final date = dateCtrl.text.trim().isEmpty ? ctrl.today : dateCtrl.text.trim();
      final subjName = context.trululu.subjectShortLabel(subjectId);
      final title = titleCtrl.text.trim().isEmpty
          ? [paper, ?term, subjName, date].join(' · ')
          : titleCtrl.text.trim();
      await ctrl.saveAssessment(
        subjectId: subjectId,
        title: title,
        date: date,
        paper: paper,
        term: term,
        score: (score != null && max != null && max > 0 && score <= max)
            ? score
            : null,
        maximum: (score != null && max != null && max > 0 && score <= max)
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
    final activeDay = _selectedDay ?? today;

    final filteredSessions = ctrl.sessions
        .where((s) => _matchesSubject(s.subject))
        .toList();
    final dayCount = _range == '14'
        ? 14
        : _range == '30'
            ? 30
            : 8;
    final days = List.generate(
      dayCount,
      (i) => ColomboTime.shiftDay(today, i - (dayCount - 1)),
    );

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
      final ready = leaves
          .where((l) => l.learning == 'Practicing' || l.learning == 'Confident')
          .length;
      return ready / leaves.length;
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
                            onTap: () => setState(() => _tab = tab.$1),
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

                // Global filter strip (Date range + Subject incl. Combined Maths)
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      DropdownButton<String>(
                        value: _subjectFilter,
                        underline: const SizedBox.shrink(),
                        items: const [
                          DropdownMenuItem(
                              value: 'all', child: Text('All subjects')),
                          DropdownMenuItem(
                              value: 'combined-maths',
                              child: Text('Combined Maths')),
                          DropdownMenuItem(
                              value: 'al-2028-subject-0',
                              child: Text('Pure Maths')),
                          DropdownMenuItem(
                              value: 'al-2028-subject-1',
                              child: Text('Applied Maths')),
                          DropdownMenuItem(
                              value: 'al-2028-subject-2',
                              child: Text('Physics')),
                          DropdownMenuItem(
                              value: 'al-2028-subject-3',
                              child: Text('Chemistry')),
                        ],
                        onChanged: (v) =>
                            setState(() => _subjectFilter = v ?? 'all'),
                      ),
                      if (_tab == 'journal') ...[
                        const SizedBox(width: 12),
                        DropdownButton<String>(
                        value: _range,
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
                      ],
                    ],
                  ),
                ),

                const SizedBox(height: TrululuSpacing.md),

                if (_tab == 'journal') ...[
                  PaperCard(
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
                                    ColomboTime.formatMonthYear(activeDay),
                                    style:
                                        TrululuTypography.headlineMd(context),
                                  ),
                                  Text(
                                    'Tap a day column · 1 sq = ${_squareUnitMins}m',
                                    style: TrululuTypography.labelSm(context),
                                  ),
                                ],
                              ),
                            ),
                            DropdownButton<int>(
                              value: _squareUnitMins,
                              underline: const SizedBox.shrink(),
                              items: const [
                                DropdownMenuItem(value: 15, child: Text('15m')),
                                DropdownMenuItem(value: 30, child: Text('30m')),
                                DropdownMenuItem(value: 60, child: Text('60m')),
                              ],
                              onChanged: (v) =>
                                  setState(() => _squareUnitMins = v ?? 30),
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
                                color: c.subjectPhysics, label: 'Physics'),
                            _NbLegend(
                                color: c.subjectChemistry, label: 'Chemistry'),
                          ],
                        ),
                        const SizedBox(height: 12),
                        NotebookGridBackground(
                          backgroundColor: c.plannerPaper,
                          gridStep: 18,
                          child: Container(
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              border: Border.all(color: c.outline),
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Column(
                              children: [
                                Container(
                                  height: 128,
                                  decoration: BoxDecoration(
                                    border: Border(
                                        bottom:
                                            BorderSide(color: c.onSurface)),
                                  ),
                                  child: Row(
                                    crossAxisAlignment: CrossAxisAlignment.end,
                                    children: days.map((d) {
                                      final isSelected = d == activeDay;
                                      final bySubj = AlCalculations
                                          .subjectSecondsForDay(
                                              filteredSessions, d);
                                      final combined =
                                          (bySubj['al-2028-subject-0'] ?? 0) +
                                              (bySubj['al-2028-subject-1'] ??
                                                  0);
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
                                        final count =
                                            (pair.$2 ~/ (_squareUnitMins * 60))
                                                .clamp(0, 6);
                                        for (var i = 0; i < count; i++) {
                                          squares.add(pair.$1);
                                        }
                                      }
                                      return Expanded(
                                        child: InkWell(
                                          onTap: () =>
                                              setState(() => _selectedDay = d),
                                          child: Container(
                                            margin: const EdgeInsets.symmetric(
                                                horizontal: 2, vertical: 2),
                                            padding: const EdgeInsets.symmetric(
                                                vertical: 4),
                                            decoration: BoxDecoration(
                                              color: isSelected
                                                  ? c.plannerNote
                                                  : Colors.transparent,
                                              borderRadius:
                                                  BorderRadius.circular(6),
                                              border: isSelected
                                                  ? Border.all(color: c.primary)
                                                  : null,
                                            ),
                                            child: Column(
                                              mainAxisAlignment:
                                                  MainAxisAlignment.end,
                                              children: squares.reversed
                                                  .map((col) => Padding(
                                                        padding:
                                                            const EdgeInsets
                                                                .only(top: 3),
                                                        child: StudySquare(
                                                          color: col,
                                                          size: 14,
                                                          radius: 2,
                                                        ),
                                                      ))
                                                  .toList(),
                                            ),
                                          ),
                                        ),
                                      );
                                    }).toList(),
                                  ),
                                ),
                                const SizedBox(height: 6),
                                Row(
                                  children: days.map((d) {
                                    final isSelected = d == activeDay;
                                    return Expanded(
                                      child: Text(
                                        d.substring(8, 10),
                                        textAlign: TextAlign.center,
                                        style: TrululuTypography.monoSm(
                                          context,
                                          color: isSelected
                                              ? c.primary
                                              : c.onSurfaceVariant,
                                        ),
                                      ),
                                    );
                                  }).toList(),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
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
                              onPressed: () =>
                                  AppShell.maybeOf(context)?.selectTab(2),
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
                  PaperCard(
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            baseline == null
                                ? 'Start a learning baseline from current workspace.'
                                : 'Learning baseline observed ${baseline.created.substring(0, 10)}',
                            style: TrululuTypography.labelSm(context),
                          ),
                        ),
                        if (baseline == null)
                          OutlinedButton(
                            onPressed: () => ctrl.recordLearningBaseline(),
                            child: const Text('Record baseline'),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: TrululuSpacing.md),
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text('Syllabus Coverage',
                                style: TrululuTypography.headlineMd(context)),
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
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Catch-up Queue (${catchupRows.length})',
                            style: TrululuTypography.headlineMd(context)),
                        const SizedBox(height: 8),
                        if (catchupRows.isEmpty)
                          Text(
                            'All missed school and class topics are caught up.',
                            style: TrululuTypography.bodyMd(context,
                                color: c.onSurfaceVariant),
                          )
                        else
                          for (final row in catchupRows)
                            ListTile(
                              contentPadding: EdgeInsets.zero,
                              title: Text(row.topicTitle),
                              subtitle: Text('${row.lessonTitle} · ${row.date}'),
                              trailing: TextButton(
                                onPressed: () => ctrl.addTask(
                                  title: 'Catch up: ${row.topicTitle}',
                                  subjectId: row.subjectId,
                                  topicId: row.topicId,
                                  date: ctrl.today,
                                  purpose: 'Learning',
                                ),
                                child: const Text('Send to Planner'),
                              ),
                              onTap: () => Navigator.of(context).push(
                                MaterialPageRoute<void>(
                                  builder: (_) => TopicDetailScreen(
                                      topicId: row.topicId),
                                ),
                              ),
                            ),
                      ],
                    ),
                  ),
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
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label,
              style: TrululuTypography.bodyMd(context,
                  color: emphasized ? c.onSurface : c.onSurfaceVariant)),
          Text(value,
              style: TrululuTypography.monoSm(context,
                  color: emphasized ? c.onSurface : c.onSurfaceVariant)),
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
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(label,
                style: TrululuTypography.labelSm(context, color: c.onSurface)),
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
