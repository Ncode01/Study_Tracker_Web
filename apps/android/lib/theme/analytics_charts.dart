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

/// Interactive multi-series line graph supporting **solid actual lines**,
/// **dashed target lines**, and **dotted projection lines**, vertical `Today`
/// and `Deadline` markers, and tap/drag crosshair inspection.
class MultiLineAnalyticsChart extends StatefulWidget {
  const MultiLineAnalyticsChart({
    super.key,
    required this.title,
    required this.subtitle,
    required this.dates,
    required this.series,
    this.unit = '',
    this.todayIndex,
    this.deadlineIndex,
    this.fixedMaxY,
    this.height = 200,
  });

  final String title;
  final String subtitle;
  final List<String> dates;
  final List<ChartSeries> series;
  final String unit;
  final int? todayIndex;
  final int? deadlineIndex;
  final double? fixedMaxY;
  final double height;

  @override
  State<MultiLineAnalyticsChart> createState() =>
      _MultiLineAnalyticsChartState();
}

class _MultiLineAnalyticsChartState extends State<MultiLineAnalyticsChart> {
  int? _hoverIndex;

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
    if (m <= 0) return widget.unit == '%' ? 10 : 10;
    // Automatically decide zoom: zoom tightly while early in the syllabus,
    // and smoothly snap to 100% once progress approaches full completion.
    if (widget.unit == '%' && m >= 80) return 100;
    final padded = m * 1.25;
    double step;
    if (padded <= 10) {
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
    if (widget.dates.isEmpty || chartWidth <= 0) return;
    const padLeft = 40.0;
    const padRight = 10.0;
    final usable = math.max(1.0, chartWidth - padLeft - padRight);
    final t = ((localPos.dx - padLeft) / usable).clamp(0.0, 1.0);
    final idx = (t * (widget.dates.length - 1)).round();
    if (idx != _hoverIndex) {
      setState(() => _hoverIndex = idx);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final maxY = _computeMaxY();

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: c.surfaceContainerLow,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: c.outline),
        boxShadow: [
          BoxShadow(
            color: c.shadowColor.withValues(alpha: 0.08),
            blurRadius: 10,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(widget.title, style: TrululuTypography.titleMd(context)),
          const SizedBox(height: 2),
          Text(widget.subtitle, style: TrululuTypography.labelSm(context)),
          const SizedBox(height: 10),

            // Hover readout banner (pinned on tap; tap banner to dismiss)
          if (_hoverIndex != null && _hoverIndex! < widget.dates.length) ...[
            GestureDetector(
              onTap: () => setState(() => _hoverIndex = null),
              child: Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                margin: const EdgeInsets.only(bottom: 8),
                decoration: BoxDecoration(
                  color: c.plannerLavender,
                  borderRadius: BorderRadius.circular(10),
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
            ),
          ],

          LayoutBuilder(
            builder: (ctx, constraints) {
              return GestureDetector(
                onTapDown: (d) =>
                    _updateHover(d.localPosition, constraints.maxWidth),
                onHorizontalDragUpdate: (d) =>
                    _updateHover(d.localPosition, constraints.maxWidth),
                child: SizedBox(
                  width: constraints.maxWidth,
                  height: widget.height,
                  child: CustomPaint(
                    painter: _MultiLinePainter(
                      dates: widget.dates,
                      series: widget.series,
                      maxY: maxY,
                      unit: widget.unit,
                      todayIndex: widget.todayIndex,
                      deadlineIndex: widget.deadlineIndex,
                      hoverIndex: _hoverIndex,
                      gridColor: c.outlineVariant,
                      labelColor: c.onSurfaceVariant,
                      todayColor: c.primary,
                      deadlineColor: c.error,
                    ),
                  ),
                ),
              );
            },
          ),

          const SizedBox(height: 10),

          // Legend
          Wrap(
            spacing: 12,
            runSpacing: 6,
            children: [
              for (final s in widget.series)
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    SizedBox(
                      width: 18,
                      height: 6,
                      child: CustomPaint(
                        painter: _LegendLinePainter(
                          color: s.color,
                          style: s.style,
                        ),
                      ),
                    ),
                    const SizedBox(width: 5),
                    Text(
                      s.label,
                      style: TrululuTypography.labelSm(
                        context,
                        color: c.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
            ],
          ),
        ],
      ),
    );
  }

  String _fmt(double v) =>
      v == v.roundToDouble() ? v.toInt().toString() : v.toStringAsFixed(1);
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
    required this.dates,
    required this.series,
    required this.maxY,
    required this.unit,
    required this.todayIndex,
    required this.deadlineIndex,
    required this.hoverIndex,
    required this.gridColor,
    required this.labelColor,
    required this.todayColor,
    required this.deadlineColor,
  });

  final List<String> dates;
  final List<ChartSeries> series;
  final double maxY;
  final String unit;
  final int? todayIndex;
  final int? deadlineIndex;
  final int? hoverIndex;
  final Color gridColor;
  final Color labelColor;
  final Color todayColor;
  final Color deadlineColor;

  @override
  void paint(Canvas canvas, Size size) {
    const padLeft = 40.0;
    const padRight = 10.0;
    const padTop = 14.0;
    const padBottom = 22.0;

    final chartW = math.max(1.0, size.width - padLeft - padRight);
    final chartH = math.max(1.0, size.height - padTop - padBottom);
    final count = dates.length;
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

    // 2. Vertical Today marker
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
        'Today',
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
        'Target',
        Offset((x - 16).clamp(padLeft, padLeft + chartW - 34), 0),
        fontSize: 9.5,
        color: deadlineColor,
      );
    }

    // 4. Series lines (with optional gradient fill under solid series)
    for (final s in series) {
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
        points.add(Offset(xFor(i), yFor(v)));
      }
      if (points.isNotEmpty) segments.add(points);

      for (final seg in segments) {
        if (seg.length == 1) {
          canvas.drawCircle(seg.first, 2.5, Paint()..color = s.color);
          continue;
        }

        if (s.fillBelow && s.style == LineStrokeStyle.solid) {
          final fillPath = Path()
            ..moveTo(seg.first.dx, padTop + chartH)
            ..lineTo(seg.first.dx, seg.first.dy);
          for (var k = 1; k < seg.length; k++) {
            fillPath.lineTo(seg[k].dx, seg[k].dy);
          }
          fillPath
            ..lineTo(seg.last.dx, padTop + chartH)
            ..close();
          canvas.drawPath(
            fillPath,
            Paint()
              ..shader = LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  s.color.withValues(alpha: 0.18),
                  s.color.withValues(alpha: 0.01),
                ],
              ).createShader(Rect.fromLTWH(padLeft, padTop, chartW, chartH)),
          );
        }

        final paint = Paint()
          ..color = s.color
          ..strokeWidth = s.strokeWidth
          ..style = PaintingStyle.stroke
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round;

        final path = Path()..moveTo(seg.first.dx, seg.first.dy);
        for (var k = 1; k < seg.length; k++) {
          path.lineTo(seg[k].dx, seg[k].dy);
        }

        switch (s.style) {
          case LineStrokeStyle.solid:
            canvas.drawPath(path, paint);
          case LineStrokeStyle.dashed:
            _drawStyledPath(canvas, path, paint, dash: 7, gap: 5);
          case LineStrokeStyle.dotted:
            _drawStyledPath(canvas, path, paint, dash: 1.5, gap: 5.5);
        }
      }
    }

    // 5. X-axis labels (start, mid/today, end)
    final labelIndices = <int>{0, ?todayIndex, count - 1}.toList()..sort();
    for (final idx in labelIndices) {
      if (idx < 0 || idx >= count) continue;
      final label = ColomboTime.formatDayMonth(dates[idx]);
      final x = (xFor(idx) - 16).clamp(padLeft, size.width - 42);
      _drawText(
        canvas,
        label,
        Offset(x, padTop + chartH + 6),
        fontSize: 9,
        color: labelColor,
      );
    }

    // 6. Interactive hover crosshair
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

  @override
  bool shouldRepaint(covariant _MultiLinePainter old) =>
      old.hoverIndex != hoverIndex ||
      old.maxY != maxY ||
      old.dates != dates ||
      old.series != series;
}
