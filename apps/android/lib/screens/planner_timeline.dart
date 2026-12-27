import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../models/al_logic.dart';
import '../models/record_models.dart';
import '../theme/trululu_theme.dart';

/// A single unified, deduplicated entry placed on the Planner day hour grid.
class TimelineBlockData {
  const TimelineBlockData({
    required this.id,
    required this.title,
    required this.startMinute,
    required this.durationMinutes,
    required this.accentColor,
    required this.isDone,
    required this.isOverdue,
    this.subtitle,
    this.timeBadge,
    this.isClass = false,
    this.isLocked = false,
    this.hasConflict = false,
    this.dragTask,
    this.onTap,
    this.onStart,
    this.onReschedule,
    this.onToggleDone,
    this.onAction,
    this.actionLabel,
  });

  final String id;
  final String title;
  final int startMinute;
  final int durationMinutes;
  final Color accentColor;
  final bool isDone;
  final bool isOverdue;
  final String? subtitle;
  final String? timeBadge;
  final bool isClass;
  final bool isLocked;
  final bool hasConflict;
  final StudyRecord? dragTask;
  final VoidCallback? onTap;
  final VoidCallback? onStart;
  final VoidCallback? onReschedule;
  final VoidCallback? onToggleDone;
  final VoidCallback? onAction;
  final String? actionLabel;
}

/// Clean horizontal 7-day circular date strip inspired by Timezy / Task Schedule.
class PlannerWeekStrip extends StatelessWidget {
  const PlannerWeekStrip({
    super.key,
    required this.activeDate,
    required this.today,
    required this.datesWithItems,
    required this.onSelectDate,
  });

  final String activeDate;
  final String today;
  final Set<String> datesWithItems;
  final ValueChanged<String> onSelectDate;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final weekStart = ColomboTime.weekStart(activeDate);
    final days = List.generate(7, (i) => ColomboTime.shiftDay(weekStart, i));
    const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

    return Row(
      children: [
        for (var i = 0; i < 7; i++) ...[
          Expanded(
            child: InkWell(
              borderRadius: BorderRadius.circular(18),
              onTap: () => onSelectDate(days[i]),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Column(
                  children: [
                    Text(
                      letters[i],
                      style: TrululuTypography.labelSm(
                        context,
                        color: days[i] == activeDate
                            ? c.onSurface
                            : c.onSurfaceVariant,
                      ).copyWith(fontWeight: FontWeight.w600, fontSize: 11),
                    ),
                    const SizedBox(height: 6),
                    AnimatedContainer(
                      duration: const Duration(milliseconds: 180),
                      width: 36,
                      height: 36,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: days[i] == activeDate
                            ? c.onSurface
                            : days[i] == today
                                ? c.primaryContainer
                                : c.surfaceContainerHigh.withValues(alpha: 0.7),
                        border: days[i] == today && days[i] != activeDate
                            ? Border.all(color: c.primary, width: 1.4)
                            : null,
                      ),
                      child: Text(
                        days[i].substring(8, 10).replaceFirst(RegExp(r'^0'), ''),
                        style: TrululuTypography.monoSm(
                          context,
                          color: days[i] == activeDate
                              ? c.surface
                              : c.onSurface,
                        ).copyWith(fontWeight: FontWeight.w700, fontSize: 12),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Container(
                      width: 4,
                      height: 4,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: datesWithItems.contains(days[i])
                            ? (days[i] == activeDate ? c.primary : c.success)
                            : Colors.transparent,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ],
    );
  }
}

/// Compact Timezy-inspired summary row of 4 rounded mini stat tiles.
class PlannerSummaryRow extends StatelessWidget {
  const PlannerSummaryRow({
    super.key,
    required this.plannedMinutes,
    required this.loggedMinutes,
    required this.freeMinutes,
    required this.budgetLeftMinutes,
  });

  final int plannedMinutes;
  final int loggedMinutes;
  final int freeMinutes;
  final int? budgetLeftMinutes;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    Widget pill(String label, String value, Color tint) => Expanded(
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
            decoration: BoxDecoration(
              color: c.surfaceContainerLow,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: c.outlineVariant),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      width: 6,
                      height: 6,
                      decoration: BoxDecoration(
                        color: tint,
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 5),
                    Flexible(
                      child: Text(
                        label,
                        overflow: TextOverflow.ellipsis,
                        style: TrululuTypography.labelSm(context)
                            .copyWith(fontSize: 10.5),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  value,
                  overflow: TextOverflow.ellipsis,
                  style: TrululuTypography.titleMd(context).copyWith(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ],
            ),
          ),
        );

    return Row(
      children: [
        pill('Planned', '${plannedMinutes}m', const Color(0xFFD97706)),
        const SizedBox(width: 6),
        pill('Logged', '${loggedMinutes}m', c.success),
        const SizedBox(width: 6),
        pill('Free', '${freeMinutes}m', c.primary),
        const SizedBox(width: 6),
        pill(
          'Budget',
          budgetLeftMinutes != null ? '${budgetLeftMinutes}m' : '—',
          const Color(0xFF7C3AED),
        ),
      ],
    );
  }
}

/// Sleek horizontal tray of unscheduled flexible tasks (long-press to drag onto
/// any 30-min slot on [PlannerDayTimeline]).
class FlexibleTasksTray extends StatelessWidget {
  const FlexibleTasksTray({
    super.key,
    required this.items,
  });

  final List<TimelineBlockData> items;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    if (items.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Text(
              'Flexible · hold & drag to schedule',
              style: TrululuTypography.labelSm(context),
            ),
            const Spacer(),
            Text(
              '${items.length}',
              style: TrululuTypography.monoSm(context, color: c.primary),
            ),
          ],
        ),
        const SizedBox(height: 6),
        for (final item in items) ...[
          _buildChip(context, item),
          const SizedBox(height: 6),
        ],
      ],
    );
  }

  Widget _buildChip(BuildContext context, TimelineBlockData item) {
    final card = _TimelinePillCard(data: item, compact: true);
    if (item.dragTask != null && !item.isDone) {
      return LongPressDraggable<StudyRecord>(
        data: item.dragTask!,
        delay: const Duration(milliseconds: 220),
        onDragStarted: () => HapticFeedback.mediumImpact(),
        feedback: Material(
          color: Colors.transparent,
          child: SizedBox(
            width: 260,
            child: Opacity(opacity: 0.92, child: card),
          ),
        ),
        childWhenDragging: Opacity(opacity: 0.35, child: card),
        child: card,
      );
    }
    return card;
  }
}

/// True proportional hourly timeline with:
/// - left monospace time labels + hairline grid
/// - 30-min [DragTarget] drop zones for silky long-press drag-and-drop
/// - clean pill cards (soft pastel tint; muted gray when done; NO checkboxes!)
/// - small reschedule icon button on overdue undone tasks
/// - live-moving red current-time line (updates whenever [nowMinute] changes)
class PlannerDayTimeline extends StatelessWidget {
  const PlannerDayTimeline({
    super.key,
    required this.gridStartMinute,
    required this.gridEndMinute,
    required this.isToday,
    required this.nowMinute,
    required this.blocks,
    required this.onDropTask,
    required this.onTapEmptySlot,
  });

  final int gridStartMinute;
  final int gridEndMinute;
  final bool isToday;
  final int nowMinute;
  final List<TimelineBlockData> blocks;
  final Future<void> Function(StudyRecord task, int targetStartMinute)
      onDropTask;
  final void Function(int startMinute) onTapEmptySlot;

  static const double _pxPerMinute = 1.25; // 75px per hour (airy & readable)
  static const double _axisWidth = 48.0;
  static const double _minCardHeight = 52.0;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final safeStart = (gridStartMinute ~/ 60) * 60;
    final safeEnd = math.max(safeStart + 120, ((gridEndMinute + 59) ~/ 60) * 60);
    final totalMinutes = safeEnd - safeStart;
    final totalHeight = totalMinutes * _pxPerMinute;
    final slotCount = totalMinutes ~/ 30;

    // Sort blocks chronologically and nudge exact overlaps slightly side-offset
    // or vertically so no card hides another.
    final sorted = List<TimelineBlockData>.from(blocks)
      ..sort((a, b) => a.startMinute.compareTo(b.startMinute));

    // Compute collision-free visual Y positions while preserving true chronology.
    final placed = <({TimelineBlockData data, double top, double height})>[];
    double lastBottom = -100;
    for (final b in sorted) {
      final rawTop = ((b.startMinute - safeStart) * _pxPerMinute)
          .clamp(0.0, totalHeight - _minCardHeight);
      final rawHeight = math.max(_minCardHeight, b.durationMinutes * _pxPerMinute - 4);
      final top = rawTop < lastBottom + 4 ? lastBottom + 4 : rawTop;
      final clampedHeight = math.min(rawHeight, math.max(_minCardHeight, 220.0));
      placed.add((data: b, top: top, height: clampedHeight));
      lastBottom = top + clampedHeight;
    }
    final canvasHeight = math.max(totalHeight, lastBottom + 16);

    final showNowLine = isToday && nowMinute >= safeStart && nowMinute <= safeEnd;
    final nowTop = (nowMinute - safeStart) * _pxPerMinute;

    return Container(
      padding: const EdgeInsets.fromLTRB(6, 12, 8, 12),
      decoration: BoxDecoration(
        color: c.surfaceContainerLow,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: c.outlineVariant),
        boxShadow: [
          BoxShadow(
            color: c.shadowColor.withValues(alpha: 0.06),
            blurRadius: 12,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: SizedBox(
        height: canvasHeight,
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            // 1. Hour lines & labels
            for (var m = safeStart; m <= safeEnd; m += 60)
              Positioned(
                left: 0,
                right: 0,
                top: (m - safeStart) * _pxPerMinute,
                child: Row(
                  children: [
                    SizedBox(
                      width: _axisWidth,
                      child: Transform.translate(
                        offset: const Offset(0, -7),
                        child: Text(
                          ColomboTime.formatMinutesOfDay(m),
                          style: TrululuTypography.monoSm(
                            context,
                            color: c.onSurfaceVariant.withValues(alpha: 0.72),
                          ).copyWith(fontSize: 10),
                        ),
                      ),
                    ),
                    Expanded(
                      child: Container(
                        height: 1,
                        color: c.outlineVariant.withValues(alpha: 0.65),
                      ),
                    ),
                  ],
                ),
              ),

            // 2. Interactive 30-minute DragTarget & quick-add drop zones
            for (var i = 0; i < slotCount; i++)
              Positioned(
                left: _axisWidth + 4,
                right: 0,
                top: i * 30 * _pxPerMinute,
                height: 30 * _pxPerMinute,
                child: _TimeSlotDropZone(
                  minuteOfDay: safeStart + i * 30,
                  onTap: () => onTapEmptySlot(safeStart + i * 30),
                  onDrop: (task) => onDropTask(task, safeStart + i * 30),
                ),
              ),

            // 3. Placed timeline cards
            for (final p in placed)
              Positioned(
                left: _axisWidth + 6,
                right: 0,
                top: p.top,
                height: p.height,
                child: _buildDraggableBlock(context, p.data),
              ),

            // 4. Live-moving red "Now" indicator line (always on top!)
            if (showNowLine)
              Positioned(
                left: 0,
                right: 0,
                top: nowTop - 9,
                child: IgnorePointer(
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 5, vertical: 1.5),
                        decoration: BoxDecoration(
                          color: c.error,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          ColomboTime.formatMinutesOfDay(nowMinute),
                          style: TrululuTypography.monoSm(
                            context,
                            color: Colors.white,
                          ).copyWith(
                            fontSize: 9.5,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      const SizedBox(width: 2),
                      Container(
                        width: 8,
                        height: 8,
                        decoration: BoxDecoration(
                          color: c.error,
                          shape: BoxShape.circle,
                        ),
                      ),
                      Expanded(
                        child: Container(
                          height: 2,
                          decoration: BoxDecoration(
                            color: c.error,
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildDraggableBlock(BuildContext context, TimelineBlockData data) {
    final card = _TimelinePillCard(data: data, compact: false);
    if (data.dragTask != null && !data.isDone) {
      return LongPressDraggable<StudyRecord>(
        data: data.dragTask!,
        delay: const Duration(milliseconds: 220),
        onDragStarted: () => HapticFeedback.mediumImpact(),
        feedback: Material(
          color: Colors.transparent,
          child: SizedBox(
            width: 260,
            child: Opacity(opacity: 0.92, child: card),
          ),
        ),
        childWhenDragging: Opacity(opacity: 0.25, child: card),
        child: card,
      );
    }
    return card;
  }
}

class _TimeSlotDropZone extends StatelessWidget {
  const _TimeSlotDropZone({
    required this.minuteOfDay,
    required this.onTap,
    required this.onDrop,
  });

  final int minuteOfDay;
  final VoidCallback onTap;
  final Future<void> Function(StudyRecord task) onDrop;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return DragTarget<StudyRecord>(
      onWillAcceptWithDetails: (_) => true,
      onAcceptWithDetails: (details) => onDrop(details.data),
      builder: (ctx, candidate, _) {
        final hovering = candidate.isNotEmpty;
        return GestureDetector(
          behavior: HitTestBehavior.translucent,
          onTap: onTap,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 120),
            alignment: Alignment.centerLeft,
            padding: const EdgeInsets.symmetric(horizontal: 10),
            decoration: hovering
                ? BoxDecoration(
                    color: c.primary.withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: c.primary, width: 1.4),
                  )
                : null,
            child: hovering
                ? Text(
                    'Drop at ${ColomboTime.formatMinutesOfDay(minuteOfDay)}',
                    style: TrululuTypography.labelSm(ctx, color: c.primary)
                        .copyWith(fontWeight: FontWeight.w700),
                  )
                : null,
          ),
        );
      },
    );
  }
}

/// Clean rounded pastel pill card inspired by Timezy / Task Schedule.
/// Done tiles become softly grayed-out (no chunky checkboxes, no strikethrough).
class _TimelinePillCard extends StatelessWidget {
  const _TimelinePillCard({required this.data, required this.compact});

  final TimelineBlockData data;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final bgColor = data.isDone
        ? (c.isDark
            ? c.surfaceContainerHigh.withValues(alpha: 0.65)
            : const Color(0xFFF0EFEA))
        : data.isClass
            ? c.plannerLavender
            : data.accentColor.withValues(alpha: c.isDark ? 0.22 : 0.16);
    final borderColor = data.hasConflict
        ? c.error
        : data.isDone
            ? c.outlineVariant.withValues(alpha: 0.8)
            : data.accentColor.withValues(alpha: c.isDark ? 0.45 : 0.35);
    final titleColor =
        data.isDone ? c.onSurfaceVariant : c.onSurface;

    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: data.onTap,
        child: Container(
          padding: EdgeInsets.symmetric(
            horizontal: 11,
            vertical: compact ? 9 : 7,
          ),
          decoration: BoxDecoration(
            color: bgColor,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: borderColor, width: data.hasConflict ? 1.4 : 1),
          ),
          child: Row(
            children: [
              // Accent bar / tiny status dot (no chunky checkbox!)
              if (data.isDone)
                GestureDetector(
                  onTap: data.onToggleDone,
                  child: Container(
                    width: 18,
                    height: 18,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: c.outlineVariant.withValues(alpha: 0.9),
                    ),
                    child: Icon(
                      Icons.check_rounded,
                      size: 12,
                      color: c.onSurfaceVariant,
                    ),
                  ),
                )
              else
                GestureDetector(
                  onTap: data.onToggleDone,
                  child: Container(
                    width: 4,
                    height: compact ? 24 : 30,
                    decoration: BoxDecoration(
                      color: data.accentColor,
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                ),
              const SizedBox(width: 9),

              // Title & compact meta line
              Expanded(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        if (data.isLocked) ...[
                          Icon(Icons.lock_rounded,
                              size: 11, color: titleColor),
                          const SizedBox(width: 3),
                        ],
                        Expanded(
                          child: Text(
                            data.title,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TrululuTypography.titleMd(
                              context,
                              color: titleColor,
                            ).copyWith(
                              fontSize: 13.5,
                              fontWeight: data.isDone
                                  ? FontWeight.w500
                                  : FontWeight.w700,
                            ),
                          ),
                        ),
                      ],
                    ),
                    if (data.subtitle != null && data.subtitle!.isNotEmpty)
                      Text(
                        data.subtitle!,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TrululuTypography.labelSm(
                          context,
                          color: data.hasConflict
                              ? c.error
                              : data.isOverdue && !data.isDone
                                  ? c.error.withValues(alpha: 0.85)
                                  : c.onSurfaceVariant,
                        ).copyWith(fontSize: 10.5),
                      ),
                  ],
                ),
              ),

              const SizedBox(width: 6),

              // Compact right-side time pill
              if (data.timeBadge != null)
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                  decoration: BoxDecoration(
                    color: data.isDone
                        ? c.surfaceContainerLow.withValues(alpha: 0.65)
                        : c.surfaceContainerLow.withValues(alpha: 0.9),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    data.timeBadge!,
                    style: TrululuTypography.monoSm(
                      context,
                      color: data.isDone ? c.onSurfaceVariant : c.onSurface,
                    ).copyWith(fontSize: 9.5, fontWeight: FontWeight.w600),
                  ),
                ),

              // Small Reschedule icon button on overdue undone items
              if (data.isOverdue && !data.isDone && data.onReschedule != null)
                IconButton(
                  tooltip: 'Reschedule',
                  visualDensity: VisualDensity.compact,
                  padding: const EdgeInsets.all(4),
                  constraints:
                      const BoxConstraints(minWidth: 28, minHeight: 28),
                  icon: Icon(
                    Icons.event_repeat_rounded,
                    size: 16,
                    color: c.error,
                  ),
                  onPressed: data.onReschedule,
                ),

              // Compact Start play icon button for active undone tasks
              if (!data.isDone && data.onStart != null)
                IconButton(
                  tooltip: 'Start Focus',
                  visualDensity: VisualDensity.compact,
                  padding: const EdgeInsets.all(4),
                  constraints:
                      const BoxConstraints(minWidth: 28, minHeight: 28),
                  icon: Icon(
                    Icons.play_arrow_rounded,
                    size: 19,
                    color: data.accentColor,
                  ),
                  onPressed: data.onStart,
                ),

              // Optional compact class check-in button
              if (data.onAction != null && data.actionLabel != null) ...[
                const SizedBox(width: 4),
                InkWell(
                  borderRadius: BorderRadius.circular(999),
                  onTap: data.onAction,
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(
                      color: c.primary.withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      data.actionLabel!,
                      style: TrululuTypography.labelSm(context, color: c.primary)
                          .copyWith(fontSize: 10, fontWeight: FontWeight.w700),
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
