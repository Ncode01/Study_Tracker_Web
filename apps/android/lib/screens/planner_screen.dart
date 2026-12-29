import 'dart:async';
import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../data/class_notification_service.dart';
import '../data/workspace_controller.dart';
import '../models/al_logic.dart';
import '../models/curriculum_analytics.dart';
import '../models/record_models.dart';
import '../theme/paper_widgets.dart';
import '../theme/trululu_theme.dart';
import 'app_shell.dart';
import 'class_checkin_sheet.dart';
import 'planner_timeline.dart';
import 'settings_screen.dart';

/// Screen 7: Unified Chronological Planner with full editing, occurrence
/// overrides, conflict detection, actual focus sessions, free-gap quick
/// slotting, smart multi-task auto-plan, and Catch-up target integration.
class PlannerScreen extends StatefulWidget {
  const PlannerScreen({super.key});

  @override
  State<PlannerScreen> createState() => PlannerScreenState();
}

class PlannerScreenState extends State<PlannerScreen> {
  String _view = 'day'; // day | week | month | longterm
  String? _selectedDate;
  bool _replanOpen = false;
  bool _hideCompleted = false;
  Timer? _clockTimer;
  int _lastNowMinute = -1;

  @override
  void initState() {
    super.initState();
    _lastNowMinute = ColomboTime.minutesNow();
    _clockTimer = Timer.periodic(const Duration(seconds: 30), (_) {
      if (!mounted) return;
      final now = ColomboTime.minutesNow();
      if (now != _lastNowMinute) {
        setState(() => _lastNowMinute = now);
      }
    });
  }

  @override
  void dispose() {
    _clockTimer?.cancel();
    super.dispose();
  }

  /// Allows other tabs (Today, Notebook) to jump straight to a date in Day view.
  void jumpToDate(String date) {
    setState(() {
      _selectedDate = date;
      _view = 'day';
    });
  }

  Future<void> _showPlannerOptionsSheet(
    BuildContext context,
    WorkspaceController ctrl,
    String activeDate,
  ) async {
    final c = context.trululu;
    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      useSafeArea: true,
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Planner options', style: TrululuTypography.headlineMd(ctx)),
            const SizedBox(height: 10),
            ListTile(
              shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12)),
              leading: Icon(Icons.schedule_rounded, color: c.primary),
              title: const Text('Confirm study hours'),
              subtitle: const Text('Set your available window and focus budget'),
              onTap: () {
                safePop(ctx);
                _showConfirmAvailabilityDialog(context, activeDate);
              },
            ),
            ListTile(
              shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12)),
              leading: Icon(Icons.event_repeat_rounded, color: c.primary),
              title: const Text('Add weekly class'),
              onTap: () {
                safePop(ctx);
                _showAddCommitmentDialog(context, activeDate);
              },
            ),
            if (!ctrl.fixedScheduleLoaded)
              ListTile(
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12)),
                leading: Icon(Icons.download_rounded, color: c.primary),
                title: const Text('Load fixed weekly schedule'),
                onTap: () async {
                  safePop(ctx);
                  await ClassNotificationService.instance.requestPermission();
                  final added = await ctrl.loadFixedWeeklySchedule();
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(
                          added == 0
                              ? 'Weekly schedule already loaded.'
                              : 'Loaded $added fixed weekly class(es).',
                        ),
                      ),
                    );
                  }
                },
              ),
            SwitchListTile(
              shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12)),
              secondary: Icon(Icons.visibility_off_outlined, color: c.primary),
              title: const Text('Hide completed items'),
              value: _hideCompleted,
              onChanged: (v) {
                setState(() => _hideCompleted = v);
                safePop(ctx);
              },
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _showRescheduleSheet(
    BuildContext context,
    WorkspaceController ctrl,
    StudyRecord task,
    String activeDate,
    int nowMinute,
    List<({int start, int end})> freeGaps,
  ) async {
    final c = context.trululu;
    final dur = task.slotMinutes ?? 45;
    final nextGap = freeGaps
        .where((g) =>
            (activeDate != ctrl.today || g.end > nowMinute + dur) &&
            (g.end - math.max(g.start, activeDate == ctrl.today ? ((nowMinute + 14) ~/ 15) * 15 : g.start)) >= dur)
        .map((g) => activeDate == ctrl.today
            ? math.max(g.start, ((nowMinute + 14) ~/ 15) * 15)
            : g.start)
        .firstOrNull;
    final tomorrow = ColomboTime.shiftDay(activeDate, 1);

    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      useSafeArea: true,
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Reschedule', style: TrululuTypography.headlineMd(ctx)),
            const SizedBox(height: 2),
            Text(
              task.title ?? 'Study block',
              style: TrululuTypography.labelSm(ctx),
            ),
            const SizedBox(height: 12),
            if (nextGap != null)
              ListTile(
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12)),
                leading: Icon(Icons.bolt_rounded, color: c.primary),
                title: Text(
                  'Next free slot today (${ColomboTime.formatMinutesOfDay(nextGap)})',
                ),
                subtitle: Text('${dur}m block'),
                onTap: () async {
                  safePop(ctx);
                  await ctrl.updateTask(
                    task,
                    title: task.title ?? 'Study block',
                    subjectId: task.subject,
                    date: activeDate,
                    startMinute: nextGap,
                    slotMinutes: dur,
                  );
                },
              ),
            ListTile(
              shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12)),
              leading: Icon(Icons.wb_sunny_outlined, color: c.primary),
              title: Text(
                'Move to tomorrow (${ColomboTime.formatDayMonth(tomorrow)})',
              ),
              subtitle: task.startMinute != null
                  ? Text('Same time · ${ColomboTime.formatMinutesOfDay(task.startMinute!)}')
                  : const Text('Flexible'),
              onTap: () async {
                safePop(ctx);
                await ctrl.updateTask(
                  task,
                  title: task.title ?? 'Study block',
                  subjectId: task.subject,
                  date: tomorrow,
                  startMinute: task.startMinute,
                  slotMinutes: dur,
                );
              },
            ),
            ListTile(
              shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12)),
              leading: Icon(Icons.edit_calendar_outlined, color: c.primary),
              title: const Text('Pick custom date & time'),
              onTap: () {
                safePop(ctx);
                _showStudyTaskDialog(
                  context,
                  defaultDate: activeDate,
                  existing: task,
                );
              },
            ),
          ],
        ),
      ),
    );
  }

  static const _weekdayNames = [
    '',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
  ];

  String _shiftMonth(String dayKey, int deltaMonths) {
    final p = dayKey.split('-').map(int.parse).toList();
    final dt = DateTime.utc(p[0], p[1] + deltaMonths, 1);
    return '${dt.year.toString().padLeft(4, '0')}-${dt.month.toString().padLeft(2, '0')}-01';
  }

  Future<void> _pickHeaderDate(BuildContext context, String current) async {
    final parts = current.split('-').map(int.parse).toList();
    final initial = DateTime(parts[0], parts[1], parts[2]);
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(2024, 1, 1),
      lastDate: DateTime(2030, 12, 31),
    );
    if (picked == null || !mounted) return;
    final key =
        '${picked.year.toString().padLeft(4, '0')}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}';
    setState(() => _selectedDate = key);
  }

  Future<void> _confirmDeleteItem(
    BuildContext context, {
    required String id,
    required String kindLabel,
    required String title,
  }) async {
    final ctrl = WorkspaceScope.of(context);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Delete $kindLabel?'),
        content: Text('Remove "$title" from your Planner?'),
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
    if (ok == true && context.mounted) {
      await ctrl.deleteRecord(id);
    }
  }

  List<({int start, int end, String title})> _busySlotsForDate(
    WorkspaceController ctrl,
    String date, {
    String? excludeTaskId,
  }) {
    final out = <({int start, int end, String title})>[];
    final wd = ColomboTime.weekdayOf(date);
    final prefs = ctrl.preferences;
    final dayType = AlCalculations.routineDayType(date, prefs);
    final routine = prefs.personalRoutine ?? PersonalRoutine.defaults;

    if (dayType == 'school') {
      out.add((
        start: routine.leaveMinute,
        end: routine.returnMinute,
        title: 'School',
      ));
    }

    for (final series in ctrl.commitments) {
      if (series.archived) continue;
      final occ = ctrl.occurrenceFor(series.id, date);
      if (occ?.data['cancelled'] == true) continue;
      for (final r in series.rules) {
        final from = r['from']?.toString() ?? '';
        final until = r['until']?.toString();
        final rw = (r['weekday'] as num?)?.toInt();
        final sm = (r['startMinute'] as num?)?.toInt();
        final dur = (r['durationMinutes'] as num?)?.toInt() ?? 120;
        if (from.compareTo(date) <= 0 &&
            (until == null || until.compareTo(date) >= 0) &&
            (rw == null || rw == wd) &&
            sm != null) {
          out.add((
            start: sm,
            end: sm + dur,
            title: series.title ?? 'Class',
          ));
          break;
        }
      }
    }

    for (final b in ctrl.blocks) {
      if ((b.date ?? ctrl.today) != date || b.completed != null) continue;
      final sm = b.startMinute;
      if (sm == null) continue;
      final dur = (b.data['durationMinutes'] as num?)?.toInt() ?? 60;
      out.add((start: sm, end: sm + dur, title: b.title ?? 'Block'));
    }

    for (final t in ctrl.tasks) {
      if (t.id == excludeTaskId) continue;
      if ((t.date ?? ctrl.today) != date || t.completed != null) continue;
      final sm = t.startMinute;
      if (sm == null) continue;
      out.add((
        start: sm,
        end: sm + (t.slotMinutes ?? 45),
        title: t.title ?? 'Study task',
      ));
    }

    out.sort((a, b) => a.start.compareTo(b.start));
    return out;
  }

  List<({int start, int end})> _computeFreeGaps({
    required int windowStart,
    required int windowEnd,
    required List<({int start, int end, String title})> busy,
    int minGap = 25,
  }) {
    final gaps = <({int start, int end})>[];
    var cursor = windowStart;
    final sorted = [...busy]..sort((a, b) => a.start.compareTo(b.start));
    for (final s in sorted) {
      if (s.end <= cursor) continue;
      if (s.start >= windowEnd) break;
      if (s.start - cursor >= minGap) {
        gaps.add((start: cursor, end: s.start));
      }
      if (s.end > cursor) cursor = s.end;
    }
    if (windowEnd - cursor >= minGap) {
      gaps.add((start: cursor, end: windowEnd));
    }
    return gaps;
  }

  /// Generates a smart multi-task auto-plan filling real open gaps inside the
  /// day's window, respecting remaining budget and break minutes.
  List<
      ({
        String title,
        String subjectId,
        String? topicId,
        String purpose,
        int startMinute,
        int slotMinutes,
        String reason,
        StudyRecord? existingTask,
      })> _buildAutoPlan(
    WorkspaceController ctrl,
    String date,
    int windowStart,
    int windowEnd,
    int budgetMinutes,
    int blockMinutes,
    int breakMinutes,
  ) {
    final busy = _busySlotsForDate(ctrl, date);
    final gaps = _computeFreeGaps(
      windowStart: windowStart,
      windowEnd: windowEnd,
      busy: busy,
      minGap: 25,
    );
    if (gaps.isEmpty) return const [];

    final loggedMins = AlCalculations.secondsForDay(ctrl.sessions, date) ~/ 60;
    final existingPlanned = ctrl.tasks
        .where((t) =>
            (t.date ?? ctrl.today) == date &&
            t.completed == null &&
            t.startMinute != null)
        .fold<int>(0, (s, t) => s + (t.slotMinutes ?? 45));
    var remainingBudget =
        math.max(0, budgetMinutes - loggedMins - existingPlanned);
    if (remainingBudget < 20) return const [];

    final candidates = <({
      String title,
      String subjectId,
      String? topicId,
      String purpose,
      int duration,
      String reason,
      StudyRecord? existingTask,
    })>[];
    final seenTopicIds = <String>{};

    // 1. Unscheduled flexible tasks already added for this date
    for (final t in ctrl.tasks) {
      if ((t.date ?? ctrl.today) != date ||
          t.completed != null ||
          t.startMinute != null) {
        continue;
      }
      if (t.topic != null) seenTopicIds.add(t.topic!);
      candidates.add((
        title: t.title ?? 'Study block',
        subjectId: t.subject ?? 'al-2028-subject-2',
        topicId: t.topic,
        purpose: t.purpose ?? 'Learning',
        duration: (t.slotMinutes ?? blockMinutes).clamp(25, 90),
        reason: 'Flexible task',
        existingTask: t,
      ));
    }

    // 2. Due spaced revisions prioritized by confirmed exam
    final due = AlCalculations.prioritizeDueReviews(
      ctrl.topics,
      ctrl.exams,
      date,
    );
    for (final rev in due.take(4)) {
      if (seenTopicIds.contains(rev.topic.id)) continue;
      seenTopicIds.add(rev.topic.id);
      candidates.add((
        title: '${rev.topic.title ?? 'Topic'} (Revision)',
        subjectId: rev.topic.subject ?? 'al-2028-subject-2',
        topicId: rev.topic.id,
        purpose: 'Revising',
        duration: 30,
        reason: rev.reason ?? 'Due revision',
        existingTask: null,
      ));
    }

    // 3. Highest-period-weight unready taught topics (catch-up debt)
    final debtTopics = <({StudyRecord topic, double periods})>[];
    for (final t in ctrl.topicIndex.leaves) {
      if (t.archived || seenTopicIds.contains(t.id)) continue;
      if (t.learning == 'Practicing' || t.learning == 'Confident') continue;
      final cov = ctrl.lessonIndex.coverageFor(t, ctrl.preferences);
      if (cov.school.observations.isEmpty && cov.tuition.observations.isEmpty) {
        continue;
      }
      final alloc = CurriculumPeriods.forTopic(t, ctrl.topicIndex, ctrl.catalog);
      debtTopics.add((topic: t, periods: alloc.periods));
    }
    debtTopics.sort((a, b) => b.periods.compareTo(a.periods));
    for (final item in debtTopics.take(3)) {
      seenTopicIds.add(item.topic.id);
      candidates.add((
        title: 'Catch up: ${item.topic.title ?? 'Topic'}',
        subjectId: item.topic.subject ?? 'al-2028-subject-2',
        topicId: item.topic.id,
        purpose: 'Learning',
        duration: blockMinutes.clamp(30, 90),
        reason: 'Catch-up (${item.periods.toStringAsFixed(item.periods == item.periods.roundToDouble() ? 0 : 1)}p)',
        existingTask: null,
      ));
    }

    final placed = <({
      String title,
      String subjectId,
      String? topicId,
      String purpose,
      int startMinute,
      int slotMinutes,
      String reason,
      StudyRecord? existingTask,
    })>[];

    var gapIdx = 0;
    var cursor = gaps[0].start;
    for (final cand in candidates) {
      if (remainingBudget < 25) break;
      final dur = math.min(cand.duration, remainingBudget);
      while (gapIdx < gaps.length) {
        final g = gaps[gapIdx];
        if (cursor < g.start) cursor = g.start;
        if (g.end - cursor >= dur) {
          placed.add((
            title: cand.title,
            subjectId: cand.subjectId,
            topicId: cand.topicId,
            purpose: cand.purpose,
            startMinute: cursor,
            slotMinutes: dur,
            reason: cand.reason,
            existingTask: cand.existingTask,
          ));
          cursor += dur + breakMinutes;
          remainingBudget -= dur;
          break;
        }
        gapIdx++;
        if (gapIdx < gaps.length) cursor = gaps[gapIdx].start;
      }
      if (gapIdx >= gaps.length) break;
    }
    return placed;
  }

  Future<void> _showConfirmAvailabilityDialog(
    BuildContext context,
    String date,
  ) async {
    final ctrl = WorkspaceScope.of(context);
    final existing = ctrl.plannerDayFor(date);
    final window = AlCalculations.studyWindowForDay(date, ctrl.preferences);
    var startMin = existing?.startMinute ?? window.start;
    var endMin = (existing?.data['endMinute'] as num?)?.toInt() ?? window.end;
    final result = await showManagedDialog<({int budget, int block, int brk})>(
      context: context,
      builder: (ctx, scope) {
        final budgetCtrl = scope.controller(
          'budget',
          text: ((existing?.data['focusBudgetMinutes'] as num?)?.toInt() ??
                  (ctrl.preferences.dailyTargetMinutes > 0
                      ? ctrl.preferences.dailyTargetMinutes
                      : 180))
              .toString(),
        );
        final blockCtrl = scope.controller(
          'block',
          text: ((existing?.data['blockMinutes'] as num?)?.toInt() ?? 45)
              .toString(),
        );
        final breakCtrl = scope.controller(
          'break',
          text: ((existing?.data['breakMinutes'] as num?)?.toInt() ?? 10)
              .toString(),
        );
        return StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: Text('Confirm availability · $date'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () async {
                          final p = await showTimePicker(
                            context: ctx,
                            initialTime: TimeOfDay(
                              hour: startMin ~/ 60,
                              minute: startMin % 60,
                            ),
                          );
                          if (p != null) {
                            setLocal(() => startMin = p.hour * 60 + p.minute);
                          }
                        },
                        child: Text(
                            'Start ${ColomboTime.formatMinutesOfDay(startMin)}'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () async {
                          final p = await showTimePicker(
                            context: ctx,
                            initialTime: TimeOfDay(
                              hour: (endMin ~/ 60).clamp(0, 23),
                              minute: endMin % 60,
                            ),
                          );
                          if (p != null) {
                            setLocal(() => endMin = p.hour * 60 + p.minute);
                          }
                        },
                        child: Text(
                            'End ${ColomboTime.formatMinutesOfDay(endMin)}'),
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
              onPressed: () => safePop(ctx),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () {
                final safeStart = startMin.clamp(0, 23 * 60 + 30);
                final safeEnd = endMin.clamp(safeStart + 30, 1440);
                final maxSpan = safeEnd - safeStart;
                safePop(ctx, (
                  budget: (int.tryParse(budgetCtrl.text.trim()) ?? 180)
                      .clamp(0, maxSpan),
                  block: (int.tryParse(blockCtrl.text.trim()) ?? 45)
                      .clamp(15, 120),
                  brk: (int.tryParse(breakCtrl.text.trim()) ?? 10).clamp(0, 30),
                ));
              },
              child: const Text('Confirm'),
            ),
          ],
        ),
        );
      },
    );
    if (result != null && context.mounted) {
      final safeStart = startMin.clamp(0, 23 * 60 + 30);
      final safeEnd = endMin.clamp(safeStart + 30, 1440);
      await ctrl.savePlannerDay(
        date: date,
        startMinute: safeStart,
        endMinute: safeEnd,
        focusBudgetMinutes: result.budget,
        blockMinutes: result.block,
        breakMinutes: result.brk,
      );
    }
  }

  /// Unified Add / Edit Study Task dialog with real TimeOfDay picker,
  /// syllabus topic picker (with NIE period estimate), date picker, and
  /// live overlap conflict warning.
  Future<void> _showStudyTaskDialog(
    BuildContext context, {
    required String defaultDate,
    StudyRecord? existing,
    int? prefillStartMinute,
    int? prefillDuration,
  }) async {
    final ctrl = WorkspaceScope.of(context);
    var subjectId = existing?.subject ?? 'al-2028-subject-2';
    String? topicId = existing?.topic;
    var taskDate = existing?.date ?? defaultDate;
    var startMinute = existing?.startMinute ?? prefillStartMinute ?? 16 * 60;
    var slotMinutes = existing?.slotMinutes ?? prefillDuration ?? 60;
    var purpose = existing?.purpose ?? 'Learning';
    var priority = existing?.priority ?? 'Normal';
    var scheduledSlot = existing != null ? existing.startMinute != null : true;
    var locked = existing?.locked ?? false;
    final result = await showManagedDialog<({bool delete, String title})>(
      context: context,
      builder: (ctx, scope) {
        final titleCtrl =
            scope.controller('title', text: existing?.title ?? '');
        return StatefulBuilder(
        builder: (ctx, setLocal) {
          final leaves = ctrl.topicIndex.leaves
              .where((t) => t.subject == subjectId && !t.archived)
              .toList();
          if (topicId != null && !leaves.any((t) => t.id == topicId)) {
            topicId = null;
          }

          String? conflictTitle;
          if (scheduledSlot) {
            final end = startMinute + slotMinutes;
            for (final s in _busySlotsForDate(
              ctrl,
              taskDate,
              excludeTaskId: existing?.id,
            )) {
              if (startMinute < s.end && s.start < end) {
                conflictTitle = s.title;
                break;
              }
            }
          }

          return AlertDialog(
            title: Text(existing == null ? 'Add study block' : 'Edit study block'),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  TextField(
                    controller: titleCtrl,
                    autofocus: existing == null,
                    decoration: const InputDecoration(
                      labelText: 'What will you study?',
                      hintText: 'e.g. Organic mechanisms review',
                    ),
                  ),
                  const SizedBox(height: 10),
                  DropdownButtonFormField<String>(
                    initialValue: subjectId,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Subject'),
                    items: [
                      for (final s in ctrl.plannableSubjects(
                        taskDate,
                        includeSubjectId: subjectId,
                      ))
                        DropdownMenuItem(
                          value: s.id,
                          child: Text(
                            StudySchema.isTemporarySubjectId(s.id)
                                ? '${s.title ?? 'AI Olympiad'} (until 24 Jan)'
                                : ctx.trululu.subjectShortLabel(s.id),
                          ),
                        ),
                    ],
                    onChanged: (v) => setLocal(() {
                      subjectId = v ?? 'al-2028-subject-2';
                      topicId = null;
                    }),
                  ),
                  if (!StudySchema.isTemporarySubjectId(subjectId)) ...[
                    const SizedBox(height: 10),
                    DropdownButtonFormField<String?>(
                      initialValue: topicId,
                      isExpanded: true,
                      decoration: const InputDecoration(
                        labelText: 'Link syllabus topic (optional)',
                      ),
                      items: [
                        const DropdownMenuItem(
                          value: null,
                          child: Text('None (general study)'),
                        ),
                        for (final t in leaves)
                          DropdownMenuItem(
                            value: t.id,
                            child: Text(
                              t.title ?? 'Topic',
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                      ],
                      onChanged: (v) => setLocal(() {
                        topicId = v;
                        if (v != null) {
                          final picked = ctrl.topicIndex.byId[v];
                          if (picked != null && titleCtrl.text.trim().isEmpty) {
                            titleCtrl.text = picked.title ?? '';
                          }
                          if (picked != null) {
                            final alloc = CurriculumPeriods.forTopic(
                              picked,
                              ctrl.topicIndex,
                              ctrl.catalog,
                            );
                            final estMins =
                                (alloc.periods * 45).round().clamp(30, 120);
                            slotMinutes = estMins;
                          }
                        }
                      }),
                    ),
                  ],
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      if (!StudySchema.isTemporarySubjectId(subjectId)) ...[
                        Expanded(
                          child: DropdownButtonFormField<String>(
                            initialValue: purpose,
                            isExpanded: true,
                            decoration:
                                const InputDecoration(labelText: 'Purpose'),
                            items: StudySchema.purposes
                                .map((p) =>
                                    DropdownMenuItem(value: p, child: Text(p)))
                                .toList(),
                            onChanged: (v) =>
                                setLocal(() => purpose = v ?? 'Learning'),
                          ),
                        ),
                        const SizedBox(width: 8),
                      ],
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          initialValue: priority,
                          isExpanded: true,
                          decoration:
                              const InputDecoration(labelText: 'Priority'),
                          items: const [
                            DropdownMenuItem(value: 'Low', child: Text('Low')),
                            DropdownMenuItem(
                                value: 'Normal', child: Text('Normal')),
                            DropdownMenuItem(
                                value: 'High', child: Text('High')),
                          ],
                          onChanged: (v) =>
                              setLocal(() => priority = v ?? 'Normal'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton.icon(
                    onPressed: () async {
                      final parts = taskDate.split('-').map(int.parse).toList();
                      final p = await showDatePicker(
                        context: ctx,
                        initialDate: DateTime(parts[0], parts[1], parts[2]),
                        firstDate: DateTime(2024, 1, 1),
                        lastDate: DateTime(2030, 12, 31),
                      );
                      if (p != null) {
                        setLocal(() {
                          taskDate =
                              '${p.year.toString().padLeft(4, '0')}-${p.month.toString().padLeft(2, '0')}-${p.day.toString().padLeft(2, '0')}';
                        });
                      }
                    },
                    icon: const Icon(Icons.calendar_today, size: 15),
                    label: Text('Date: $taskDate'),
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Reserve time slot'),
                    value: scheduledSlot,
                    onChanged: (v) => setLocal(() => scheduledSlot = v),
                  ),
                  if (scheduledSlot) ...[
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: () async {
                              final p = await showTimePicker(
                                context: ctx,
                                initialTime: TimeOfDay(
                                  hour: startMinute ~/ 60,
                                  minute: startMinute % 60,
                                ),
                              );
                              if (p != null) {
                                setLocal(() =>
                                    startMinute = p.hour * 60 + p.minute);
                              }
                            },
                            icon: const Icon(Icons.schedule, size: 15),
                            label: Text(
                              ColomboTime.formatMinutesOfDay(startMinute),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: DropdownButtonFormField<int>(
                            initialValue: [30, 45, 60, 90, 120]
                                    .contains(slotMinutes)
                                ? slotMinutes
                                : 60,
                            isExpanded: true,
                            decoration:
                                const InputDecoration(labelText: 'Length'),
                            items: const [
                              DropdownMenuItem(value: 30, child: Text('30m')),
                              DropdownMenuItem(value: 45, child: Text('45m')),
                              DropdownMenuItem(value: 60, child: Text('60m')),
                              DropdownMenuItem(value: 90, child: Text('90m')),
                              DropdownMenuItem(value: 120, child: Text('120m')),
                            ],
                            onChanged: (v) =>
                                setLocal(() => slotMinutes = v ?? 60),
                          ),
                        ),
                      ],
                    ),
                    if (conflictTitle != null) ...[
                      const SizedBox(height: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 6,
                        ),
                        decoration: BoxDecoration(
                          color: ctx.trululu.error.withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          'Overlaps "$conflictTitle" — pick another time if unintentional.',
                          style: TrululuTypography.labelSm(
                            ctx,
                            color: ctx.trululu.error,
                          ),
                        ),
                      ),
                    ],
                    CheckboxListTile(
                      contentPadding: EdgeInsets.zero,
                      controlAffinity: ListTileControlAffinity.leading,
                      value: locked,
                      onChanged: (v) => setLocal(() => locked = v == true),
                      title: const Text('Lock time slot'),
                    ),
                  ],
                  if (existing != null) ...[
                    const Divider(),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: TextButton.icon(
                        style: TextButton.styleFrom(
                          foregroundColor: ctx.trululu.error,
                        ),
                        onPressed: () {
                          safePop(ctx, (delete: true, title: ''));
                        },
                        icon: const Icon(Icons.delete_outline, size: 17),
                        label: const Text('Delete study block'),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => safePop(ctx),
                child: const Text('Cancel'),
              ),
              FilledButton(
                onPressed: () =>
                    safePop(ctx, (delete: false, title: titleCtrl.text.trim())),
                child: Text(existing == null ? 'Schedule' : 'Save'),
              ),
            ],
          );
        },
        );
      },
    );

    if (result != null && context.mounted) {
      if (result.delete && existing != null) {
        await ctrl.deleteRecord(existing.id);
      } else if (result.title.isNotEmpty) {
        if (existing != null) {
          final isTemp = StudySchema.isTemporarySubjectId(subjectId);
          await ctrl.updateTask(
            existing,
            title: result.title,
            subjectId: subjectId,
            topicId: isTemp ? null : topicId,
            date: taskDate,
            startMinute: scheduledSlot ? startMinute : null,
            slotMinutes: scheduledSlot ? slotMinutes : null,
            purpose: isTemp ? null : purpose,
            priority: priority,
            locked: scheduledSlot ? locked : false,
          );
        } else {
          final isTemp = StudySchema.isTemporarySubjectId(subjectId);
          await ctrl.addTask(
            title: result.title,
            subjectId: subjectId,
            topicId: isTemp ? null : topicId,
            date: taskDate,
            startMinute: scheduledSlot ? startMinute : null,
            slotMinutes: scheduledSlot ? slotMinutes : null,
            purpose: isTemp ? null : purpose,
            priority: priority,
          );
        }
      }
    }
  }

  Future<void> _showAddCommitmentDialog(
      BuildContext context, String date) async {
    final ctrl = WorkspaceScope.of(context);
    var activity = 'tuition';
    var subject = 'al-2028-subject-2';
    var weekday = ColomboTime.weekdayOf(date);
    var startMinute = 15 * 60;
    var durMins = 120;
    final savedTitle = await showManagedDialog<String>(
      context: context,
      builder: (ctx, scope) {
        final titleCtrl = scope.controller('title');
        return StatefulBuilder(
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
                  isExpanded: true,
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
                  isExpanded: true,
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
                DropdownButtonFormField<int>(
                  initialValue: weekday,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Day of week'),
                  items: [
                    for (var wd = 1; wd <= 7; wd++)
                      DropdownMenuItem(
                        value: wd,
                        child: Text(_weekdayNames[wd]),
                      ),
                  ],
                  onChanged: (v) => setLocal(() => weekday = v ?? weekday),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Start: ${ColomboTime.formatMinutesOfDay(startMinute)}',
                      ),
                    ),
                    TextButton(
                      onPressed: () async {
                        final picked = await showTimePicker(
                          context: ctx,
                          initialTime: TimeOfDay(
                            hour: startMinute ~/ 60,
                            minute: startMinute % 60,
                          ),
                        );
                        if (picked != null) {
                          setLocal(() =>
                              startMinute = picked.hour * 60 + picked.minute);
                        }
                      },
                      child: const Text('Change'),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                DropdownButtonFormField<int>(
                  initialValue: durMins,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Duration'),
                  items: const [
                    DropdownMenuItem(value: 60, child: Text('1 hour')),
                    DropdownMenuItem(value: 90, child: Text('1.5 hours')),
                    DropdownMenuItem(value: 120, child: Text('2 hours')),
                    DropdownMenuItem(value: 150, child: Text('2.5 hours')),
                    DropdownMenuItem(value: 180, child: Text('3 hours')),
                    DropdownMenuItem(value: 240, child: Text('4 hours')),
                  ],
                  onChanged: (v) => setLocal(() => durMins = v ?? 120),
                ),
                if (activity == 'tuition' ||
                    activity == 'required-recording') ...[
                  const SizedBox(height: 8),
                  Text(
                    'Reminder fires 30 minutes before start (Sri Lanka time).',
                    style: TrululuTypography.labelSm(context),
                  ),
                ],
              ],
            ),
          ),
          actions: [
            TextButton(
                onPressed: () => safePop(ctx),
                child: const Text('Cancel')),
            FilledButton(
                onPressed: () => safePop(ctx, titleCtrl.text.trim()),
                child: const Text('Save')),
          ],
        ),
        );
      },
    );
    if (savedTitle != null && savedTitle.isNotEmpty && context.mounted) {
      if (activity == 'tuition' || activity == 'required-recording') {
        await ClassNotificationService.instance.requestPermission();
      }
      await ctrl.saveCommitment(
        title: savedTitle,
        activity: activity,
        subjectId: subject == 'combined-maths' ? null : subject,
        subjectGroup: subject == 'combined-maths' ? 'combined-maths' : null,
        fromDate: ColomboTime.weekStart(date),
        weekday: weekday,
        startMinute: startMinute,
        durationMinutes: durMins,
        createdFromApp: true,
      );
    }
  }

  Future<void> _showMilestoneDialog(
    BuildContext context, {
    StudyRecord? existing,
  }) async {
    final ctrl = WorkspaceScope.of(context);
    var date = existing?.date ?? ctrl.today;
    final result =
        await showManagedDialog<({bool delete, String title, String notes})>(
      context: context,
      builder: (ctx, scope) {
        final titleCtrl =
            scope.controller('title', text: existing?.title ?? '');
        final notesCtrl =
            scope.controller('notes', text: existing?.notes ?? '');
        return StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: Text(existing == null ? 'Add milestone' : 'Edit milestone'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: titleCtrl,
                autofocus: existing == null,
                decoration:
                    const InputDecoration(labelText: 'Milestone title'),
              ),
              const SizedBox(height: 10),
              OutlinedButton.icon(
                onPressed: () async {
                  final parts = date.split('-').map(int.parse).toList();
                  final p = await showDatePicker(
                    context: ctx,
                    initialDate: DateTime(parts[0], parts[1], parts[2]),
                    firstDate: DateTime(2024, 1, 1),
                    lastDate: DateTime(2030, 12, 31),
                  );
                  if (p != null) {
                    setLocal(() {
                      date =
                          '${p.year.toString().padLeft(4, '0')}-${p.month.toString().padLeft(2, '0')}-${p.day.toString().padLeft(2, '0')}';
                    });
                  }
                },
                icon: const Icon(Icons.calendar_today, size: 15),
                label: Text('Date: $date'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: notesCtrl,
                maxLines: 2,
                decoration:
                    const InputDecoration(labelText: 'Notes (optional)'),
              ),
              if (existing != null) ...[
                const Divider(),
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    style: TextButton.styleFrom(
                        foregroundColor: ctx.trululu.error),
                    onPressed: () {
                      safePop(ctx, (delete: true, title: '', notes: ''));
                    },
                    icon: const Icon(Icons.delete_outline, size: 17),
                    label: const Text('Delete milestone'),
                  ),
                ),
              ],
            ],
          ),
          actions: [
            TextButton(
                onPressed: () => safePop(ctx),
                child: const Text('Cancel')),
            FilledButton(
                onPressed: () => safePop(ctx, (
                      delete: false,
                      title: titleCtrl.text.trim(),
                      notes: notesCtrl.text.trim(),
                    )),
                child: Text(existing == null ? 'Add' : 'Save')),
          ],
        ),
        );
      },
    );
    if (result != null && context.mounted) {
      if (result.delete && existing != null) {
        await ctrl.deleteRecord(existing.id);
      } else if (result.title.isNotEmpty) {
        if (existing != null) {
          await ctrl.updateMilestone(
            existing,
            title: result.title,
            date: date,
            notes: result.notes,
          );
        } else {
          await ctrl.addMilestone(
            title: result.title,
            date: date,
            notes: result.notes,
          );
        }
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final ctrl = WorkspaceScope.of(context);
    final activeDate = _selectedDate ?? ctrl.today;
    final prefs = ctrl.preferences;
    final routine = prefs.personalRoutine ?? PersonalRoutine.defaults;
    final dayType = AlCalculations.routineDayType(activeDate, prefs);
    final confirmed = ctrl.plannerDayFor(activeDate);
    final window = AlCalculations.studyWindowForDay(activeDate, prefs);
    final startMin = confirmed?.startMinute ?? window.start;
    final endMin =
        (confirmed?.data['endMinute'] as num?)?.toInt() ?? window.end;
    final budgetMin = (confirmed?.data['focusBudgetMinutes'] as num?)?.toInt() ??
        (prefs.dailyTargetMinutes > 0 ? prefs.dailyTargetMinutes : null);
    final blockMin = (confirmed?.data['blockMinutes'] as num?)?.toInt() ?? 45;
    final breakMin = (confirmed?.data['breakMinutes'] as num?)?.toInt() ?? 10;

    final allDayTasks = ctrl.tasks
        .where((t) => (t.date ?? ctrl.today) == activeDate)
        .toList()
      ..sort((a, b) => (a.startMinute ?? 9999).compareTo(b.startMinute ?? 9999));
    final dayTasks = _hideCompleted
        ? allDayTasks.where((t) => t.completed == null).toList()
        : allDayTasks;
    final unfinishedTasksCount =
        allDayTasks.where((t) => t.completed == null).length;

    final dayBlocks = ctrl.blocks
        .where((b) =>
            (b.date ?? ctrl.today) == activeDate &&
            (!_hideCompleted || b.completed == null))
        .toList()
      ..sort((a, b) => (a.startMinute ?? 9999).compareTo(b.startMinute ?? 9999));

    final daySessions = ctrl.sessions.where((s) {
      if (s.classification != 'independent-study') return false;
      final started = s.started;
      if (started == null) return false;
      final dt = DateTime.tryParse(started);
      return dt != null && ColomboTime.dayKey(dt) == activeDate;
    }).toList();

    // Deduplicate sessions against tasks so the same study work NEVER shows twice.
    final claimedSessionIds = <String>{};
    final sessionsByTask = <String, List<StudyRecord>>{};
    for (final s in daySessions) {
      final tid = s.data['task']?.toString();
      if (tid != null && allDayTasks.any((t) => t.id == tid)) {
        sessionsByTask.putIfAbsent(tid, () => []).add(s);
        claimedSessionIds.add(s.id);
      }
    }
    // Second pass: match unclaimed sessions to a task sharing the exact same
    // topic on the same day (e.g. "Catch up: Intermolecular forces" + session
    // "Intermolecular forces" logged on the same day).
    for (final task in allDayTasks) {
      if (sessionsByTask.containsKey(task.id)) continue;
      if (task.topic == null) continue;
      for (final s in daySessions) {
        if (claimedSessionIds.contains(s.id)) continue;
        if (s.topic == task.topic) {
          sessionsByTask.putIfAbsent(task.id, () => []).add(s);
          claimedSessionIds.add(s.id);
        }
      }
    }
    final standaloneSessions =
        daySessions.where((s) => !claimedSessionIds.contains(s.id)).toList();

    final dayWeekday = ColomboTime.weekdayOf(activeDate);
    final recurringToday = <({
      StudyRecord series,
      StudyRecord? occurrence,
      int? startMinute,
      int durationMinutes,
      bool cancelled,
    })>[];
    for (final series in ctrl.commitments) {
      if (series.archived) continue;
      for (final r in series.rules) {
        final from = r['from']?.toString() ?? '';
        final until = r['until']?.toString();
        final wd = (r['weekday'] as num?)?.toInt();
        if (from.compareTo(activeDate) <= 0 &&
            (until == null || until.compareTo(activeDate) >= 0) &&
            (wd == null || wd == dayWeekday)) {
          final occ = ctrl.occurrenceFor(series.id, activeDate);
          recurringToday.add((
            series: series,
            occurrence: occ,
            startMinute: (r['startMinute'] as num?)?.toInt(),
            durationMinutes: (r['durationMinutes'] as num?)?.toInt() ?? 120,
            cancelled: occ?.data['cancelled'] == true,
          ));
          break;
        }
      }
    }

    final busySlots = _busySlotsForDate(ctrl, activeDate);
    final freeGaps = _computeFreeGaps(
      windowStart: startMin,
      windowEnd: endMin,
      busy: busySlots,
      minGap: 25,
    );
    final freeMinutesTotal =
        freeGaps.fold<int>(0, (sum, g) => sum + (g.end - g.start));

    final plannedMinutes = allDayTasks
            .where((t) => t.completed == null)
            .fold<int>(0, (sum, t) => sum + (t.slotMinutes ?? t.minutes ?? 45)) +
        ctrl.blocks
            .where((b) =>
                (b.date ?? ctrl.today) == activeDate && b.completed == null)
            .fold<int>(
              0,
              (sum, b) =>
                  sum +
                  ((b.data['durationMinutes'] as num?)?.toInt() ??
                      b.minutes ??
                      60),
            );
    final loggedMinutes =
        AlCalculations.secondsForDay(ctrl.sessions, activeDate) ~/ 60;
    final nowMinute = ColomboTime.minutesNow();
    final isToday = activeDate == ctrl.today;
    final isPastDay = activeDate.compareTo(ctrl.today) < 0;
    final schoolStartMin = routine.leaveMinute;
    final schoolOcc = ctrl.occurrenceFor('routine-school', activeDate);

    // Track dates in the current week that have tasks/sessions in a single pass.
    final stripWeekStart = ColomboTime.weekStart(activeDate);
    final stripWeekEnd = ColomboTime.shiftDay(stripWeekStart, 6);
    final datesWithItems = <String>{};
    for (final t in ctrl.tasks) {
      final d = t.date ?? ctrl.today;
      if (d.compareTo(stripWeekStart) >= 0 && d.compareTo(stripWeekEnd) <= 0) {
        datesWithItems.add(d);
      }
    }
    final weekStartMs = ColomboTime.startOfDayMs(stripWeekStart);
    final weekEndMs = weekStartMs + 7 * 86400000;
    for (final s in ctrl.sessions) {
      if (s.classification != 'independent-study') continue;
      final sMs = DateTime.tryParse(s.started ?? '')?.millisecondsSinceEpoch;
      final eMs = DateTime.tryParse(s.ended ?? '')?.millisecondsSinceEpoch;
      if (sMs == null || eMs == null || eMs <= sMs) continue;
      if (eMs <= weekStartMs || sMs >= weekEndMs) continue;
      for (var i = 0; i < 7; i++) {
        final d = ColomboTime.shiftDay(stripWeekStart, i);
        if (datesWithItems.contains(d)) continue;
        final ds = weekStartMs + i * 86400000;
        if (AlCalculations.sessionSecondsInWindow(s, ds, ds + 86400000) > 0) {
          datesWithItems.add(d);
        }
      }
    }

    final activeTargetRec = ctrl.activeCatchUpTarget;
    // Only compute full NIE CatchUpAnalytics when the Targets tab is visible.
    final catchUpSummary = (_view == 'longterm' && activeTargetRec != null)
        ? CatchUpAnalytics.compute(
            today: ctrl.today,
            target: CatchUpTargetConfig.fromRecord(activeTargetRec),
            topics: ctrl.topics,
            topicIndex: ctrl.topicIndex,
            lessonIndex: ctrl.lessonIndex,
            sessions: ctrl.sessions,
            learningEvidence: ctrl.learningEvidence,
            topicReviews: ctrl.topicReviews,
            preferences: ctrl.preferences,
            catalog: ctrl.catalog,
            matchesSubject: (_) => true,
            historyDays: 14,
          )
        : null;

    final autoPlan = _replanOpen
        ? _buildAutoPlan(
            ctrl,
            activeDate,
            startMin,
            endMin,
            budgetMin ?? 180,
            blockMin,
            breakMin,
          )
        : const [];

    bool hasConflict(int start, int end, String selfTitle) {
      for (final s in busySlots) {
        if (s.title == selfTitle && s.start == start && s.end == end) continue;
        if (start < s.end && s.start < end) return true;
      }
      return false;
    }

    // Build deduplicated scheduled blocks & flexible tray.
    final scheduledBlocks = <TimelineBlockData>[];
    final flexibleBlocks = <TimelineBlockData>[];

    // 1. School block
    if (dayType == 'school') {
      final occOutcome = schoolOcc?.data['outcome']?.toString();
      final attended = occOutcome == 'attended';
      scheduledBlocks.add(TimelineBlockData(
        id: 'school-$activeDate',
        title: 'School',
        startMinute: schoolStartMin,
        durationMinutes: math.max(30, routine.returnMinute - schoolStartMin),
        accentColor: c.primary,
        isClass: true,
        isDone: attended,
        isOverdue: false,
        subtitle: attended ? 'Attended' : 'Daily school hours',
        timeBadge:
            '${ColomboTime.formatMinutesOfDay(schoolStartMin)}–${ColomboTime.formatMinutesOfDay(routine.returnMinute)}',
        actionLabel: attended ? null : 'Confirm',
        onAction: () => showClassCheckInSheet(
          context,
          payload: ClassCheckInPayload(
            commitmentId: 'routine-school',
            subjectId: 'school',
            title: 'School',
            durationMinutes: routine.returnMinute - schoolStartMin,
            isSchool: true,
            date: activeDate,
          ),
        ),
      ));
    }

    // 2. Recurring commitments (tuition / papers / recordings)
    for (final rec in recurringToday) {
      final sm = rec.startMinute;
      if (sm == null) continue;
      final activity = rec.series.activity ?? 'tuition';
      final isRecording =
          activity == 'required-recording' || activity == 'optional-recording';
      final occOutcome = rec.occurrence?.data['outcome']?.toString();
      final done = rec.cancelled ||
          occOutcome == 'attended' ||
          occOutcome == 'completed' ||
          occOutcome == 'skipped';
      final statusSub = rec.cancelled
          ? 'Skipped'
          : occOutcome == 'attended'
              ? 'Attended'
              : occOutcome == 'missed'
                  ? 'Missed'
                  : occOutcome == 'completed'
                      ? 'Watched'
                      : (isRecording ? 'Recording' : activity);
      scheduledBlocks.add(TimelineBlockData(
        id: 'rec-${rec.series.id}-$activeDate',
        title: rec.series.title ?? 'Class',
        startMinute: sm,
        durationMinutes: rec.durationMinutes,
        accentColor: c.subjectColor(
          rec.series.subjectGroup ?? rec.series.subject,
        ),
        isClass: true,
        isDone: done,
        isOverdue: false,
        subtitle: statusSub,
        timeBadge:
            '${ColomboTime.formatMinutesOfDay(sm)} · ${rec.durationMinutes}m',
        actionLabel: (!rec.cancelled &&
                occOutcome == null &&
                (activity == 'tuition' || isRecording))
            ? (isRecording ? 'Watched' : 'Check in')
            : null,
        onAction: () => showClassCheckInSheet(
          context,
          payload: ClassCheckInPayload(
            commitmentId: rec.series.id,
            subjectId: rec.series.subject ?? 'al-2028-subject-2',
            title: rec.series.title ?? 'Class',
            durationMinutes: rec.durationMinutes,
            isRecording: isRecording,
            date: activeDate,
          ),
        ),
        onTap: () => showModalBottomSheet<void>(
          context: context,
          showDragHandle: true,
          useSafeArea: true,
          builder: (ctx) => Padding(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(rec.series.title ?? 'Class',
                    style: TrululuTypography.headlineMd(ctx)),
                const SizedBox(height: 10),
                ListTile(
                  leading: Icon(
                    rec.cancelled
                        ? Icons.restore_rounded
                        : Icons.event_busy_rounded,
                    color: c.primary,
                  ),
                  title: Text(
                      rec.cancelled ? 'Restore this date' : 'Skip this date'),
                  onTap: () {
                    safePop(ctx);
                    ctrl.setOccurrenceStatus(
                      seriesId: rec.series.id,
                      originalDate: activeDate,
                      cancelled: !rec.cancelled,
                    );
                  },
                ),
                ListTile(
                  leading: Icon(Icons.delete_outline, color: c.error),
                  title: Text('Delete series',
                      style: TextStyle(color: c.error)),
                  onTap: () {
                    safePop(ctx);
                    _confirmDeleteItem(
                      context,
                      id: rec.series.id,
                      kindLabel: 'weekly commitment',
                      title: rec.series.title ?? 'Commitment',
                    );
                  },
                ),
              ],
            ),
          ),
        ),
      ));
    }

    // 3. Scheduled blocks
    for (final block in dayBlocks) {
      final dur = (block.data['durationMinutes'] as num?)?.toInt() ?? 60;
      final sm = block.startMinute;
      if (sm == null) continue;
      final isDone = block.completed != null;
      final isOverdue = !isDone &&
          (isPastDay || (isToday && sm + dur <= nowMinute));
      scheduledBlocks.add(TimelineBlockData(
        id: block.id,
        title: block.title ?? 'Block',
        startMinute: sm,
        durationMinutes: dur,
        accentColor: c.subjectColor(block.subject),
        isDone: isDone,
        isOverdue: isOverdue,
        subtitle: isOverdue ? 'Missed slot' : '${dur}m block',
        timeBadge: '${ColomboTime.formatMinutesOfDay(sm)} · ${dur}m',
        onToggleDone: () => ctrl.toggleBlockCompleted(block),
        onStart: isDone
            ? null
            : () => AppShell.maybeOf(context)?.openFocus(
                  subjectId: block.subject ?? 'al-2028-subject-2',
                  topicTitle: block.title,
                  purpose: 'Learning',
                ),
      ));
    }

    // 4. Planned Study Tasks (merged with any matched Focus sessions!)
    for (final task in dayTasks) {
      final matched = sessionsByTask[task.id] ?? const [];
      final loggedMins =
          matched.fold<int>(0, (sum, s) => sum + math.max(1, s.seconds ~/ 60));
      int? sessionStartMin;
      if (matched.isNotEmpty) {
        final firstDt = DateTime.tryParse(matched.first.started ?? '');
        if (firstDt != null) sessionStartMin = ColomboTime.minutesNow(firstDt);
      }

      final isDone = task.completed != null || loggedMins > 0;
      final effectiveStart = task.startMinute ?? sessionStartMin;
      final dur = task.slotMinutes ?? (loggedMins > 0 ? loggedMins : 45);
      final conflict = task.startMinute != null &&
          !isDone &&
          hasConflict(task.startMinute!, task.startMinute! + dur,
              task.title ?? 'Study task');
      final isOverdue = !isDone &&
          effectiveStart != null &&
          (isPastDay || (isToday && effectiveStart + dur <= nowMinute));

      final metaParts = <String>[
        StudySchema.isTemporarySubjectId(task.subject)
            ? 'AI Olympiad'
            : (task.purpose ?? 'Study'),
        if (conflict) 'Overlap',
        if (loggedMins > 0) 'Studied ${loggedMins}m',
        if (isOverdue) 'Past due',
      ];

      final cardData = TimelineBlockData(
        id: task.id,
        title: task.title ?? 'Study block',
        startMinute: effectiveStart ?? 0,
        durationMinutes: loggedMins > 0 && task.startMinute == null
            ? math.max(25, loggedMins)
            : dur,
        accentColor: c.subjectColor(task.subject),
        isDone: isDone,
        isOverdue: isOverdue,
        isLocked: task.locked,
        hasConflict: conflict,
        dragTask: isDone ? null : task,
        subtitle: metaParts.join(' · '),
        timeBadge: effectiveStart != null
            ? '${ColomboTime.formatMinutesOfDay(effectiveStart)} · ${loggedMins > 0 ? '${loggedMins}m' : '${dur}m'}'
            : '${dur}m',
        onToggleDone: () => ctrl.toggleTaskCompleted(task),
        onTap: () => _showStudyTaskDialog(
          context,
          defaultDate: activeDate,
          existing: task,
        ),
        onStart: isDone
            ? null
            : () => AppShell.maybeOf(context)?.openFocus(
                  subjectId: task.subject ?? 'al-2028-subject-2',
                  topicId: task.topic,
                  topicTitle: task.title,
                  taskId: task.id,
                  purpose: task.purpose ?? 'Practicing',
                ),
        onReschedule: isOverdue
            ? () => _showRescheduleSheet(
                  context,
                  ctrl,
                  task,
                  activeDate,
                  nowMinute,
                  freeGaps,
                )
            : null,
      );

      if (effectiveStart != null) {
        scheduledBlocks.add(cardData);
      } else {
        flexibleBlocks.add(cardData);
      }
    }

    // 5. Truly standalone / unmatched Focus sessions
    for (final s in standaloneSessions) {
      final dt = DateTime.tryParse(s.started ?? '');
      if (dt == null) continue;
      final localStartMin = ColomboTime.minutesNow(dt);
      final mins = math.max(1, s.seconds ~/ 60);
      final topicTitle =
          s.topic != null ? ctrl.topicIndex.byId[s.topic!]?.title : null;
      scheduledBlocks.add(TimelineBlockData(
        id: 'sess-${s.id}',
        title: topicTitle ?? '${c.subjectShortLabel(s.subject)} session',
        startMinute: localStartMin,
        durationMinutes: math.max(25, mins),
        accentColor: c.subjectColor(s.subject),
        isDone: true,
        isOverdue: false,
        subtitle: '${s.purpose ?? 'Study'} · Logged ${mins}m',
        timeBadge: '${ColomboTime.formatMinutesOfDay(localStartMin)} · ${mins}m',
      ));
    }

    // Compute dynamic hour-grid bounds so nothing sits outside the grid.
    var gridStart = startMin;
    var gridEnd = endMin;
    for (final b in scheduledBlocks) {
      if (b.startMinute < gridStart) gridStart = b.startMinute;
      if (b.startMinute + b.durationMinutes > gridEnd) {
        gridEnd = b.startMinute + b.durationMinutes;
      }
    }
    if (isToday) {
      if (nowMinute < gridStart) gridStart = nowMinute;
      if (nowMinute > gridEnd) gridEnd = nowMinute;
    }

    void shiftHeaderDate(int dir) {
      setState(() {
        _selectedDate = switch (_view) {
          'week' => ColomboTime.shiftDay(activeDate, dir * 7),
          'month' => _shiftMonth(activeDate, dir),
          _ => ColomboTime.shiftDay(activeDate, dir),
        };
      });
    }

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
                            onTap: () => shiftHeaderDate(-1),
                            child: const Icon(Icons.chevron_left, size: 18),
                          ),
                          Flexible(
                            child: InkWell(
                              borderRadius: BorderRadius.circular(6),
                              onTap: () =>
                                  _pickHeaderDate(context, activeDate),
                              child: Padding(
                                padding:
                                    const EdgeInsets.symmetric(horizontal: 4),
                                child: Text(
                                  _view == 'month'
                                      ? ColomboTime.formatMonthYear(activeDate)
                                      : _view == 'week'
                                          ? 'Week of ${ColomboTime.formatDayMonth(ColomboTime.weekStart(activeDate))}'
                                          : ColomboTime.formatShortDate(
                                              activeDate),
                                  overflow: TextOverflow.ellipsis,
                                  style: TrululuTypography.labelSm(context),
                                ),
                              ),
                            ),
                          ),
                          InkWell(
                            onTap: () => shiftHeaderDate(1),
                            child: const Icon(Icons.chevron_right, size: 18),
                          ),
                          if (activeDate != ctrl.today) ...[
                            const SizedBox(width: 4),
                            InkWell(
                              borderRadius: BorderRadius.circular(999),
                              onTap: () =>
                                  setState(() => _selectedDate = ctrl.today),
                              child: Padding(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 6, vertical: 2),
                                child: Text(
                                  'Today',
                                  style: TrululuTypography.labelSm(context,
                                      color: c.primary),
                                ),
                              ),
                            ),
                          ],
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
                  tooltip: 'Planner options',
                  visualDensity: VisualDensity.compact,
                  icon: Icon(Icons.tune_rounded, size: 20, color: c.onSurface),
                  onPressed: () =>
                      _showPlannerOptionsSheet(context, ctrl, activeDate),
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
                TrululuSpacing.sm,
                TrululuSpacing.pageMargin,
                96,
              ),
              children: [
                // Sleek View Switcher Pill
                Container(
                  padding: const EdgeInsets.all(4),
                  decoration: BoxDecoration(
                    color: c.surfaceContainerHigh,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Row(
                    children: [
                      for (final tab in const [
                        ('day', 'Day'),
                        ('week', 'Week'),
                        ('month', 'Month'),
                        ('longterm', 'Targets'),
                      ])
                        Expanded(
                          child: InkWell(
                            borderRadius: BorderRadius.circular(999),
                            onTap: () => setState(() => _view = tab.$1),
                            child: AnimatedContainer(
                              duration: const Duration(milliseconds: 180),
                              height: 34,
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                color: _view == tab.$1
                                    ? c.onSurface
                                    : Colors.transparent,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                tab.$2,
                                style: TrululuTypography.labelSm(
                                  context,
                                  color: _view == tab.$1
                                      ? c.surface
                                      : c.onSurfaceVariant,
                                ).copyWith(fontWeight: FontWeight.w600),
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),

                const SizedBox(height: 10),

                if (_view == 'day') ...[
                  // 7-day circular date strip
                  PlannerWeekStrip(
                    activeDate: activeDate,
                    today: ctrl.today,
                    datesWithItems: datesWithItems,
                    onSelectDate: (d) => setState(() => _selectedDate = d),
                  ),

                  const SizedBox(height: 10),

                  // Compact Timezy-style summary row
                  PlannerSummaryRow(
                    plannedMinutes: plannedMinutes,
                    loggedMinutes: loggedMinutes,
                    freeMinutes: freeMinutesTotal,
                    budgetLeftMinutes: budgetMin != null
                        ? (budgetMin - loggedMinutes).clamp(0, 1440)
                        : null,
                  ),

                  const SizedBox(height: 10),

                  // Slim quick actions row
                  Row(
                    children: [
                      Expanded(
                        child: FilledButton.icon(
                          style: FilledButton.styleFrom(
                            padding: const EdgeInsets.symmetric(vertical: 10),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(999),
                            ),
                          ),
                          onPressed: () => _showStudyTaskDialog(
                            context,
                            defaultDate: activeDate,
                            prefillStartMinute: freeGaps.firstOrNull?.start,
                          ),
                          icon: const Icon(Icons.add_rounded, size: 18),
                          label: const Text('Add study'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 14, vertical: 10),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                        onPressed: () =>
                            setState(() => _replanOpen = !_replanOpen),
                        icon: const Icon(Icons.auto_awesome_rounded, size: 16),
                        label: const Text('Auto-plan'),
                      ),
                      if (unfinishedTasksCount > 0 &&
                          activeDate.compareTo(ctrl.today) <= 0) ...[
                        const SizedBox(width: 6),
                        IconButton(
                          tooltip: 'Roll unfinished to tomorrow',
                          icon: Icon(Icons.fast_forward_rounded,
                              size: 20, color: c.primary),
                          onPressed: () async {
                            final nextDay =
                                ColomboTime.shiftDay(activeDate, 1);
                            final count = await ctrl.rollForwardUnfinishedTasks(
                                activeDate, nextDay);
                            if (context.mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(
                                  content: Text(
                                      'Moved $count unfinished task(s) to $nextDay.'),
                                ),
                              );
                            }
                          },
                        ),
                      ],
                    ],
                  ),

                  // Smart Auto-Plan preview
                  if (_replanOpen) ...[
                    const SizedBox(height: 10),
                    PaperCard(
                      color: c.primaryContainer,
                      borderColor: c.primary,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Auto-plan preview (${autoPlan.length} blocks)',
                            style: TrululuTypography.titleMd(context,
                                color: c.onPrimaryContainer),
                          ),
                          const SizedBox(height: 6),
                          if (autoPlan.isEmpty)
                            Text(
                              'No open gaps, remaining budget, or pending tasks/reviews to slot.',
                              style: TrululuTypography.bodyMd(context,
                                  color: c.onPrimaryContainer),
                            )
                          else ...[
                            for (final p in autoPlan)
                              Padding(
                                padding:
                                    const EdgeInsets.symmetric(vertical: 3),
                                child: Text(
                                  '${ColomboTime.formatMinutesOfDay(p.startMinute)} (${p.slotMinutes}m) · ${p.title} — ${p.reason}',
                                  style: TrululuTypography.labelSm(context,
                                      color: c.onPrimaryContainer),
                                ),
                              ),
                            const SizedBox(height: 8),
                            Row(
                              children: [
                                FilledButton(
                                  onPressed: () async {
                                    for (final p in autoPlan) {
                                      if (p.existingTask != null) {
                                        await ctrl.updateTask(
                                          p.existingTask!,
                                          title: p.title,
                                          subjectId: p.subjectId,
                                          topicId: p.topicId,
                                          date: activeDate,
                                          startMinute: p.startMinute,
                                          slotMinutes: p.slotMinutes,
                                          purpose: p.purpose,
                                        );
                                      } else {
                                        await ctrl.addTask(
                                          title: p.title,
                                          subjectId: p.subjectId,
                                          topicId: p.topicId,
                                          date: activeDate,
                                          startMinute: p.startMinute,
                                          slotMinutes: p.slotMinutes,
                                          purpose: p.purpose,
                                        );
                                      }
                                    }
                                    if (mounted) {
                                      setState(() => _replanOpen = false);
                                    }
                                  },
                                  child: const Text('Apply plan'),
                                ),
                                const SizedBox(width: 8),
                                TextButton(
                                  onPressed: () =>
                                      setState(() => _replanOpen = false),
                                  child: const Text('Dismiss'),
                                ),
                              ],
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],

                  if (flexibleBlocks.isNotEmpty) ...[
                    const SizedBox(height: 12),
                    FlexibleTasksTray(items: flexibleBlocks),
                  ],

                  const SizedBox(height: 12),

                  // True Hourly Drag-and-Drop Timeline with live moving red Now line
                  PlannerDayTimeline(
                    gridStartMinute: gridStart,
                    gridEndMinute: gridEnd,
                    isToday: isToday,
                    nowMinute: nowMinute,
                    blocks: scheduledBlocks,
                    onDropTask: (task, targetStart) async {
                      final dur = task.slotMinutes ?? 45;
                      await ctrl.updateTask(
                        task,
                        title: task.title ?? 'Study block',
                        subjectId: task.subject,
                        date: activeDate,
                        startMinute: targetStart,
                        slotMinutes: dur,
                      );
                    },
                    onTapEmptySlot: (slotStart) => _showStudyTaskDialog(
                      context,
                      defaultDate: activeDate,
                      prefillStartMinute: slotStart,
                      prefillDuration: 45,
                    ),
                  ),
                ] else if (_view == 'week') ...[
                  _WeekView(
                    ctrl: ctrl,
                    anchorDate: activeDate,
                    onPickDay: jumpToDate,
                  ),
                ] else if (_view == 'month') ...[
                  _MonthView(
                    ctrl: ctrl,
                    anchorDate: activeDate,
                    onPickDay: jumpToDate,
                  ),
                ] else ...[
                  // Targets & Milestones view (unified with active Catch-up Target!)
                  if (catchUpSummary != null) ...[
                    PaperCard(
                      borderColor: c.primary,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Active Catch-up Target',
                              style: TrululuTypography.labelSm(context,
                                  color: c.primary)),
                          const SizedBox(height: 2),
                          Text(catchUpSummary.target.title,
                              style: TrululuTypography.headlineMd(context)),
                          const SizedBox(height: 4),
                          Text(
                            '${catchUpSummary.readyPeriods} / ${catchUpSummary.totalPeriods}p caught up · ${catchUpSummary.remainingHours}h left · ${catchUpSummary.feasibility}',
                            style: TrululuTypography.labelSm(context),
                          ),
                          const SizedBox(height: 6),
                          TextButton(
                            onPressed: () => AppShell.maybeOf(context)
                                ?.openNotebook(tab: 'catchup'),
                            child: const Text('Open Catch-up analytics →'),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text('Milestones',
                                  overflow: TextOverflow.ellipsis,
                                  style: TrululuTypography.headlineMd(context)),
                            ),
                            TextButton.icon(
                              onPressed: () => _showMilestoneDialog(context),
                              icon: const Icon(Icons.add, size: 16),
                              label: const Text('Add'),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        if (ctrl.milestones.isEmpty)
                          Text(
                            'No milestones yet. Tap "+ Add" to track term tests or key dates.',
                            style: TrululuTypography.bodyMd(context,
                                color: c.onSurfaceVariant),
                          )
                        else
                          for (final m in ctrl.milestones)
                            ListTile(
                              contentPadding: EdgeInsets.zero,
                              leading: Checkbox(
                                value: m.completed != null,
                                onChanged: (_) =>
                                    ctrl.toggleMilestoneCompleted(m),
                              ),
                              title: Text(
                                m.title ?? 'Milestone',
                                style: TrululuTypography.bodyMd(
                                  context,
                                  decoration: m.completed != null
                                      ? TextDecoration.lineThrough
                                      : null,
                                ),
                              ),
                              subtitle: Text(
                                '${m.date ?? ''}${m.notes != null ? ' · ${m.notes}' : ''}',
                              ),
                              trailing: IconButton(
                                icon: const Icon(Icons.edit_outlined, size: 18),
                                onPressed: () =>
                                    _showMilestoneDialog(context, existing: m),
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
  const _WeekView({
    required this.ctrl,
    required this.anchorDate,
    required this.onPickDay,
  });

  final WorkspaceController ctrl;
  final String anchorDate;
  final void Function(String date) onPickDay;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final monday = ColomboTime.weekStart(anchorDate);
    final weekSecs =
        AlCalculations.weekIndependentSeconds(ctrl.sessions, anchorDate);
    return PaperCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Week of ${ColomboTime.formatDayMonth(monday)}',
                  overflow: TextOverflow.ellipsis,
                  style: TrululuTypography.headlineMd(context),
                ),
              ),
              const SizedBox(width: 8),
              Flexible(
                child: Text(
                  '${ColomboTime.formatDuration(weekSecs)} logged',
                  textAlign: TextAlign.end,
                  overflow: TextOverflow.ellipsis,
                  style: TrululuTypography.monoSm(context),
                ),
              ),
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
              final dayTaskCount =
                  ctrl.tasks.where((t) => (t.date ?? ctrl.today) == day).length;
              final squares = <Color>[];
              for (final e in bySubj.entries) {
                for (var k = 0; k < (e.value ~/ 1800).clamp(0, 6); k++) {
                  squares.add(c.subjectColor(e.key));
                }
              }
              return InkWell(
                borderRadius: BorderRadius.circular(8),
                onTap: () => onPickDay(day),
                child: Container(
                  padding:
                      const EdgeInsets.symmetric(vertical: 10, horizontal: 6),
                  decoration: BoxDecoration(
                    color: isToday ? c.plannerNote : Colors.transparent,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Row(
                    children: [
                      SizedBox(
                        width: 48,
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
                                  .map((col) =>
                                      StudySquare(color: col, size: 14))
                                  .toList(),
                        ),
                      ),
                      if (dayTaskCount > 0)
                        Text(
                          '${dayTaskCount}t · ',
                          style: TrululuTypography.monoSm(context,
                              color: c.onSurfaceVariant),
                        ),
                      Text(ColomboTime.formatDuration(daySecs),
                          style: TrululuTypography.monoSm(context)),
                    ],
                  ),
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
  const _MonthView({
    required this.ctrl,
    required this.anchorDate,
    required this.onPickDay,
  });

  final WorkspaceController ctrl;
  final String anchorDate;
  final void Function(String date) onPickDay;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final parts = anchorDate.split('-').map(int.parse).toList();
    final firstOfMonth = DateTime.utc(parts[0], parts[1], 1);
    final daysInMonth = DateTime.utc(parts[0], parts[1] + 1, 0).day;
    final leadingBlanks = firstOfMonth.weekday - 1; // Mon = 0 .. Sun = 6
    final cellCount = leadingBlanks + daysInMonth;

    return PaperCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(ColomboTime.formatMonthYear(anchorDate),
              style: TrululuTypography.headlineMd(context)),
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceAround,
            children: const ['M', 'T', 'W', 'T', 'F', 'S', 'S']
                .map((d) => Text(d))
                .toList(),
          ),
          const SizedBox(height: 8),
          GridView.builder(
            itemCount: cellCount,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 7,
              mainAxisSpacing: 6,
              crossAxisSpacing: 6,
            ),
            itemBuilder: (_, idx) {
              if (idx < leadingBlanks) return const SizedBox.shrink();
              final dayNum = idx - leadingBlanks + 1;
              final day =
                  '${parts[0].toString().padLeft(4, '0')}-${parts[1].toString().padLeft(2, '0')}-${dayNum.toString().padLeft(2, '0')}';
              final isToday = day == ctrl.today;
              final isSelected = day == anchorDate;
              final hasTasks =
                  ctrl.tasks.any((t) => (t.date ?? ctrl.today) == day);
              final hasExam =
                  ctrl.exams.any((e) => !e.archived && e.date == day);
              final wd = ColomboTime.weekdayOf(day);
              final hasClass = ctrl.commitments.any((cm) =>
                  !cm.archived &&
                  cm.rules.any((r) => (r['weekday'] as num?)?.toInt() == wd));

              return InkWell(
                borderRadius: BorderRadius.circular(8),
                onTap: () => onPickDay(day),
                child: Container(
                  decoration: BoxDecoration(
                    color: isToday
                        ? c.highlighter
                        : hasExam
                            ? c.plannerLavender
                            : Colors.transparent,
                    borderRadius: BorderRadius.circular(8),
                    border: isSelected && !isToday
                        ? Border.all(color: c.primary, width: 1.5)
                        : hasTasks && !isToday
                            ? Border.all(color: c.outline)
                            : null,
                  ),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Text(
                        '$dayNum',
                        style: TrululuTypography.monoSm(
                          context,
                          color: isToday ? c.onSurface : c.onSurfaceVariant,
                        ),
                      ),
                      if (hasClass || hasTasks)
                        Padding(
                          padding: const EdgeInsets.only(top: 2),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              if (hasClass)
                                Container(
                                  width: 4,
                                  height: 4,
                                  margin: const EdgeInsets.symmetric(
                                      horizontal: 1),
                                  decoration: BoxDecoration(
                                    color: c.primary,
                                    shape: BoxShape.circle,
                                  ),
                                ),
                              if (hasTasks)
                                Container(
                                  width: 4,
                                  height: 4,
                                  margin: const EdgeInsets.symmetric(
                                      horizontal: 1),
                                  decoration: BoxDecoration(
                                    color: c.success,
                                    shape: BoxShape.circle,
                                  ),
                                ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              );
            },
          ),
        ],
      ),
    );
  }
}
