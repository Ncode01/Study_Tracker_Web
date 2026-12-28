import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../models/al_logic.dart';
import '../theme/trululu_theme.dart';

enum LineStrokeStyle { solid, dashed, dotted }

class ChartSeries {
  const ChartSeries({
    required this.label,
    required this.color,
    required this.values,
    this.style = LineStrokeStyle.solid,
    this.strokeWidth = 2.4,
    this.fillBelow = false,
  });

  final String label;
  final Color color;
  final List<double?> values;
  final LineStrokeStyle style;
  final double strokeWidth;
  final bool fillBelow;
}

class ChartReferenceLine {
  const ChartReferenceLine({
    required this.label,
    required this.value,
    required this.color,
    this.style = LineStrokeStyle.dashed,
  });

  final String label;
  final double value;
  final Color color;
  final LineStrokeStyle style;
}

class StackedLayer {
  const StackedLayer({
    required this.label,
    required this.color,
    required this.values,
  });

  final String label;
  final Color color;
  final List<double> values;
}

class BarSegment {
  const BarSegment({
    required this.label,
    required this.value,
    required this.color,
  });

  final String label;
  final double value;
  final Color color;
}

/// Interactive multi-series line graph supporting **solid actual lines**,
/// **dashed target lines**, **dotted projection lines**, horizontal reference
/// lines (`Best`, `Avg`, `Goal`), vertical `Today`/`Now` and `Deadline`
/// markers, and tap/drag crosshair inspection.
class MultiLineAnalyticsChart extends StatefulWidget {
  const MultiLineAnalyticsChart({
    super.key,
    required this.title,
    required this.subtitle,
    required this.dates,
    required this.series,
    this.labels,
    this.referenceLines = const [],
    this.unit = '',
    this.todayIndex,
    this.todayLabel = 'Today',
    this.deadlineIndex,
    this.deadlineLabel = 'Target',
    this.fixedMaxY,
    this.height = 200,
    this.isLive = false,
    this.animateLivePulse = false,
    this.liveBadgeLabel,
  });

  final String title;
  final String subtitle;
  final List<String> dates;
  final List<ChartSeries> series;
  final List<String>? labels;
  final List<ChartReferenceLine> referenceLines;
  final String unit;
  final int? todayIndex;
  final String todayLabel;
  final int? deadlineIndex;
  final String deadlineLabel;
  final double? fixedMaxY;
  final double height;
  /// Shows a crisp `LIVE` badge & endpoint dot at `todayIndex` of series 0.
  final bool isLive;
  /// Continuously pulses the live indicator while an active study timer runs.
  final bool animateLivePulse;
  final String? liveBadgeLabel;

  @override
  State<MultiLineAnalyticsChart> createState() =>
      _MultiLineAnalyticsChartState();
}

class _MultiLineAnalyticsChartState extends State<MultiLineAnalyticsChart>
    with TickerProviderStateMixin {
  int? _hoverIndex;
  late final AnimationController _revealCtrl = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 620),
  )..forward();
  late final Animation<double> _revealCurve = CurvedAnimation(
    parent: _revealCtrl,
    curve: Curves.easeOutCubic,
  );
  AnimationController? _pulseCtrl;

  @override
  void initState() {
    super.initState();
    _syncPulse();
  }

  void _syncPulse() {
    if (widget.isLive && widget.animateLivePulse) {
      _pulseCtrl ??= AnimationController(
        vsync: this,
        duration: const Duration(milliseconds: 1600),
      )..repeat();
    } else {
      _pulseCtrl?.dispose();
      _pulseCtrl = null;
    }
  }

  @override
  void dispose() {
    _revealCtrl.dispose();
    _pulseCtrl?.dispose();
    super.dispose();
  }

  List<String> get _axisLabels => widget.labels ?? widget.dates;

  @override
  void didUpdateWidget(covariant MultiLineAnalyticsChart oldWidget) {
    super.didUpdateWidget(oldWidget);
    final len = _axisLabels.length;
    if (_hoverIndex != null && (len == 0 || _hoverIndex! >= len)) {
      _hoverIndex = null;
    } else if (oldWidget.labels != widget.labels &&
        (oldWidget.labels?.length != widget.labels?.length)) {
      _hoverIndex = null;
    }
    if (oldWidget.isLive != widget.isLive ||
        oldWidget.animateLivePulse != widget.animateLivePulse) {
      _syncPulse();
    }
    // Replay gentle stroke reveal when switching series count / timeframe.
    if (oldWidget.dates.length != widget.dates.length ||
        oldWidget.title != widget.title) {
      _revealCtrl.forward(from: 0.0);
    }
  }

  String _formatAxisLabel(int idx) => widget.labels != null
      ? widget.labels![idx]
      : ColomboTime.formatDayMonth(widget.dates[idx]);

  double _computeMaxY() {
    if (widget.fixedMaxY != null && widget.fixedMaxY! > 0) {
      return widget.fixedMaxY!;
    }
    var m = 0.0;
    for (final s in widget.series) {
      for (final v in s.values) {
        if (v != null && v > m) m = v;
      }
    }
    for (final r in widget.referenceLines) {
      if (r.value > m) m = r.value;
    }
    if (m <= 0) return widget.unit == '%' ? 10 : 4;
    if (widget.unit == '%' && m >= 80) return 100;
    final padded = m * 1.25;
    final double step;
    if (padded <= 2) {
      step = 0.5;
    } else if (padded <= 6) {
      step = 1;
    } else if (padded <= 10) {
      step = 2;
    } else if (padded <= 25) {
      step = 5;
    } else if (padded <= 100) {
      step = 10;
    } else if (padded <= 250) {
      step = 50;
    } else {
      step = 100;
    }
    final nice = (padded / step).ceil() * step;
    if (widget.unit == '%' && nice > 100) return 100;
    return nice;
  }

  void _updateHover(Offset localPos, double chartWidth) {
    final labels = _axisLabels;
    if (labels.length < 2 || chartWidth <= 0) return;
    const padLeft = 40.0;
    const padRight = 10.0;
    final usable = math.max(1.0, chartWidth - padLeft - padRight);
    final t = ((localPos.dx - padLeft) / usable).clamp(0.0, 1.0);
    final idx = (t * (labels.length - 1)).round();
    if (idx != _hoverIndex) {
      setState(() => _hoverIndex = idx);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final maxY = _computeMaxY();
    final labels = _axisLabels;

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: c.surfaceContainerLow,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: c.outline.withValues(alpha: 0.85)),
        boxShadow: [
          BoxShadow(
            color: c.shadowColor.withValues(alpha: c.isDark ? 0.24 : 0.08),
            blurRadius: 18,
            offset: const Offset(0, 6),
          ),
          BoxShadow(
            color: c.shadowColor.withValues(alpha: 0.04),
            blurRadius: 2,
            offset: const Offset(0, 1),
          ),
        ],
      ),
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
                    Text(widget.title, style: TrululuTypography.titleMd(context)),
                    const SizedBox(height: 2),
                    Text(widget.subtitle,
                        style: TrululuTypography.labelSm(context)),
                  ],
                ),
              ),
              if (widget.isLive) ...[
                const SizedBox(width: 8),
                _LivePulseBadge(
                  label: widget.liveBadgeLabel ?? 'LIVE',
                  color: c.success,
                  pulse: _pulseCtrl,
                ),
              ],
            ],
          ),
          const SizedBox(height: 12),

          AnimatedSize(
            duration: const Duration(milliseconds: 180),
            curve: Curves.easeOutCubic,
            child: (_hoverIndex != null && _hoverIndex! < labels.length)
                ? GestureDetector(
                    onTap: () => setState(() => _hoverIndex = null),
                    child: Container(
                      width: double.infinity,
                      padding: const EdgeInsets.symmetric(
                          horizontal: 10, vertical: 7),
                      margin: const EdgeInsets.only(bottom: 10),
                      decoration: BoxDecoration(
                        color: c.plannerLavender,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: c.outlineVariant),
                      ),
                      child: Wrap(
                        spacing: 10,
                        runSpacing: 4,
                        children: [
                          Text(
                            _formatAxisLabel(_hoverIndex!),
                            style: TrululuTypography.monoSm(context,
                                color: c.primary),
                          ),
                          for (final s in widget.series)
                            if (_hoverIndex! < s.values.length &&
                                s.values[_hoverIndex!] != null)
                              Text(
                                '${s.label}: ${_fmt(s.values[_hoverIndex!]!)}${widget.unit}',
                                style: TrululuTypography.labelSm(
                                  context,
                                  color: s.color,
                                ),
                              ),
                        ],
                      ),
                    ),
                  )
                : const SizedBox.shrink(),
          ),

          LayoutBuilder(
            builder: (ctx, constraints) {
              final listenables = <Listenable>[
                _revealCurve,
                ?_pulseCtrl,
              ];
              return GestureDetector(
                onTapDown: (d) =>
                    _updateHover(d.localPosition, constraints.maxWidth),
                onHorizontalDragUpdate: (d) =>
                    _updateHover(d.localPosition, constraints.maxWidth),
                child: RepaintBoundary(
                  child: AnimatedBuilder(
                    animation: Listenable.merge(listenables),
                    builder: (_, _) => SizedBox(
                      width: constraints.maxWidth,
                      height: widget.height,
                      child: CustomPaint(
                        painter: _MultiLinePainter(
                          labels: labels,
                          useDateFormatting: widget.labels == null,
                          series: widget.series,
                          referenceLines: widget.referenceLines,
                          maxY: maxY,
                          unit: widget.unit,
                          todayIndex: widget.todayIndex,
                          todayLabel: widget.todayLabel,
                          deadlineIndex: widget.deadlineIndex,
                          deadlineLabel: widget.deadlineLabel,
                          hoverIndex: _hoverIndex,
                          revealProgress: _revealCurve.value,
                          pulsePhase: _pulseCtrl?.value ?? -1,
                          gridColor: c.outlineVariant,
                          labelColor: c.onSurfaceVariant,
                          todayColor: c.primary,
                          deadlineColor: c.error,
                        ),
                      ),
                    ),
                  ),
                ),
              );
            },
          ),

          const SizedBox(height: 10),

          Wrap(
            spacing: 12,
            runSpacing: 6,
            children: [
              for (final s in widget.series)
                _LegendItem(color: s.color, label: s.label, style: s.style),
              for (final r in widget.referenceLines)
                _LegendItem(color: r.color, label: r.label, style: r.style),
            ],
          ),
        ],
      ),
    );
  }

  String _fmt(double v) =>
      v == v.roundToDouble() ? v.toInt().toString() : v.toStringAsFixed(1);
}

/// Clean flat stacked area chart matching [MultiLineAnalyticsChart] styling.
class StackedAreaAnalyticsChart extends StatefulWidget {
  const StackedAreaAnalyticsChart({
    super.key,
    required this.title,
    required this.subtitle,
    required this.dates,
    required this.layers,
    this.unit = 'h',
    this.height = 190,
  });

  final String title;
  final String subtitle;
  final List<String> dates;
  final List<StackedLayer> layers;
  final String unit;
  final double height;

  @override
  State<StackedAreaAnalyticsChart> createState() =>
      _StackedAreaAnalyticsChartState();
}

class _StackedAreaAnalyticsChartState extends State<StackedAreaAnalyticsChart>
    with SingleTickerProviderStateMixin {
  int? _hoverIndex;
  late final AnimationController _revealCtrl = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 580),
  )..forward();
  late final Animation<double> _revealCurve = CurvedAnimation(
    parent: _revealCtrl,
    curve: Curves.easeOutCubic,
  );

  @override
  void dispose() {
    _revealCtrl.dispose();
    super.dispose();
  }

  @override
  void didUpdateWidget(covariant StackedAreaAnalyticsChart oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (_hoverIndex != null && _hoverIndex! >= widget.dates.length) {
      _hoverIndex = null;
    }
    if (oldWidget.dates.length != widget.dates.length) {
      _revealCtrl.forward(from: 0.0);
    }
  }

  double _computeMaxY() {
    var m = 0.0;
    for (var i = 0; i < widget.dates.length; i++) {
      var sum = 0.0;
      for (final l in widget.layers) {
        if (i < l.values.length) sum += math.max(0.0, l.values[i]);
      }
      if (sum > m) m = sum;
    }
    if (m <= 0) return 4;
    final padded = m * 1.25;
    final step = padded <= 4 ? 1.0 : (padded <= 12 ? 2.0 : 4.0);
    return (padded / step).ceil() * step;
  }

  void _updateHover(Offset localPos, double chartWidth) {
    if (widget.dates.length < 2 || chartWidth <= 0) return;
    const padLeft = 40.0;
    const padRight = 10.0;
    final usable = math.max(1.0, chartWidth - padLeft - padRight);
    final t = ((localPos.dx - padLeft) / usable).clamp(0.0, 1.0);
    final idx = (t * (widget.dates.length - 1)).round();
    if (idx != _hoverIndex) setState(() => _hoverIndex = idx);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final maxY = _computeMaxY();

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: c.surfaceContainerLow,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: c.outline.withValues(alpha: 0.85)),
        boxShadow: [
          BoxShadow(
            color: c.shadowColor.withValues(alpha: c.isDark ? 0.24 : 0.08),
            blurRadius: 18,
            offset: const Offset(0, 6),
          ),
          BoxShadow(
            color: c.shadowColor.withValues(alpha: 0.04),
            blurRadius: 2,
            offset: const Offset(0, 1),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(widget.title, style: TrululuTypography.titleMd(context)),
          const SizedBox(height: 2),
          Text(widget.subtitle, style: TrululuTypography.labelSm(context)),
          const SizedBox(height: 12),
          if (_hoverIndex != null && _hoverIndex! < widget.dates.length) ...[
            GestureDetector(
              onTap: () => setState(() => _hoverIndex = null),
              child: Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                margin: const EdgeInsets.only(bottom: 10),
                decoration: BoxDecoration(
                  color: c.plannerLavender,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: c.outlineVariant),
                ),
                child: Wrap(
                  spacing: 10,
                  runSpacing: 4,
                  children: [
                    Text(
                      ColomboTime.formatDayMonth(widget.dates[_hoverIndex!]),
                      style:
                          TrululuTypography.monoSm(context, color: c.primary),
                    ),
                    for (final l in widget.layers)
                      if (_hoverIndex! < l.values.length)
                        Text(
                          '${l.label}: ${l.values[_hoverIndex!].toStringAsFixed(1)}${widget.unit}',
                          style: TrululuTypography.labelSm(
                            context,
                            color: l.color,
                          ),
                        ),
                  ],
                ),
              ),
            ),
          ],
          LayoutBuilder(
            builder: (ctx, constraints) => GestureDetector(
              onTapDown: (d) =>
                  _updateHover(d.localPosition, constraints.maxWidth),
              onHorizontalDragUpdate: (d) =>
                  _updateHover(d.localPosition, constraints.maxWidth),
              child: RepaintBoundary(
                child: AnimatedBuilder(
                  animation: _revealCurve,
                  builder: (_, _) => SizedBox(
                    width: constraints.maxWidth,
                    height: widget.height,
                    child: CustomPaint(
                      painter: _StackedAreaPainter(
                        dates: widget.dates,
                        layers: widget.layers,
                        maxY: maxY,
                        unit: widget.unit,
                        hoverIndex: _hoverIndex,
                        revealProgress: _revealCurve.value,
                        gridColor: c.outlineVariant,
                        labelColor: c.onSurfaceVariant,
                        todayColor: c.primary,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 12,
            runSpacing: 6,
            children: [
              for (final l in widget.layers)
                _LegendItem(
                  color: l.color,
                  label: l.label,
                  style: LineStrokeStyle.solid,
                ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Clean flat rounded stacked horizontal bar.
class StackedSegmentBar extends StatelessWidget {
  const StackedSegmentBar({
    super.key,
    required this.segments,
    this.height = 10,
  });

  final List<BarSegment> segments;
  final double height;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final visible = segments.where((s) => s.value > 0).toList();
    return ClipRRect(
      borderRadius: BorderRadius.circular(999),
      child: Container(
        height: height,
        color: c.surfaceContainerHigh,
        child: visible.isEmpty
            ? const SizedBox.shrink()
            : Row(
                children: [
                  for (final s in visible)
                    Expanded(
                      flex: (s.value * 100).round().clamp(1, 100000),
                      child: Container(color: s.color),
                    ),
                ],
              ),
      ),
    );
  }
}

class _LivePulseBadge extends StatelessWidget {
  const _LivePulseBadge({
    required this.label,
    required this.color,
    required this.pulse,
  });

  final String label;
  final Color color;
  final AnimationController? pulse;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3.5),
      decoration: BoxDecoration(
        color: color.withValues(alpha: c.isDark ? 0.20 : 0.12),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: color.withValues(alpha: 0.45)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          SizedBox(
            width: 10,
            height: 10,
            child: pulse == null
                ? Center(
                    child: Container(
                      width: 6,
                      height: 6,
                      decoration: BoxDecoration(
                        color: color,
                        shape: BoxShape.circle,
                      ),
                    ),
                  )
                : AnimatedBuilder(
                    animation: pulse!,
                    builder: (_, _) {
                      final t = pulse!.value;
                      return Stack(
                        alignment: Alignment.center,
                        children: [
                          Container(
                            width: 6 + t * 6,
                            height: 6 + t * 6,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: color.withValues(alpha: (1 - t) * 0.45),
                            ),
                          ),
                          Container(
                            width: 6,
                            height: 6,
                            decoration: BoxDecoration(
                              color: color,
                              shape: BoxShape.circle,
                            ),
                          ),
                        ],
                      );
                    },
                  ),
          ),
          const SizedBox(width: 5),
          Text(
            label,
            style: TrululuTypography.monoSm(context, color: color).copyWith(
              fontSize: 9.5,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.5,
            ),
          ),
        ],
      ),
    );
  }
}

class _LegendItem extends StatelessWidget {
  const _LegendItem({
    required this.color,
    required this.label,
    required this.style,
  });

  final Color color;
  final String label;
  final LineStrokeStyle style;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        SizedBox(
          width: 18,
          height: 6,
          child: CustomPaint(
            painter: _LegendLinePainter(color: color, style: style),
          ),
        ),
        const SizedBox(width: 5),
        Text(
          label,
          style: TrululuTypography.labelSm(context, color: c.onSurfaceVariant),
        ),
      ],
    );
  }
}

class _LegendLinePainter extends CustomPainter {
  const _LegendLinePainter({required this.color, required this.style});
  final Color color;
  final LineStrokeStyle style;

  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()
      ..color = color
      ..strokeWidth = 2.4
      ..strokeCap = StrokeCap.round;
    final y = size.height / 2;
    switch (style) {
      case LineStrokeStyle.solid:
        canvas.drawLine(Offset(0, y), Offset(size.width, y), p);
      case LineStrokeStyle.dashed:
        canvas.drawLine(Offset(0, y), Offset(6, y), p);
        canvas.drawLine(Offset(10, y), Offset(size.width, y), p);
      case LineStrokeStyle.dotted:
        for (var x = 1.0; x < size.width; x += 5) {
          canvas.drawCircle(Offset(x, y), 1.4, p);
        }
    }
  }

  @override
  bool shouldRepaint(covariant _LegendLinePainter old) =>
      old.color != color || old.style != style;
}

class _MultiLinePainter extends CustomPainter {
  const _MultiLinePainter({
    required this.labels,
    required this.useDateFormatting,
    required this.series,
    required this.referenceLines,
    required this.maxY,
    required this.unit,
    required this.todayIndex,
    required this.todayLabel,
    required this.deadlineIndex,
    required this.deadlineLabel,
    required this.hoverIndex,
    required this.revealProgress,
    required this.pulsePhase,
    required this.gridColor,
    required this.labelColor,
    required this.todayColor,
    required this.deadlineColor,
  });

  final List<String> labels;
  final bool useDateFormatting;
  final List<ChartSeries> series;
  final List<ChartReferenceLine> referenceLines;
  final double maxY;
  final String unit;
  final int? todayIndex;
  final String todayLabel;
  final int? deadlineIndex;
  final String deadlineLabel;
  final int? hoverIndex;
  final double revealProgress;
  final double pulsePhase; // -1 when not live
  final Color gridColor;
  final Color labelColor;
  final Color todayColor;
  final Color deadlineColor;

  String _fmtLabel(int idx) =>
      useDateFormatting ? ColomboTime.formatDayMonth(labels[idx]) : labels[idx];

  @override
  void paint(Canvas canvas, Size size) {
    const padLeft = 40.0;
    const padRight = 10.0;
    const padTop = 14.0;
    const padBottom = 22.0;

    final chartW = math.max(1.0, size.width - padLeft - padRight);
    final chartH = math.max(1.0, size.height - padTop - padBottom);
    final count = labels.length;
    if (count < 2) return;

    double xFor(int i) => padLeft + (i / (count - 1)) * chartW;
    double yFor(double v) =>
        padTop + chartH - (v.clamp(0.0, maxY) / maxY) * chartH;

    // 1. Horizontal grid lines & Y labels
    const ticks = 4;
    final gridPaint = Paint()
      ..color = gridColor.withValues(alpha: 0.65)
      ..strokeWidth = 1;
    for (var i = 0; i <= ticks; i++) {
      final val = (maxY / ticks) * i;
      final y = yFor(val);
      canvas.drawLine(Offset(padLeft, y), Offset(padLeft + chartW, y), gridPaint);
      final label = val == val.roundToDouble()
          ? '${val.toInt()}$unit'
          : '${val.toStringAsFixed(1)}$unit';
      _drawText(
        canvas,
        label,
        Offset(2, y - 6),
        fontSize: 9.5,
        color: labelColor,
      );
    }

    // 2. Vertical Today/Now marker
    if (todayIndex != null && todayIndex! >= 0 && todayIndex! < count) {
      final x = xFor(todayIndex!);
      _drawDashedVertical(
        canvas,
        x,
        padTop,
        padTop + chartH,
        todayColor.withValues(alpha: 0.5),
      );
      _drawText(
        canvas,
        todayLabel,
        Offset((x - 14).clamp(padLeft, padLeft + chartW - 30), 0),
        fontSize: 9.5,
        color: todayColor,
      );
    }

    // 3. Vertical Deadline marker
    if (deadlineIndex != null &&
        deadlineIndex! >= 0 &&
        deadlineIndex! < count &&
        deadlineIndex != todayIndex) {
      final x = xFor(deadlineIndex!);
      _drawDashedVertical(
        canvas,
        x,
        padTop,
        padTop + chartH,
        deadlineColor.withValues(alpha: 0.55),
      );
      _drawText(
        canvas,
        deadlineLabel,
        Offset((x - 16).clamp(padLeft, padLeft + chartW - 34), 0),
        fontSize: 9.5,
        color: deadlineColor,
      );
    }

    // 4. Horizontal reference lines (measured width, collision-safe)
    final usedLabelYs = <double>[];
    final sortedRefs = List<ChartReferenceLine>.from(referenceLines)
      ..sort((a, b) => b.value.compareTo(a.value));
    for (final ref in sortedRefs) {
      if (ref.value < 0 || ref.value > maxY) continue;
      final y = yFor(ref.value);
      final path = Path()
        ..moveTo(padLeft, y)
        ..lineTo(padLeft + chartW, y);
      final paint = Paint()
        ..color = ref.color.withValues(alpha: 0.78)
        ..strokeWidth = 1.4
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round;
      if (ref.style == LineStrokeStyle.dotted) {
        _drawStyledPath(canvas, path, paint, dash: 1.5, gap: 4.5);
      } else if (ref.style == LineStrokeStyle.dashed) {
        _drawStyledPath(canvas, path, paint, dash: 6, gap: 4);
      } else {
        canvas.drawPath(path, paint);
      }
      final tp = TextPainter(
        text: TextSpan(
          text: ref.label,
          style: TextStyle(fontSize: 8.5, color: ref.color),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      var labelY = (y - 12).clamp(padTop - 2, padTop + chartH - 12);
      for (final prevY in usedLabelYs) {
        if ((labelY - prevY).abs() < 11) {
          labelY = (prevY + 11).clamp(padTop - 2, padTop + chartH - 12);
        }
      }
      usedLabelYs.add(labelY);
      tp.paint(canvas, Offset(padLeft + chartW - tp.width - 2, labelY));
    }

    // 5. Series lines (monotone-safe smooth curves + stroke-draw reveal)
    Offset? livePoint;
    Color? liveColor;
    for (var sIdx = 0; sIdx < series.length; sIdx++) {
      final s = series[sIdx];
      final points = <Offset>[];
      final segments = <List<Offset>>[];
      for (var i = 0; i < math.min(count, s.values.length); i++) {
        final v = s.values[i];
        if (v == null) {
          if (points.isNotEmpty) {
            segments.add(List.of(points));
            points.clear();
          }
          continue;
        }
        final pt = Offset(xFor(i), yFor(v));
        points.add(pt);
        if (sIdx == 0 && todayIndex != null && i == todayIndex) {
          livePoint = pt;
          liveColor = s.color;
        }
      }
      if (points.isNotEmpty) segments.add(points);

      for (final seg in segments) {
        if (seg.length == 1) {
          canvas.drawCircle(seg.first, 2.8, Paint()..color = s.color);
          continue;
        }

        final fullPath = _smoothMonotonePath(seg);

        if (s.fillBelow && s.style == LineStrokeStyle.solid) {
          canvas.save();
          if (revealProgress < 1.0) {
            canvas.clipRect(Rect.fromLTWH(
              padLeft,
              0,
              chartW * revealProgress,
              size.height,
            ));
          }
          final fillPath = Path.from(fullPath)
            ..lineTo(seg.last.dx, padTop + chartH)
            ..lineTo(seg.first.dx, padTop + chartH)
            ..close();
          canvas.drawPath(
            fillPath,
            Paint()
              ..shader = LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  s.color.withValues(alpha: 0.22),
                  s.color.withValues(alpha: 0.01),
                ],
              ).createShader(Rect.fromLTWH(padLeft, padTop, chartW, chartH)),
          );
          canvas.restore();
        }

        Path pathToDraw = fullPath;
        if (revealProgress < 1.0) {
          final partial = Path();
          for (final metric in fullPath.computeMetrics()) {
            partial.addPath(
              metric.extractPath(0.0, metric.length * revealProgress),
              Offset.zero,
            );
          }
          pathToDraw = partial;
        }

        final paint = Paint()
          ..color = s.color
          ..strokeWidth = s.strokeWidth
          ..style = PaintingStyle.stroke
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round;

        switch (s.style) {
          case LineStrokeStyle.solid:
            canvas.drawPath(pathToDraw, paint);
          case LineStrokeStyle.dashed:
            _drawStyledPath(canvas, pathToDraw, paint, dash: 7, gap: 5);
          case LineStrokeStyle.dotted:
            _drawStyledPath(canvas, pathToDraw, paint, dash: 1.5, gap: 5.5);
        }
      }
    }

    // 5b. Live pulsing beacon at Today/Now endpoint (only when active)
    if (pulsePhase >= 0 && livePoint != null && liveColor != null && revealProgress > 0.9) {
      final haloR = 4.5 + pulsePhase * 9.0;
      canvas.drawCircle(
        livePoint,
        haloR,
        Paint()..color = liveColor.withValues(alpha: (1 - pulsePhase) * 0.38),
      );
      canvas.drawCircle(
        livePoint,
        4.2,
        Paint()..color = Colors.white,
      );
      canvas.drawCircle(
        livePoint,
        3.0,
        Paint()..color = liveColor,
      );
    }

    // 6. X-axis labels (start, today, end — clamped & non-overlapping)
    final labelIndices = <int>{0, ?todayIndex, count - 1}.toList()..sort();
    double lastRight = -999;
    for (final idx in labelIndices) {
      if (idx < 0 || idx >= count) continue;
      final label = _fmtLabel(idx);
      final tp = TextPainter(
        text: TextSpan(
          text: label,
          style: TextStyle(fontSize: 9, color: labelColor),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      final x = (xFor(idx) - tp.width / 2).clamp(padLeft, size.width - tp.width - 2);
      if (x < lastRight + 6) continue;
      tp.paint(canvas, Offset(x, padTop + chartH + 6));
      lastRight = x + tp.width;
    }

    // 7. Interactive hover crosshair
    if (hoverIndex != null && hoverIndex! >= 0 && hoverIndex! < count) {
      final hx = xFor(hoverIndex!);
      canvas.drawLine(
        Offset(hx, padTop),
        Offset(hx, padTop + chartH),
        Paint()
          ..color = todayColor.withValues(alpha: 0.45)
          ..strokeWidth = 1.2,
      );
      for (final s in series) {
        if (hoverIndex! < s.values.length && s.values[hoverIndex!] != null) {
          final hy = yFor(s.values[hoverIndex!]!);
          canvas.drawCircle(
            Offset(hx, hy),
            5,
            Paint()..color = s.color.withValues(alpha: 0.25),
          );
          canvas.drawCircle(
            Offset(hx, hy),
            3.2,
            Paint()..color = s.color,
          );
        }
      }
    }
  }

  @override
  bool shouldRepaint(covariant _MultiLinePainter old) =>
      old.hoverIndex != hoverIndex ||
      old.revealProgress != revealProgress ||
      old.pulsePhase != pulsePhase ||
      old.maxY != maxY ||
      old.labels != labels ||
      old.useDateFormatting != useDateFormatting ||
      old.series != series ||
      old.referenceLines != referenceLines ||
      old.unit != unit ||
      old.todayIndex != todayIndex ||
      old.todayLabel != todayLabel ||
      old.deadlineIndex != deadlineIndex ||
      old.deadlineLabel != deadlineLabel ||
      old.gridColor != gridColor ||
      old.labelColor != labelColor ||
      old.todayColor != todayColor ||
      old.deadlineColor != deadlineColor;
}

class _StackedAreaPainter extends CustomPainter {
  const _StackedAreaPainter({
    required this.dates,
    required this.layers,
    required this.maxY,
    required this.unit,
    required this.hoverIndex,
    required this.revealProgress,
    required this.gridColor,
    required this.labelColor,
    required this.todayColor,
  });

  final List<String> dates;
  final List<StackedLayer> layers;
  final double maxY;
  final String unit;
  final int? hoverIndex;
  final double revealProgress;
  final Color gridColor;
  final Color labelColor;
  final Color todayColor;

  @override
  void paint(Canvas canvas, Size size) {
    const padLeft = 40.0;
    const padRight = 10.0;
    const padTop = 14.0;
    const padBottom = 22.0;
    final chartW = math.max(1.0, size.width - padLeft - padRight);
    final chartH = math.max(1.0, size.height - padTop - padBottom);
    final count = dates.length;
    if (count < 2 || layers.isEmpty) return;

    double xFor(int i) => padLeft + (i / (count - 1)) * chartW;
    double yFor(double v) =>
        padTop + chartH - (v.clamp(0.0, maxY) / maxY) * chartH;

    const ticks = 4;
    final gridPaint = Paint()
      ..color = gridColor.withValues(alpha: 0.65)
      ..strokeWidth = 1;
    for (var i = 0; i <= ticks; i++) {
      final val = (maxY / ticks) * i;
      final y = yFor(val);
      canvas.drawLine(Offset(padLeft, y), Offset(padLeft + chartW, y), gridPaint);
      final label = val == val.roundToDouble()
          ? '${val.toInt()}$unit'
          : '${val.toStringAsFixed(1)}$unit';
      _drawText(
        canvas,
        label,
        Offset(2, y - 6),
        fontSize: 9.5,
        color: labelColor,
      );
    }

    final cumulative = <List<double>>[];
    final running = List<double>.filled(count, 0.0);
    for (final l in layers) {
      cumulative.add(List<double>.generate(count, (i) {
        final v = i < l.values.length ? math.max(0.0, l.values[i]) : 0.0;
        running[i] += v;
        return running[i];
      }));
    }

    for (var lIdx = layers.length - 1; lIdx >= 0; lIdx--) {
      final layer = layers[lIdx];
      final topVals = cumulative[lIdx];
      final botVals = lIdx == 0
          ? List<double>.filled(count, 0.0)
          : cumulative[lIdx - 1];
      canvas.save();
      if (revealProgress < 1.0) {
        canvas.clipRect(Rect.fromLTWH(
          padLeft,
          0,
          chartW * revealProgress,
          size.height,
        ));
      }
      final area = Path()..moveTo(xFor(0), yFor(botVals[0]));
      for (var i = 0; i < count; i++) {
        area.lineTo(xFor(i), yFor(topVals[i]));
      }
      for (var i = count - 1; i >= 0; i--) {
        area.lineTo(xFor(i), yFor(botVals[i]));
      }
      area.close();
      canvas.drawPath(
        area,
        Paint()..color = layer.color.withValues(alpha: 0.34),
      );
      final line = Path()..moveTo(xFor(0), yFor(topVals[0]));
      for (var i = 1; i < count; i++) {
        line.lineTo(xFor(i), yFor(topVals[i]));
      }
      canvas.drawPath(
        line,
        Paint()
          ..color = layer.color
          ..strokeWidth = 2.0
          ..style = PaintingStyle.stroke
          ..strokeJoin = StrokeJoin.round,
      );
      canvas.restore();
    }

    final indices = <int>{0, (count - 1) ~/ 2, count - 1}.toList()..sort();
    for (final idx in indices) {
      final label = ColomboTime.formatDayMonth(dates[idx]);
      _drawText(
        canvas,
        label,
        Offset((xFor(idx) - 16).clamp(padLeft, size.width - 42), padTop + chartH + 6),
        fontSize: 9,
        color: labelColor,
      );
    }

    if (hoverIndex != null && hoverIndex! >= 0 && hoverIndex! < count) {
      final hx = xFor(hoverIndex!);
      canvas.drawLine(
        Offset(hx, padTop),
        Offset(hx, padTop + chartH),
        Paint()
          ..color = todayColor.withValues(alpha: 0.45)
          ..strokeWidth = 1.2,
      );
      for (var lIdx = 0; lIdx < layers.length; lIdx++) {
        final hy = yFor(cumulative[lIdx][hoverIndex!]);
        canvas.drawCircle(Offset(hx, hy), 3.2, Paint()..color = layers[lIdx].color);
      }
    }
  }

  @override
  bool shouldRepaint(covariant _StackedAreaPainter old) =>
      old.hoverIndex != hoverIndex ||
      old.revealProgress != revealProgress ||
      old.maxY != maxY ||
      old.dates != dates ||
      old.layers != layers ||
      old.unit != unit ||
      old.gridColor != gridColor ||
      old.labelColor != labelColor ||
      old.todayColor != todayColor;
}

void _drawDashedVertical(
  Canvas canvas,
  double x,
  double y0,
  double y1,
  Color color,
) {
  final p = Paint()
    ..color = color
    ..strokeWidth = 1.2;
  for (var y = y0; y < y1; y += 6) {
    canvas.drawLine(Offset(x, y), Offset(x, math.min(y + 3, y1)), p);
  }
}

void _drawStyledPath(
  Canvas canvas,
  Path path,
  Paint paint, {
  required double dash,
  required double gap,
}) {
  for (final metric in path.computeMetrics()) {
    var dist = 0.0;
    while (dist < metric.length) {
      final end = math.min(dist + dash, metric.length);
      canvas.drawPath(metric.extractPath(dist, end), paint);
      dist += dash + gap;
    }
  }
}

Path _smoothMonotonePath(List<Offset> seg) {
  final p = Path()..moveTo(seg.first.dx, seg.first.dy);
  for (var k = 0; k < seg.length - 1; k++) {
    final a = seg[k];
    final b = seg[k + 1];
    final midX = (a.dx + b.dx) / 2;
    p.cubicTo(midX, a.dy, midX, b.dy, b.dx, b.dy);
  }
  return p;
}

void _drawText(
  Canvas canvas,
  String text,
  Offset offset, {
  required double fontSize,
  required Color color,
}) {
  final tp = TextPainter(
    text: TextSpan(
      text: text,
      style: TextStyle(fontSize: fontSize, color: color),
    ),
    textDirection: TextDirection.ltr,
  )..layout();
  tp.paint(canvas, offset);
}
