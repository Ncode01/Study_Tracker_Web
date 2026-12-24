import 'package:material_ui/material_ui.dart';

import '../data/workspace_controller.dart';
import '../models/al_logic.dart';
import '../models/record_models.dart';
import '../theme/paper_widgets.dart';
import '../theme/trululu_theme.dart';
import 'app_shell.dart';
import 'settings_screen.dart';

/// Screen 7: Planner — full parity with web `src/planner.tsx` and
/// `src/commitment-editor.tsx`.
class PlannerScreen extends StatefulWidget {
  const PlannerScreen({super.key});

  @override
  State<PlannerScreen> createState() => _PlannerScreenState();
}

class _PlannerScreenState extends State<PlannerScreen> {
  String _view = 'day'; // day | week | month | longterm
  String? _selectedDate;
  bool _availOpen = false;
  bool _replanOpen = false;

  static const _dayTypeLabels = {
    'school': 'School day',
    'absent': 'Absent from school',
    'holiday': 'Holiday',
    'free': 'Free day',
    'rest': 'Rest day',
    'custom': 'Custom day',
  };

  Future<void> _showConfirmAvailabilityDialog(
    BuildContext context,
    String date,
  ) async {
    final ctrl = WorkspaceScope.of(context);
    final existing = ctrl.plannerDayFor(date);
    final window = AlCalculations.studyWindowForDay(date, ctrl.preferences);
    final startCtrl = TextEditingController(
      text: ((existing?.startMinute ?? window.start) ~/ 60).toString(),
    );
    final endCtrl = TextEditingController(
      text: (((existing?.data['endMinute'] as num?)?.toInt() ?? window.end) ~/ 60)
          .toString(),
    );
    final budgetCtrl = TextEditingController(
      text: ((existing?.data['focusBudgetMinutes'] as num?)?.toInt() ??
              (ctrl.preferences.dailyTargetMinutes > 0
                  ? ctrl.preferences.dailyTargetMinutes
                  : 180))
          .toString(),
    );
    final blockCtrl = TextEditingController(
      text: ((existing?.data['blockMinutes'] as num?)?.toInt() ?? 45).toString(),
    );
    final breakCtrl = TextEditingController(
      text: ((existing?.data['breakMinutes'] as num?)?.toInt() ?? 10).toString(),
    );

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Confirm availability · $date'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: startCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Start hour'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: TextField(
                      controller: endCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'End hour'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              TextField(
                controller: budgetCtrl,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: 'Focus budget (min, 0 = rest day)',
                ),
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: blockCtrl,
                      keyboardType: TextInputType.number,
                      decoration:
                          const InputDecoration(labelText: 'Block (min)'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: TextField(
                      controller: breakCtrl,
                      keyboardType: TextInputType.number,
                      decoration:
                          const InputDecoration(labelText: 'Break (min)'),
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
              child: const Text('Confirm')),
        ],
      ),
    );
    if (saved == true && context.mounted) {
      final startH = (int.tryParse(startCtrl.text.trim()) ?? 16).clamp(0, 22);
      final endH = (int.tryParse(endCtrl.text.trim()) ?? 22).clamp(startH + 1, 24);
      final maxSpan = (endH - startH) * 60;
      final budget =
          (int.tryParse(budgetCtrl.text.trim()) ?? 180).clamp(0, maxSpan);
      final block = (int.tryParse(blockCtrl.text.trim()) ?? 45).clamp(15, 120);
      final brk = (int.tryParse(breakCtrl.text.trim()) ?? 10).clamp(0, 30);
      await ctrl.savePlannerDay(
        date: date,
        startMinute: startH * 60,
        endMinute: endH * 60,
        focusBudgetMinutes: budget,
        blockMinutes: block,
        breakMinutes: brk,
      );
    }
  }

  Future<void> _showAddStudyDialog(BuildContext context, String date) async {
    final ctrl = WorkspaceScope.of(context);
    final titleCtrl = TextEditingController();
    var subjectId = 'al-2028-subject-2';
    var startMinute = 960;
    var slotMinutes = 60;
    var purpose = 'Learning';
    var priority = 'Normal';
    var showAdvanced = false;
    var scheduledSlot = true;

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: const Text('Add study block'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: titleCtrl,
                  autofocus: true,
                  decoration: const InputDecoration(
                    labelText: 'What will you study?',
                    hintText: 'e.g. Organic mechanisms review',
                  ),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: subjectId,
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
                const SizedBox(height: 6),
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    onPressed: () =>
                        setLocal(() => showAdvanced = !showAdvanced),
                    icon: Icon(showAdvanced
                        ? Icons.expand_less
                        : Icons.expand_more),
                    label: const Text('Advanced options'),
                  ),
                ),
                if (showAdvanced) ...[
                  DropdownButtonFormField<String>(
                    initialValue: purpose,
                    decoration: const InputDecoration(labelText: 'Purpose'),
                    items: StudySchema.purposes
                        .map((p) => DropdownMenuItem(value: p, child: Text(p)))
                        .toList(),
                    onChanged: (v) => setLocal(() => purpose = v ?? 'Learning'),
                  ),
                  const SizedBox(height: 10),
                  DropdownButtonFormField<String>(
                    initialValue: priority,
                    decoration: const InputDecoration(labelText: 'Priority'),
                    items: const [
                      DropdownMenuItem(value: 'Low', child: Text('Low')),
                      DropdownMenuItem(value: 'Normal', child: Text('Normal')),
                      DropdownMenuItem(value: 'High', child: Text('High')),
                    ],
                    onChanged: (v) => setLocal(() => priority = v ?? 'Normal'),
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Reserve time slot'),
                    value: scheduledSlot,
                    onChanged: (v) => setLocal(() => scheduledSlot = v),
                  ),
                  if (scheduledSlot)
                    Row(
                      children: [
                        Expanded(
                          child: DropdownButtonFormField<int>(
                            initialValue: startMinute,
                            decoration:
                                const InputDecoration(labelText: 'Start'),
                            items: [
                              for (final m in [
                                480, 600, 720, 840, 960, 990, 1020, 1080, 1140,
                                1170, 1200, 1230, 1260
                              ])
                                DropdownMenuItem(
                                  value: m,
                                  child:
                                      Text(ColomboTime.formatMinutesOfDay(m)),
                                ),
                            ],
                            onChanged: (v) =>
                                setLocal(() => startMinute = v ?? 960),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: DropdownButtonFormField<int>(
                            initialValue: slotMinutes,
                            decoration:
                                const InputDecoration(labelText: 'Duration'),
                            items: const [
                              DropdownMenuItem(value: 30, child: Text('30m')),
                              DropdownMenuItem(value: 45, child: Text('45m')),
                              DropdownMenuItem(value: 60, child: Text('60m')),
                              DropdownMenuItem(value: 90, child: Text('90m')),
                            ],
                            onChanged: (v) =>
                                setLocal(() => slotMinutes = v ?? 60),
                          ),
                        ),
                      ],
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
              child: const Text('Schedule'),
            ),
          ],
        ),
      ),
    );
    if (saved == true && titleCtrl.text.trim().isNotEmpty && context.mounted) {
      await ctrl.addTask(
        title: titleCtrl.text.trim(),
        subjectId: subjectId,
        date: date,
        startMinute: scheduledSlot ? startMinute : null,
        slotMinutes: scheduledSlot ? slotMinutes : null,
        purpose: purpose,
        priority: priority,
      );
    }
  }

  Future<void> _showAddCommitmentDialog(
      BuildContext context, String date) async {
    final ctrl = WorkspaceScope.of(context);
    final titleCtrl = TextEditingController();
    var activity = 'tuition';
    var subject = 'al-2028-subject-2';
    var startHour = 14;
    var durMins = 90;
    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: const Text('Add recurring commitment'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: titleCtrl,
                  autofocus: true,
                  decoration: const InputDecoration(
                    labelText: 'Title',
                    hintText: 'e.g. Physics Tuition',
                  ),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: activity,
                  decoration: const InputDecoration(labelText: 'Activity'),
                  items: const [
                    DropdownMenuItem(value: 'tuition', child: Text('Tuition')),
                    DropdownMenuItem(
                        value: 'paper', child: Text('Supervised paper')),
                    DropdownMenuItem(
                        value: 'required-recording',
                        child: Text('Compulsory recording')),
                    DropdownMenuItem(
                        value: 'optional-recording',
                        child: Text('Optional recording')),
                    DropdownMenuItem(
                        value: 'personal', child: Text('Personal')),
                    DropdownMenuItem(value: 'travel', child: Text('Travel')),
                  ],
                  onChanged: (v) => setLocal(() => activity = v ?? 'tuition'),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: subject,
                  decoration: const InputDecoration(labelText: 'Subject'),
                  items: const [
                    DropdownMenuItem(
                        value: 'combined-maths',
                        child: Text('Combined Mathematics')),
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
                      setLocal(() => subject = v ?? 'al-2028-subject-2'),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: DropdownButtonFormField<int>(
                        initialValue: startHour,
                        decoration:
                            const InputDecoration(labelText: 'Start hour'),
                        items: [
                          for (var h = 6; h <= 21; h++)
                            DropdownMenuItem(
                                value: h,
                                child: Text('${h.toString().padLeft(2, '0')}:00')),
                        ],
                        onChanged: (v) => setLocal(() => startHour = v ?? 14),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: DropdownButtonFormField<int>(
                        initialValue: durMins,
                        decoration:
                            const InputDecoration(labelText: 'Duration'),
                        items: const [
                          DropdownMenuItem(value: 60, child: Text('60m')),
                          DropdownMenuItem(value: 90, child: Text('90m')),
                          DropdownMenuItem(value: 120, child: Text('120m')),
                          DropdownMenuItem(value: 180, child: Text('180m')),
                        ],
                        onChanged: (v) => setLocal(() => durMins = v ?? 90),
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
    if (saved == true && titleCtrl.text.trim().isNotEmpty && context.mounted) {
      await ctrl.saveCommitment(
        title: titleCtrl.text.trim(),
        activity: activity,
        subjectId: subject == 'combined-maths' ? null : subject,
        subjectGroup: subject == 'combined-maths' ? 'combined-maths' : null,
        fromDate: date,
        weekday: ColomboTime.weekdayOf(date),
        startMinute: startHour * 60,
        durationMinutes: durMins,
      );
    }
  }

  Future<void> _showAddMilestoneDialog(BuildContext context) async {
    final ctrl = WorkspaceScope.of(context);
    final titleCtrl = TextEditingController();
    final dateCtrl = TextEditingController(text: ctrl.today);
    final notesCtrl = TextEditingController();
    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add milestone'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: titleCtrl,
              autofocus: true,
              decoration: const InputDecoration(labelText: 'Milestone title'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: dateCtrl,
              decoration: const InputDecoration(labelText: 'Date (YYYY-MM-DD)'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: notesCtrl,
              decoration:
                  const InputDecoration(labelText: 'Notes (optional)'),
            ),
          ],
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Cancel')),
          FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Add')),
        ],
      ),
    );
    if (saved == true && titleCtrl.text.trim().isNotEmpty && context.mounted) {
      await ctrl.addMilestone(
        title: titleCtrl.text.trim(),
        date: dateCtrl.text.trim().isEmpty ? ctrl.today : dateCtrl.text.trim(),
        notes: notesCtrl.text.trim(),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final ctrl = WorkspaceScope.of(context);
    final activeDate = _selectedDate ?? ctrl.today;
    final prefs = ctrl.preferences;
    final overrideType = prefs.dayOverrides[activeDate];
    final dayType = AlCalculations.routineDayType(activeDate, prefs);
    final confirmed = ctrl.plannerDayFor(activeDate);
    final window = AlCalculations.studyWindowForDay(activeDate, prefs);
    final startMin = confirmed?.startMinute ?? window.start;
    final endMin =
        (confirmed?.data['endMinute'] as num?)?.toInt() ?? window.end;
    final budgetMin = (confirmed?.data['focusBudgetMinutes'] as num?)?.toInt();

    final dayTasks = ctrl.tasks
        .where((t) => (t.date ?? ctrl.today) == activeDate)
        .toList()
      ..sort((a, b) => (a.startMinute ?? 9999).compareTo(b.startMinute ?? 9999));

    final dayWeekday = ColomboTime.weekdayOf(activeDate);
    final recurringToday = ctrl.commitments.where((series) {
      for (final r in series.rules) {
        final from = r['from']?.toString() ?? '';
        final until = r['until']?.toString();
        final wd = (r['weekday'] as num?)?.toInt();
        if (from.compareTo(activeDate) <= 0 &&
            (until == null || until.compareTo(activeDate) >= 0) &&
            (wd == null || wd == dayWeekday)) {
          return true;
        }
      }
      return false;
    }).toList();

    final nowMinute = ColomboTime.minutesNow();
    final overdueReviews = AlCalculations.prioritizeDueReviews(
        ctrl.topics, ctrl.exams, ctrl.today);

    return NotebookGridBackground(
      backgroundColor: c.plannerPaper,
      child: Column(
        children: [
          FrostedTopBar(
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      HighlighterTitle('Planner'),
                      const SizedBox(height: 2),
                      Row(
                        children: [
                          InkWell(
                            onTap: () => setState(() => _selectedDate =
                                ColomboTime.shiftDay(activeDate, -1)),
                            child: const Icon(Icons.chevron_left, size: 18),
                          ),
                          Flexible(
                            child: Text(
                              ColomboTime.formatShortDate(activeDate),
                              overflow: TextOverflow.ellipsis,
                              style: TrululuTypography.labelSm(context),
                            ),
                          ),
                          InkWell(
                            onTap: () => setState(() => _selectedDate =
                                ColomboTime.shiftDay(activeDate, 1)),
                            child: const Icon(Icons.chevron_right, size: 18),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                SyncBadge(
                  label: ctrl.syncLabel,
                  dotColor: ctrl.mode == WorkspaceMode.cloud && !ctrl.fromCache
                      ? c.success
                      : c.warning,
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
                // View Switcher: Day | Week | Month | Long term
                PaperCard(
                  color: c.surfaceContainerHigh,
                  padding: const EdgeInsets.all(4),
                  radius: 999,
                  elevated: false,
                  child: Row(
                    children: [
                      for (final tab in [
                        ('day', 'Day'),
                        ('week', 'Week'),
                        ('month', 'Month'),
                        ('longterm', 'Long term'),
                      ])
                        Expanded(
                          child: InkWell(
                            borderRadius: BorderRadius.circular(999),
                            onTap: () => setState(() => _view = tab.$1),
                            child: Container(
                              height: 38,
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                color: _view == tab.$1
                                    ? c.surfaceContainerLow
                                    : Colors.transparent,
                                borderRadius: BorderRadius.circular(999),
                                border: _view == tab.$1
                                    ? Border.all(color: c.outline)
                                    : null,
                              ),
                              child: Text(
                                tab.$2,
                                style: TrululuTypography.labelSm(
                                  context,
                                  color: _view == tab.$1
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

                // Availability & Day Type Override Banner
                PaperCard(
                  color: c.plannerNote,
                  padding: const EdgeInsets.all(TrululuSpacing.md),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Icon(Icons.schedule, size: 18, color: c.primary),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              '${_dayTypeLabels[dayType] ?? dayType} · ${confirmed != null ? 'Confirmed' : 'Suggested'}',
                              style: TrululuTypography.titleMd(context),
                            ),
                          ),
                          TextButton(
                            onPressed: () =>
                                setState(() => _availOpen = !_availOpen),
                            child: const Text('Availability'),
                          ),
                        ],
                      ),
                      Text(
                        '${ColomboTime.formatMinutesOfDay(startMin)}–${ColomboTime.formatMinutesOfDay(endMin)}${budgetMin != null ? ' · ${budgetMin}m budget${budgetMin == 0 ? ' (Rest)' : ''}' : ''}',
                        style: TrululuTypography.monoSm(context),
                      ),
                      if (_availOpen) ...[
                        const SizedBox(height: 8),
                        Divider(color: c.outline),
                        const SizedBox(height: 6),
                        DropdownButtonFormField<String?>(
                          initialValue: overrideType,
                          decoration: const InputDecoration(
                            labelText: 'Day type override',
                          ),
                          items: [
                            const DropdownMenuItem(
                              value: null,
                              child: Text('Use routine default'),
                            ),
                            for (final entry in _dayTypeLabels.entries)
                              DropdownMenuItem(
                                value: entry.key,
                                child: Text(entry.value),
                              ),
                          ],
                          onChanged: (v) => ctrl.setDayOverride(activeDate, v),
                        ),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 8,
                          children: [
                            FilledButton(
                              onPressed: () => _showConfirmAvailabilityDialog(
                                  context, activeDate),
                              child: const Text('Confirm day'),
                            ),
                            OutlinedButton(
                              onPressed: () => _showAddCommitmentDialog(
                                  context, activeDate),
                              child: const Text('Add recurring'),
                            ),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),

                const SizedBox(height: TrululuSpacing.lg),

                if (_view == 'day') ...[
                  // Recurring commitments
                  for (final series in recurringToday) ...[
                    PaperCard(
                      color: c.plannerLavender,
                      padding: const EdgeInsets.all(TrululuSpacing.md),
                      child: Row(
                        children: [
                          SubjectDot(
                            color: c.subjectColor(
                                series.subjectGroup ?? series.subject),
                            size: 10,
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(series.title ?? 'Commitment',
                                    style: TrululuTypography.titleMd(context)),
                                Text(
                                  '${series.activity ?? 'class'} · Recurring',
                                  style: TrululuTypography.monoSm(context),
                                ),
                              ],
                            ),
                          ),
                          Icon(Icons.lock_outline,
                              size: 18, color: c.onSurfaceVariant),
                        ],
                      ),
                    ),
                    const SizedBox(height: TrululuSpacing.sm),
                  ],

                  // Current Time Marker
                  if (activeDate == ctrl.today) ...[
                    Row(
                      children: [
                        SizedBox(
                          width: 52,
                          child: Text(
                            ColomboTime.formatMinutesOfDay(nowMinute),
                            style: TrululuTypography.monoSm(context,
                                color: c.primary),
                          ),
                        ),
                        Container(
                          width: 10,
                          height: 10,
                          decoration: BoxDecoration(
                            color: c.primary,
                            shape: BoxShape.circle,
                          ),
                        ),
                        Expanded(
                          child: Container(height: 3, color: c.primary),
                        ),
                      ],
                    ),
                    const SizedBox(height: TrululuSpacing.md),
                  ],

                  // Tasks (Dashed = Planned)
                  if (dayTasks.isEmpty)
                    DashedPaperCard(
                      padding: const EdgeInsets.all(TrululuSpacing.lg),
                      child: Text(
                        'No study blocks scheduled for this date. Tap "Add study" below.',
                        style: TrululuTypography.bodyMd(context,
                            color: c.onSurfaceVariant),
                      ),
                    )
                  else
                    for (final task in dayTasks) ...[
                      DashedPaperCard(
                        dashColor: task.completed != null
                            ? c.outline
                            : c.primary,
                        padding: const EdgeInsets.all(TrululuSpacing.md),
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
                                      Wrap(
                                        spacing: 6,
                                        children: [
                                          SubjectDot(
                                            color: c.subjectColor(task.subject),
                                            size: 8,
                                          ),
                                          Text(
                                            '${task.purpose ?? 'Study'} · ${task.priority}',
                                            style: TrululuTypography.labelSm(
                                                context),
                                          ),
                                          if (task.locked)
                                            Icon(Icons.lock,
                                                size: 14, color: c.primary),
                                        ],
                                      ),
                                      const SizedBox(height: 4),
                                      Text(
                                        task.title ?? 'Study block',
                                        style: TrululuTypography.titleMd(
                                            context),
                                      ),
                                      Text(
                                        task.startMinute != null
                                            ? '${ColomboTime.formatMinutesOfDay(task.startMinute!)}–${ColomboTime.formatMinutesOfDay(task.startMinute! + (task.slotMinutes ?? 45))} · ${task.slotMinutes ?? 45}m'
                                            : 'Flexible today',
                                        style:
                                            TrululuTypography.monoSm(context),
                                      ),
                                    ],
                                  ),
                                ),
                                FilledButton(
                                  onPressed: () =>
                                      AppShell.maybeOf(context)?.openFocus(
                                    subjectId:
                                        task.subject ?? 'al-2028-subject-2',
                                    topicId: task.topic,
                                    topicTitle: task.title,
                                    taskId: task.id,
                                    purpose: task.purpose ?? 'Practicing',
                                  ),
                                  child: const Text('Start'),
                                ),
                              ],
                            ),
                            const SizedBox(height: 6),
                            Wrap(
                              spacing: 6,
                              children: [
                                TextButton(
                                  onPressed: () => ctrl.shiftTask(task, 30),
                                  child: const Text('Shift +30m'),
                                ),
                                if (task.startMinute != null)
                                  TextButton(
                                    onPressed: () => ctrl.toggleTaskLock(task),
                                    child: Text(
                                        task.locked ? 'Unlock' : 'Lock'),
                                  ),
                                TextButton(
                                  onPressed: () =>
                                      ctrl.toggleTaskCompleted(task),
                                  child: Text(task.completed != null
                                      ? 'Reopen'
                                      : 'Done'),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: TrululuSpacing.sm),
                    ],

                  if (_replanOpen) ...[
                    const SizedBox(height: TrululuSpacing.sm),
                    PaperCard(
                      color: c.primaryContainer,
                      borderColor: c.primary,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Replan preview (${overdueReviews.length} due)',
                            style: TrululuTypography.titleMd(context,
                                color: c.onPrimaryContainer),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            overdueReviews.isEmpty
                                ? 'No overdue revisions waiting to be slotted.'
                                : 'Slot "${overdueReviews.first.topic.title}" before ${ColomboTime.formatMinutesOfDay(endMin)}.',
                            style: TrululuTypography.bodyMd(context,
                                color: c.onPrimaryContainer),
                          ),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            children: [
                              if (overdueReviews.isNotEmpty)
                                FilledButton(
                                  onPressed: () async {
                                    final top = overdueReviews.first.topic;
                                    await ctrl.addTask(
                                      title: '${top.title} (Revision)',
                                      subjectId: top.subject,
                                      topicId: top.id,
                                      date: activeDate,
                                      startMinute: endMin - 45,
                                      slotMinutes: 45,
                                      purpose: 'Revising',
                                    );
                                    setState(() => _replanOpen = false);
                                  },
                                  child: const Text('Apply plan'),
                                ),
                              OutlinedButton(
                                onPressed: () =>
                                    setState(() => _replanOpen = false),
                                child: const Text('Keep current'),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],

                  const SizedBox(height: TrululuSpacing.md),
                  Row(
                    children: [
                      Expanded(
                        child: FilledButton.icon(
                          onPressed: () =>
                              _showAddStudyDialog(context, activeDate),
                          icon: const Icon(Icons.add, size: 18),
                          label: const Text('Add study'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () =>
                              setState(() => _replanOpen = !_replanOpen),
                          child: const Text('Replan preview'),
                        ),
                      ),
                    ],
                  ),
                ] else if (_view == 'week') ...[
                  _WeekView(ctrl: ctrl),
                ] else if (_view == 'month') ...[
                  _MonthView(
                    ctrl: ctrl,
                    onPickDay: (d) => setState(() {
                      _selectedDate = d;
                      _view = 'day';
                    }),
                  ),
                ] else ...[
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text('Road to A/L 2028',
                                style: TrululuTypography.headlineMd(context)),
                            TextButton.icon(
                              onPressed: () => _showAddMilestoneDialog(context),
                              icon: const Icon(Icons.add, size: 16),
                              label: const Text('Milestone'),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        if (ctrl.milestones.isEmpty)
                          Text(
                            'No personal milestones yet. Tap "+ Milestone" to add term exams or targets.',
                            style: TrululuTypography.bodyMd(context,
                                color: c.onSurfaceVariant),
                          )
                        else
                          for (final m in ctrl.milestones)
                            CheckboxListTile(
                              contentPadding: EdgeInsets.zero,
                              value: m.completed != null,
                              onChanged: (_) =>
                                  ctrl.toggleMilestoneCompleted(m),
                              title: Text(m.title ?? 'Milestone'),
                              subtitle: Text(
                                '${m.date ?? ''}${m.notes != null ? ' · ${m.notes}' : ''}',
                              ),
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
    );
  }
}

class _WeekView extends StatelessWidget {
  const _WeekView({required this.ctrl});
  final WorkspaceController ctrl;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final monday = ColomboTime.weekStart(ctrl.today);
    final weekSecs =
        AlCalculations.weekIndependentSeconds(ctrl.sessions, ctrl.today);
    return PaperCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('This week', style: TrululuTypography.headlineMd(context)),
              Text('${ColomboTime.formatDuration(weekSecs)} logged',
                  style: TrululuTypography.monoSm(context)),
            ],
          ),
          const SizedBox(height: 12),
          for (var i = 0; i < 7; i++) ...[
            if (i > 0) Divider(color: c.outlineVariant),
            Builder(builder: (_) {
              final day = ColomboTime.shiftDay(monday, i);
              final isToday = day == ctrl.today;
              final bySubj =
                  AlCalculations.subjectSecondsForDay(ctrl.sessions, day);
              final daySecs =
                  AlCalculations.secondsForDay(ctrl.sessions, day);
              final squares = <Color>[];
              for (final e in bySubj.entries) {
                for (var k = 0; k < (e.value ~/ 1800).clamp(0, 6); k++) {
                  squares.add(c.subjectColor(e.key));
                }
              }
              return Container(
                padding:
                    const EdgeInsets.symmetric(vertical: 10, horizontal: 6),
                decoration: BoxDecoration(
                  color: isToday ? c.plannerNote : Colors.transparent,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Row(
                  children: [
                    SizedBox(
                      width: 44,
                      child: Text(ColomboTime.weekdayShort(day),
                          style: TrululuTypography.labelLg(context,
                              color: isToday ? c.primary : c.onSurface)),
                    ),
                    Expanded(
                      child: Wrap(
                        spacing: 4,
                        children: squares.isEmpty
                            ? const [DashedSquare(size: 14)]
                            : squares
                                .map((col) => StudySquare(color: col, size: 14))
                                .toList(),
                      ),
                    ),
                    Text(ColomboTime.formatDuration(daySecs),
                        style: TrululuTypography.monoSm(context)),
                  ],
                ),
              );
            }),
          ],
        ],
      ),
    );
  }
}

class _MonthView extends StatelessWidget {
  const _MonthView({required this.ctrl, required this.onPickDay});
  final WorkspaceController ctrl;
  final void Function(String date) onPickDay;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final today = ctrl.today;
    final first = ColomboTime.shiftDay(ColomboTime.weekStart(today), -7);
    return PaperCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(ColomboTime.formatMonthYear(today),
              style: TrululuTypography.headlineMd(context)),
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceAround,
            children: const ['M', 'T', 'W', 'T', 'F', 'S', 'S']
                .map((d) => Text(d))
                .toList(),
          ),
          const SizedBox(height: 8),
          GridView.count(
            crossAxisCount: 7,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 6,
            crossAxisSpacing: 6,
            children: List.generate(28, (i) {
              final day = ColomboTime.shiftDay(first, i);
              final isToday = day == today;
              final hasTasks = ctrl.tasks.any((t) => t.date == day);
              final hasExam = ctrl.exams.any((e) => e.date == day);
              return InkWell(
                borderRadius: BorderRadius.circular(8),
                onTap: () => onPickDay(day),
                child: Container(
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: isToday
                        ? c.highlighter
                        : hasExam
                            ? c.plannerLavender
                            : Colors.transparent,
                    borderRadius: BorderRadius.circular(8),
                    border: hasTasks && !isToday
                        ? Border.all(color: c.outline)
                        : null,
                  ),
                  child: Text(
                    '${int.parse(day.substring(8, 10))}',
                    style: TrululuTypography.monoSm(context,
                        color: isToday ? c.onSurface : c.onSurfaceVariant),
                  ),
                ),
              );
            }),
          ),
        ],
      ),
    );
  }
}
