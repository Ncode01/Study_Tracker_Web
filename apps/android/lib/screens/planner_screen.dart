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
  bool _availOpen = false;
  bool _replanOpen = false;
  bool _hideCompleted = false;

  /// Allows other tabs (Today, Notebook) to jump straight to a date in Day view.
  void jumpToDate(String date) {
    setState(() {
      _selectedDate = date;
      _view = 'day';
    });
  }

  static const _dayTypeLabels = {
    'school': 'School day',
    'absent': 'Absent from school',
    'holiday': 'Holiday',
    'free': 'Free day',
    'rest': 'Rest day',
    'custom': 'Custom day',
  };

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
                    onChanged: (v) => setLocal(() {
                      subjectId = v ?? 'al-2028-subject-2';
                      topicId = null;
                    }),
                  ),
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
                  const SizedBox(height: 10),
                  Row(
                    children: [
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
          await ctrl.updateTask(
            existing,
            title: result.title,
            subjectId: subjectId,
            topicId: topicId,
            date: taskDate,
            startMinute: scheduledSlot ? startMinute : null,
            slotMinutes: scheduledSlot ? slotMinutes : null,
            purpose: purpose,
            priority: priority,
            locked: scheduledSlot ? locked : false,
          );
        } else {
          await ctrl.addTask(
            title: result.title,
            subjectId: subjectId,
            topicId: topicId,
            date: taskDate,
            startMinute: scheduledSlot ? startMinute : null,
            slotMinutes: scheduledSlot ? slotMinutes : null,
            purpose: purpose,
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
    final overrideType = prefs.dayOverrides[activeDate];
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

    final dayTasks = ctrl.tasks
        .where((t) =>
            (t.date ?? ctrl.today) == activeDate &&
            (!_hideCompleted || t.completed == null))
        .toList()
      ..sort((a, b) => (a.startMinute ?? 9999).compareTo(b.startMinute ?? 9999));

    final unfinishedTasksCount = ctrl.tasks
        .where((t) => (t.date ?? ctrl.today) == activeDate && t.completed == null)
        .length;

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

    // Actual minutes logged per linked task ID for Plan vs Actual display
    final actualByTask = <String, int>{};
    for (final s in daySessions) {
      final tid = s.data['task']?.toString();
      if (tid != null) {
        actualByTask[tid] = (actualByTask[tid] ?? 0) + (s.seconds ~/ 60);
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

    final plannedMinutes = ctrl.tasks
            .where((t) =>
                (t.date ?? ctrl.today) == activeDate && t.completed == null)
            .fold<int>(0, (sum, t) => sum + (t.slotMinutes ?? 45)) +
        ctrl.blocks
            .where((b) =>
                (b.date ?? ctrl.today) == activeDate && b.completed == null)
            .fold<int>(
              0,
              (sum, b) =>
                  sum + ((b.data['durationMinutes'] as num?)?.toInt() ?? 60),
            );
    final loggedMinutes =
        AlCalculations.secondsForDay(ctrl.sessions, activeDate) ~/ 60;
    final nowMinute = ColomboTime.minutesNow();
    final schoolStartMin = routine.leaveMinute;
    final schoolOcc = ctrl.occurrenceFor('routine-school', activeDate);

    // Active Catch-up target integration banner
    final activeTargetRec = ctrl.activeCatchUpTarget;
    final catchUpSummary = activeTargetRec != null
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

    // Build ONE unified chronological timeline for Day view
    final timelineItems = <({int sortKey, Widget widget})>[];

    bool hasConflict(int start, int end, String selfTitle) {
      for (final s in busySlots) {
        if (s.title == selfTitle && s.start == start && s.end == end) continue;
        if (start < s.end && s.start < end) return true;
      }
      return false;
    }

    // 1. School block
    if (dayType == 'school') {
      final occOutcome = schoolOcc?.data['outcome']?.toString();
      timelineItems.add((
        sortKey: schoolStartMin,
        widget: PaperCard(
          color: c.plannerLavender,
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              Icon(Icons.school_outlined, size: 20, color: c.primary),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Text('School',
                            style: TrululuTypography.titleMd(context)),
                        if (occOutcome == 'attended') ...[
                          const SizedBox(width: 6),
                          Text('Attended',
                              style: TrululuTypography.labelSm(context,
                                  color: c.success)),
                        ],
                      ],
                    ),
                    Text(
                      '${ColomboTime.formatMinutesOfDay(schoolStartMin)}–${ColomboTime.formatMinutesOfDay(routine.returnMinute)} · Reminder 30m prior',
                      style: TrululuTypography.monoSm(context),
                    ),
                  ],
                ),
              ),
              FilledButton.tonal(
                onPressed: () => showClassCheckInSheet(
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
                child: Text(occOutcome == 'attended' ? 'Update' : 'Confirm'),
              ),
            ],
          ),
        ),
      ));
    }

    // 2. Recurring commitments (with single-occurrence skip/restore & recording check-in)
    for (final rec in recurringToday) {
      final sm = rec.startMinute;
      final activity = rec.series.activity ?? 'tuition';
      final isRecording = activity == 'required-recording' ||
          activity == 'optional-recording';
      final occOutcome = rec.occurrence?.data['outcome']?.toString();
      final end = sm != null ? sm + rec.durationMinutes : null;
      final statusBadge = rec.cancelled
          ? 'Skipped this date'
          : occOutcome == 'attended'
              ? 'Attended'
              : occOutcome == 'missed'
                  ? 'Missed'
                  : occOutcome == 'completed'
                      ? 'Watched'
                      : occOutcome == 'skipped'
                          ? 'Skipped'
                          : null;

      timelineItems.add((
        sortKey: sm ?? 9900,
        widget: Opacity(
          opacity: rec.cancelled ? 0.55 : 1.0,
          child: PaperCard(
            color: c.plannerLavender,
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    SubjectDot(
                      color: c.subjectColor(
                        rec.series.subjectGroup ?? rec.series.subject,
                      ),
                      size: 10,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            rec.series.title ?? 'Commitment',
                            style: TrululuTypography.titleMd(context).copyWith(
                              decoration: rec.cancelled
                                  ? TextDecoration.lineThrough
                                  : null,
                            ),
                          ),
                          Text(
                            sm != null && end != null
                                ? '${ColomboTime.formatMinutesOfDay(sm)}–${ColomboTime.formatMinutesOfDay(end.clamp(0, 1440))} · ${isRecording ? 'recording' : activity}'
                                : '$activity · Time unconfirmed',
                            style: TrululuTypography.monoSm(context),
                          ),
                        ],
                      ),
                    ),
                    if (statusBadge != null)
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: (occOutcome == 'missed' ||
                                  occOutcome == 'skipped' ||
                                  rec.cancelled)
                              ? c.error.withValues(alpha: 0.14)
                              : c.success.withValues(alpha: 0.16),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          statusBadge,
                          style: TrululuTypography.labelSm(
                            context,
                            color: (occOutcome == 'missed' ||
                                    occOutcome == 'skipped' ||
                                    rec.cancelled)
                                ? c.error
                                : c.success,
                          ),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 6,
                  children: [
                    if (!rec.cancelled && (activity == 'tuition' || isRecording))
                      TextButton(
                        onPressed: () => showClassCheckInSheet(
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
                        child: Text(isRecording ? 'Mark watched' : 'Check in'),
                      ),
                    TextButton(
                      onPressed: () => ctrl.setOccurrenceStatus(
                        seriesId: rec.series.id,
                        originalDate: activeDate,
                        cancelled: !rec.cancelled,
                      ),
                      child: Text(
                        rec.cancelled ? 'Restore date' : 'Skip date',
                      ),
                    ),
                    TextButton(
                      style: TextButton.styleFrom(foregroundColor: c.error),
                      onPressed: () => _confirmDeleteItem(
                        context,
                        id: rec.series.id,
                        kindLabel: 'weekly commitment',
                        title: rec.series.title ?? 'Commitment',
                      ),
                      child: const Text('Delete series'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ));
    }

    // 3. Scheduled blocks (e.g., missed-class recording slots)
    for (final block in dayBlocks) {
      final dur = (block.data['durationMinutes'] as num?)?.toInt() ?? 60;
      final sm = block.startMinute;
      timelineItems.add((
        sortKey: sm ?? 9910,
        widget: PaperCard(
          color: c.surfaceContainerLow,
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              Checkbox(
                value: block.completed != null,
                onChanged: (_) => ctrl.toggleBlockCompleted(block),
              ),
              SubjectDot(color: c.subjectColor(block.subject), size: 9),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      block.title ?? 'Scheduled block',
                      style: TrululuTypography.titleMd(context).copyWith(
                        decoration: block.completed != null
                            ? TextDecoration.lineThrough
                            : null,
                      ),
                    ),
                    Text(
                      sm != null
                          ? '${ColomboTime.formatMinutesOfDay(sm)}–${ColomboTime.formatMinutesOfDay((sm + dur).clamp(0, 1440))} · ${dur}m'
                          : '${dur}m block',
                      style: TrululuTypography.monoSm(context),
                    ),
                  ],
                ),
              ),
              if (block.completed == null)
                IconButton(
                  tooltip: 'Start Focus',
                  icon: Icon(Icons.play_circle_outline, color: c.primary),
                  onPressed: () => AppShell.maybeOf(context)?.openFocus(
                    subjectId: block.subject ?? 'al-2028-subject-2',
                    topicTitle: block.title,
                    purpose: 'Learning',
                  ),
                ),
              IconButton(
                tooltip: 'Delete block',
                icon: Icon(Icons.delete_outline, size: 18, color: c.error),
                onPressed: () => _confirmDeleteItem(
                  context,
                  id: block.id,
                  kindLabel: 'block',
                  title: block.title ?? 'Block',
                ),
              ),
            ],
          ),
        ),
      ));
    }

    // 4. Planned Study Tasks (with Plan vs Actual, conflict warnings & Edit!)
    for (final task in dayTasks) {
      final sm = task.startMinute;
      final dur = task.slotMinutes ?? 45;
      final loggedOnTask = actualByTask[task.id] ?? 0;
      final conflict = sm != null &&
          task.completed == null &&
          hasConflict(sm, sm + dur, task.title ?? 'Study task');

      timelineItems.add((
        sortKey: sm ?? 9950,
        widget: DashedPaperCard(
          dashColor: task.completed != null
              ? c.outline
              : conflict
                  ? c.error
                  : c.primary,
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Checkbox(
                    visualDensity: VisualDensity.compact,
                    value: task.completed != null,
                    onChanged: (_) => ctrl.toggleTaskCompleted(task),
                  ),
                  Expanded(
                    child: InkWell(
                      onTap: () => _showStudyTaskDialog(
                        context,
                        defaultDate: activeDate,
                        existing: task,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Wrap(
                            spacing: 6,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [
                              SubjectDot(
                                  color: c.subjectColor(task.subject), size: 8),
                              Text(
                                task.purpose ?? 'Study',
                                style: TrululuTypography.labelSm(context),
                              ),
                              if (task.locked)
                                Icon(Icons.lock, size: 13, color: c.primary),
                              if (conflict)
                                Text(
                                  'Overlap',
                                  style: TrululuTypography.labelSm(context,
                                      color: c.error),
                                ),
                            ],
                          ),
                          const SizedBox(height: 2),
                          Text(
                            task.title ?? 'Study block',
                            style: TrululuTypography.titleMd(context).copyWith(
                              decoration: task.completed != null
                                  ? TextDecoration.lineThrough
                                  : null,
                            ),
                          ),
                          Text(
                            '${sm != null ? '${ColomboTime.formatMinutesOfDay(sm)}–${ColomboTime.formatMinutesOfDay((sm + dur).clamp(0, 1440))} · ${dur}m' : 'Flexible · ${dur}m'}${loggedOnTask > 0 ? ' · Studied ${loggedOnTask}m' : ''}',
                            style: TrululuTypography.monoSm(
                              context,
                              color: loggedOnTask > 0
                                  ? c.success
                                  : c.onSurfaceVariant,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  if (task.completed == null)
                    FilledButton(
                      onPressed: () => AppShell.maybeOf(context)?.openFocus(
                        subjectId: task.subject ?? 'al-2028-subject-2',
                        topicId: task.topic,
                        topicTitle: task.title,
                        taskId: task.id,
                        purpose: task.purpose ?? 'Practicing',
                      ),
                      child: const Text('Start'),
                    ),
                  IconButton(
                    tooltip: 'Edit task',
                    icon: const Icon(Icons.edit_outlined, size: 18),
                    onPressed: () => _showStudyTaskDialog(
                      context,
                      defaultDate: activeDate,
                      existing: task,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ));
    }

    // 5. Actual Focus Sessions logged on this date
    for (final s in daySessions) {
      final dt = DateTime.tryParse(s.started ?? '');
      final localStartMin = dt != null ? ColomboTime.minutesNow(dt) : 9980;
      final mins = math.max(1, s.seconds ~/ 60);
      final topicTitle =
          s.topic != null ? ctrl.topicIndex.byId[s.topic!]?.title : null;
      timelineItems.add((
        sortKey: localStartMin,
        widget: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            color: c.success.withValues(alpha: 0.1),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: c.success.withValues(alpha: 0.4)),
          ),
          child: Row(
            children: [
              SubjectDot(color: c.subjectColor(s.subject), size: 9),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      topicTitle ?? '${c.subjectShortLabel(s.subject)} session',
                      style: TrululuTypography.titleMd(context),
                    ),
                    Text(
                      '${ColomboTime.formatMinutesOfDay(localStartMin)} · Actual ${mins}m · ${s.purpose ?? 'Study'}',
                      style: TrululuTypography.monoSm(context, color: c.success),
                    ),
                  ],
                ),
              ),
              Icon(Icons.check_circle, size: 18, color: c.success),
            ],
          ),
        ),
      ));
    }

    // 6. Actionable Free Time Gaps inside the study window
    for (final g in freeGaps) {
      final dur = g.end - g.start;
      timelineItems.add((
        sortKey: g.start,
        widget: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: () => _showStudyTaskDialog(
            context,
            defaultDate: activeDate,
            prefillStartMinute: g.start,
            prefillDuration: dur.clamp(30, 60),
          ),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(10),
              border: Border.all(
                color: c.outlineVariant.withValues(alpha: 0.7),
              ),
            ),
            child: Row(
              children: [
                Icon(Icons.add_circle_outline, size: 15, color: c.primary),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    '${ColomboTime.formatMinutesOfDay(g.start)}–${ColomboTime.formatMinutesOfDay(g.end)} · ${dur}m free',
                    overflow: TextOverflow.ellipsis,
                    style: TrululuTypography.monoSm(
                      context,
                      color: c.onSurfaceVariant,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  'Slot study',
                  style: TrululuTypography.labelSm(context, color: c.primary),
                ),
              ],
            ),
          ),
        ),
      ));
    }

    // 7. True chronological "Now" indicator line
    if (activeDate == ctrl.today) {
      timelineItems.add((
        sortKey: nowMinute,
        widget: Row(
          children: [
            SizedBox(
              width: 52,
              child: Text(
                ColomboTime.formatMinutesOfDay(nowMinute),
                style: TrululuTypography.monoSm(context, color: c.error),
              ),
            ),
            Container(
              width: 9,
              height: 9,
              decoration: BoxDecoration(
                color: c.error,
                shape: BoxShape.circle,
              ),
            ),
            Expanded(child: Container(height: 2.5, color: c.error)),
          ],
        ),
      ));
    }

    timelineItems.sort((a, b) => a.sortKey.compareTo(b.sortKey));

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
                96,
              ),
              children: [
                // View Switcher
                PaperCard(
                  color: c.surfaceContainerHigh,
                  padding: const EdgeInsets.all(4),
                  radius: 999,
                  elevated: false,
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
                              height: 36,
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

                if (_view == 'day') ...[
                  // Catch-up Target Pace Bar (live link to Notebook target!)
                  if (catchUpSummary != null) ...[
                    InkWell(
                      borderRadius: BorderRadius.circular(14),
                      onTap: () => AppShell.maybeOf(context)
                          ?.openNotebook(tab: 'catchup'),
                      child: PaperCard(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 12, vertical: 10),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Icon(Icons.flag_outlined,
                                    size: 15, color: c.primary),
                                const SizedBox(width: 6),
                                Expanded(
                                  child: Text(
                                    '${catchUpSummary.target.title} · ${catchUpSummary.daysLeft}d left',
                                    overflow: TextOverflow.ellipsis,
                                    style: TrululuTypography.labelSm(context,
                                        color: c.onSurface),
                                  ),
                                ),
                                Text(
                                  '${catchUpSummary.catchUpDebtPeriods}p debt',
                                  style: TrululuTypography.monoSm(context,
                                      color: c.primary),
                                ),
                              ],
                            ),
                            const SizedBox(height: 6),
                            ClipRRect(
                              borderRadius: BorderRadius.circular(999),
                              child: LinearProgressIndicator(
                                value: catchUpSummary.requiredPeriods > 0
                                    ? (catchUpSummary.readyPeriods /
                                            catchUpSummary.requiredPeriods)
                                        .clamp(0.0, 1.0)
                                    : 1.0,
                                minHeight: 6,
                                backgroundColor: c.surfaceContainerHigh,
                                valueColor:
                                    AlwaysStoppedAnimation(c.primary),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],

                  // Compact Availability Banner (Day view only!)
                  PaperCard(
                    color: c.plannerNote,
                    padding: const EdgeInsets.all(12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Icon(Icons.schedule, size: 17, color: c.primary),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                '${_dayTypeLabels[dayType] ?? dayType} · ${ColomboTime.formatMinutesOfDay(startMin)}–${ColomboTime.formatMinutesOfDay(endMin)}',
                                overflow: TextOverflow.ellipsis,
                                style: TrululuTypography.labelSm(context,
                                    color: c.onSurface),
                              ),
                            ),
                            TextButton(
                              onPressed: () =>
                                  setState(() => _availOpen = !_availOpen),
                              child: Text(_availOpen ? 'Hide' : 'Edit'),
                            ),
                          ],
                        ),
                        if (_availOpen) ...[
                          const Divider(),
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
                            onChanged: (v) =>
                                ctrl.setDayOverride(activeDate, v),
                          ),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            runSpacing: 6,
                            children: [
                              FilledButton.tonal(
                                onPressed: () =>
                                    _showConfirmAvailabilityDialog(
                                        context, activeDate),
                                child: const Text('Confirm hours'),
                              ),
                              OutlinedButton(
                                onPressed: () => _showAddCommitmentDialog(
                                    context, activeDate),
                                child: const Text('Add weekly class'),
                              ),
                              if (!ctrl.fixedScheduleLoaded)
                                OutlinedButton.icon(
                                  onPressed: () async {
                                    await ClassNotificationService.instance
                                        .requestPermission();
                                    final added =
                                        await ctrl.loadFixedWeeklySchedule();
                                    if (context.mounted) {
                                      ScaffoldMessenger.of(context)
                                          .showSnackBar(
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
                                  icon:
                                      const Icon(Icons.event_repeat, size: 15),
                                  label: const Text('Load fixed schedule'),
                                ),
                            ],
                          ),
                        ],
                      ],
                    ),
                  ),

                  const SizedBox(height: 10),

                  // Summary Metrics Strip
                  PaperCard(
                    color: c.surfaceContainerLow,
                    padding: const EdgeInsets.symmetric(
                        horizontal: 12, vertical: 10),
                    child: Row(
                      children: [
                        Expanded(
                          child: _PlannerStat(
                              label: 'Planned', value: '${plannedMinutes}m'),
                        ),
                        Expanded(
                          child: _PlannerStat(
                              label: 'Logged', value: '${loggedMinutes}m'),
                        ),
                        Expanded(
                          child: _PlannerStat(
                              label: 'Free', value: '${freeMinutesTotal}m'),
                        ),
                        Expanded(
                          child: _PlannerStat(
                            label: 'Budget left',
                            value: budgetMin != null
                                ? '${(budgetMin - loggedMinutes).clamp(0, 1440)}m'
                                : '—',
                          ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 10),

                  // Quick Top Actions (Add study | Auto-plan | Hide done)
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      FilledButton.icon(
                        onPressed: () => _showStudyTaskDialog(
                          context,
                          defaultDate: activeDate,
                          prefillStartMinute: freeGaps.firstOrNull?.start,
                        ),
                        icon: const Icon(Icons.add, size: 17),
                        label: const Text('Add study'),
                      ),
                      OutlinedButton.icon(
                        onPressed: () =>
                            setState(() => _replanOpen = !_replanOpen),
                        icon: const Icon(Icons.auto_awesome, size: 16),
                        label: const Text('Auto-plan'),
                      ),
                      if (unfinishedTasksCount > 0 &&
                          activeDate.compareTo(ctrl.today) <= 0)
                        OutlinedButton(
                          onPressed: () async {
                            final nextDay = ColomboTime.shiftDay(
                                activeDate, 1);
                            final count =
                                await ctrl.rollForwardUnfinishedTasks(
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
                          child: const Text('Roll → tomorrow'),
                        ),
                      FilterChip(
                        label: const Text('Hide done'),
                        selected: _hideCompleted,
                        onSelected: (v) => setState(() => _hideCompleted = v),
                      ),
                    ],
                  ),

                  // Smart Multi-Task Auto-Plan Preview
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

                  const SizedBox(height: 12),

                  // Unified Chronological Timeline
                  for (final entry in timelineItems) ...[
                    entry.widget,
                    const SizedBox(height: 8),
                  ],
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
                            '${catchUpSummary.readyPeriods} / ${catchUpSummary.totalPeriods}p ready · ${catchUpSummary.remainingHours}h left · ${catchUpSummary.feasibility}',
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

class _PlannerStat extends StatelessWidget {
  const _PlannerStat({required this.label, required this.value});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return Column(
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
