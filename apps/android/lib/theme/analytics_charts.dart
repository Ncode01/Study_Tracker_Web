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

/// Optional horizontal reference plane drawn across the full depth of a 3D chart
/// (e.g. "Best 4.2h", "Avg 2.1h", "Target 3.0h").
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

/// A stacked layer for [Stacked3DAreaChart].
class Stacked3DLayer {
  const Stacked3DLayer({
    required this.label,
    required this.color,
    required this.values,
  });

  final String label;
  final Color color;
  final List<double> values;
}

/// A segment for [Stacked3DSegmentBar].
class Segment3D {
  const Segment3D({
    required this.label,
    required this.value,
    required this.color,
  });

  final String label;
  final double value;
  final Color color;
}

/// A single day column of stacked 3D isometric cubes for [Journal3DCubeLedger].
class CubeDayColumn {
  const CubeDayColumn({
    required this.date,
    required this.dayLabel,
    required this.cubeColors,
    required this.isSelected,
    required this.isToday,
  });

  final String date;
  final String dayLabel;
  final List<Color> cubeColors;
  final bool isSelected;
  final bool isToday;
}

Color _lighten(Color c, double amount) {
  final hsl = HSLColor.fromColor(c);
  return hsl.withLightness((hsl.lightness + amount).clamp(0.0, 1.0)).toColor();
}

Color _darken(Color c, double amount) {
  final hsl = HSLColor.fromColor(c);
  return hsl.withLightness((hsl.lightness - amount).clamp(0.0, 1.0)).toColor();
}

String _fmtNum(double v) =>
    v == v.roundToDouble() ? v.toInt().toString() : v.toStringAsFixed(1);

/// Compact tactile `3D / Flat` toggle pill used on every chart header.
class _DepthTogglePill extends StatelessWidget {
  const _DepthTogglePill({required this.is3D, required this.onTap});

  final bool is3D;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(999),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
          decoration: BoxDecoration(
            color: is3D
                ? c.primary.withValues(alpha: 0.14)
                : c.surfaceContainerHigh,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(
              color: is3D ? c.primary : c.outlineVariant,
            ),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                is3D ? Icons.view_in_ar_rounded : Icons.show_chart_rounded,
                size: 13,
                color: is3D ? c.primary : c.onSurfaceVariant,
              ),
              const SizedBox(width: 4),
              Text(
                is3D ? '3D' : '2D',
                style: TrululuTypography.monoSm(
                  context,
                  color: is3D ? c.primary : c.onSurfaceVariant,
                ).copyWith(fontSize: 10, fontWeight: FontWeight.w700),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Interactive **3D perspective multi-series ribbon/line chart** supporting:
/// - true Z-depth separation between series inside a recessed 3D room
/// - extruded volumetric line ribbons with top specular highlight + shaded face
/// - glowing translucent floor curtains, 3D spherical nodes & floor shadows
/// - horizontal 3D reference planes (`Best`, `Avg`, `Target`) with pill labels
/// - vertical `Today`/`Now` & `Deadline` markers
/// - tap/drag laser slice inspection + `3D / 2D` depth toggle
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
    this.height = 224,
    this.initial3D = true,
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
  final bool initial3D;

  @override
  State<MultiLineAnalyticsChart> createState() =>
      _MultiLineAnalyticsChartState();
}

class _MultiLineAnalyticsChartState extends State<MultiLineAnalyticsChart> {
  int? _hoverIndex;
  late bool _is3D = widget.initial3D;

  List<String> get _axisLabels => widget.labels ?? widget.dates;

  String _formatAxisLabel(int idx) {
    if (widget.labels != null) return widget.labels![idx];
    return ColomboTime.formatDayMonth(widget.dates[idx]);
  }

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
    final padded = m * 1.22;
    final double step;
    if (padded <= 2) {
      step = 0.5;
    } else if (padded <= 6) {
      step = 1;
    } else if (padded <= 12) {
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
    final padLeft = 40.0;
    final padRight = _is3D ? 28.0 : 12.0;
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
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: c.surfaceContainerLow,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: c.outline),
        boxShadow: [
          BoxShadow(
            color: c.shadowColor.withValues(alpha: c.isDark ? 0.35 : 0.14),
            blurRadius: 14,
            offset: const Offset(0, 6),
          ),
          BoxShadow(
            color: Colors.white.withValues(alpha: c.isDark ? 0.04 : 0.65),
            blurRadius: 1,
            offset: const Offset(0, -1),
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
                    Text(
                      widget.subtitle,
                      style: TrululuTypography.labelSm(context),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              _DepthTogglePill(
                is3D: _is3D,
                onTap: () => setState(() => _is3D = !_is3D),
              ),
            ],
          ),
          const SizedBox(height: 10),

          if (_hoverIndex != null && _hoverIndex! < labels.length)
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
                      _formatAxisLabel(_hoverIndex!),
                      style:
                          TrululuTypography.monoSm(context, color: c.primary),
                    ),
                    for (final s in widget.series)
                      if (_hoverIndex! < s.values.length &&
                          s.values[_hoverIndex!] != null)
                        Text(
                          '${s.label}: ${_fmtNum(s.values[_hoverIndex!]!)}${widget.unit}',
                          style: TrululuTypography.labelSm(
                            context,
                            color: s.color,
                          ),
                        ),
                  ],
                ),
              ),
            ),

          TweenAnimationBuilder<double>(
            tween: Tween<double>(end: _is3D ? 1.0 : 0.0),
            duration: const Duration(milliseconds: 280),
            curve: Curves.easeOutCubic,
            builder: (ctx, depthFactor, _) {
              return LayoutBuilder(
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
                        painter: _MultiLine3DPainter(
                          labels: labels,
                          useDateFormatting: widget.labels == null,
                          series: widget.series,
                          referenceLines: widget.referenceLines,
                          maxY: maxY,
                          unit: widget.unit,
                          depthFactor: depthFactor,
                          todayIndex: widget.todayIndex,
                          todayLabel: widget.todayLabel,
                          deadlineIndex: widget.deadlineIndex,
                          deadlineLabel: widget.deadlineLabel,
                          hoverIndex: _hoverIndex,
                          isDark: c.isDark,
                          surfaceColor: c.surfaceContainerLow,
                          gridColor: c.outlineVariant,
                          labelColor: c.onSurfaceVariant,
                          todayColor: c.primary,
                          deadlineColor: c.error,
                          shadowColor: c.shadowColor,
                        ),
                      ),
                    ),
                  );
                },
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
                _LegendItem(color: s.color, label: s.label, style: s.style),
              for (final r in widget.referenceLines)
                _LegendItem(
                  color: r.color,
                  label: r.label,
                  style: r.style,
                ),
            ],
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
          height: 8,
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
      ..strokeWidth = 2.8
      ..strokeCap = StrokeCap.round;
    final y = size.height / 2;
    switch (style) {
      case LineStrokeStyle.solid:
        canvas.drawLine(
          Offset(0, y + 1),
          Offset(size.width, y + 1),
          Paint()
            ..color = _darken(color, 0.25).withValues(alpha: 0.45)
            ..strokeWidth = 3.2
            ..strokeCap = StrokeCap.round,
        );
        canvas.drawLine(Offset(0, y), Offset(size.width, y), p);
      case LineStrokeStyle.dashed:
        canvas.drawLine(Offset(0, y), Offset(6, y), p);
        canvas.drawLine(Offset(10, y), Offset(size.width, y), p);
      case LineStrokeStyle.dotted:
        for (var x = 1.5; x < size.width; x += 5) {
          canvas.drawCircle(Offset(x, y), 1.6, p);
        }
    }
  }

  @override
  bool shouldRepaint(covariant _LegendLinePainter old) =>
      old.color != color || old.style != style;
}

class _MultiLine3DPainter extends CustomPainter {
  const _MultiLine3DPainter({
    required this.labels,
    required this.useDateFormatting,
    required this.series,
    required this.referenceLines,
    required this.maxY,
    required this.unit,
    required this.depthFactor,
    required this.todayIndex,
    required this.todayLabel,
    required this.deadlineIndex,
    required this.deadlineLabel,
    required this.hoverIndex,
    required this.isDark,
    required this.surfaceColor,
    required this.gridColor,
    required this.labelColor,
    required this.todayColor,
    required this.deadlineColor,
    required this.shadowColor,
  });

  final List<String> labels;
  final bool useDateFormatting;
  final List<ChartSeries> series;
  final List<ChartReferenceLine> referenceLines;
  final double maxY;
  final String unit;
  final double depthFactor; // 0 = flat 2D, 1 = full 3D perspective
  final int? todayIndex;
  final String todayLabel;
  final int? deadlineIndex;
  final String deadlineLabel;
  final int? hoverIndex;
  final bool isDark;
  final Color surfaceColor;
  final Color gridColor;
  final Color labelColor;
  final Color todayColor;
  final Color deadlineColor;
  final Color shadowColor;

  String _fmtLabel(int idx) =>
      useDateFormatting ? ColomboTime.formatDayMonth(labels[idx]) : labels[idx];

  @override
  void paint(Canvas canvas, Size size) {
    final count = labels.length;
    if (count < 2) return;

    final depthX = 20.0 * depthFactor;
    final depthY = 14.0 * depthFactor;
    final padLeft = 40.0;
    final padRight = 10.0 + depthX;
    final padTop = 18.0 + depthY;
    final padBottom = 24.0;

    final chartW = math.max(1.0, size.width - padLeft - padRight);
    final chartH = math.max(1.0, size.height - padTop - padBottom);

    // Projects (xIndex, value, z in [0=front .. 1=back]) onto 2D canvas.
    Offset project(int i, double v, double z) {
      final bx = padLeft + (i / (count - 1)) * chartW;
      final by = padTop + chartH - (v.clamp(0.0, maxY) / maxY) * chartH;
      return Offset(bx + z * depthX, by - z * depthY);
    }

    // 1. Draw recessed 3D room (back wall, left wall, perspective floor)
    _draw3DStage(
      canvas: canvas,
      project: project,
      maxY: maxY,
      lastIdx: count - 1,
      depthFactor: depthFactor,
      isDark: isDark,
      surfaceColor: surfaceColor,
      gridColor: gridColor,
      labelColor: labelColor,
      unit: unit,
      count: count,
    );

    // 2. Vertical marker planes (Today / Deadline)
    void drawMarkerPlane(int? idx, String label, Color color) {
      if (idx == null || idx < 0 || idx >= count) return;
      final frontBottom = project(idx, 0, 0);
      final frontTop = project(idx, maxY, 0);
      final backBottom = project(idx, 0, 1);
      final backTop = project(idx, maxY, 1);

      if (depthFactor > 0.05) {
        final plane = Path()
          ..moveTo(frontBottom.dx, frontBottom.dy)
          ..lineTo(frontTop.dx, frontTop.dy)
          ..lineTo(backTop.dx, backTop.dy)
          ..lineTo(backBottom.dx, backBottom.dy)
          ..close();
        canvas.drawPath(
          plane,
          Paint()..color = color.withValues(alpha: 0.07 * depthFactor),
        );
      }
      _drawDashedLine(
        canvas,
        backBottom,
        backTop,
        Paint()
          ..color = color.withValues(alpha: 0.5)
          ..strokeWidth = 1.2,
      );
      _drawDashedLine(
        canvas,
        frontBottom,
        frontTop,
        Paint()
          ..color = color.withValues(alpha: 0.55)
          ..strokeWidth = 1.2,
      );
      _drawPillTag(
        canvas,
        label,
        Offset(
          (backTop.dx - 18).clamp(padLeft, size.width - 42),
          math.max(0, backTop.dy - 14),
        ),
        color,
        isDark: isDark,
      );
    }

    drawMarkerPlane(todayIndex, todayLabel, todayColor);
    if (deadlineIndex != todayIndex) {
      drawMarkerPlane(deadlineIndex, deadlineLabel, deadlineColor);
    }

    // 3. Horizontal 3D reference planes (Best, Avg, Target)
    for (final ref in referenceLines) {
      if (ref.value < 0 || ref.value > maxY) continue;
      final f0 = project(0, ref.value, 0);
      final f1 = project(count - 1, ref.value, 0);
      final b0 = project(0, ref.value, 1);
      final b1 = project(count - 1, ref.value, 1);

      if (depthFactor > 0.05) {
        final shelf = Path()
          ..moveTo(f0.dx, f0.dy)
          ..lineTo(f1.dx, f1.dy)
          ..lineTo(b1.dx, b1.dy)
          ..lineTo(b0.dx, b0.dy)
          ..close();
        canvas.drawPath(
          shelf,
          Paint()
            ..shader = LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [
                ref.color.withValues(alpha: 0.14 * depthFactor),
                ref.color.withValues(alpha: 0.03 * depthFactor),
              ],
            ).createShader(shelf.getBounds()),
        );
      }

      final linePaint = Paint()
        ..color = ref.color.withValues(alpha: 0.85)
        ..strokeWidth = 1.6
        ..strokeCap = StrokeCap.round;
      if (ref.style == LineStrokeStyle.dotted) {
        _drawDashedLine(canvas, f0, f1, linePaint, dash: 2, gap: 4.5);
      } else if (ref.style == LineStrokeStyle.dashed) {
        _drawDashedLine(canvas, f0, f1, linePaint, dash: 6, gap: 4);
      } else {
        canvas.drawLine(f0, f1, linePaint);
      }

      // Floating pill label on right wall
      _drawPillTag(
        canvas,
        ref.label,
        Offset(
          math.min(size.width - 54, f1.dx - 44),
          (b1.dy - 8).clamp(2.0, padTop + chartH - 16),
        ),
        ref.color,
        isDark: isDark,
      );
    }

    // 4. Series ribbons in painter's back-to-front Z order
    final n = series.length;
    final ribbonDepth = n <= 1 ? 0.36 : math.min(0.24, 0.72 / n);
    for (var sIdx = n - 1; sIdx >= 0; sIdx--) {
      final s = series[sIdx];
      final zFront = n <= 1 ? 0.18 : 0.06 + (sIdx / n) * 0.72;
      final zBack = math.min(0.96, zFront + ribbonDepth);

      final segs = <List<(int, double)>>[];
      var current = <(int, double)>[];
      for (var i = 0; i < math.min(count, s.values.length); i++) {
        final v = s.values[i];
        if (v == null) {
          if (current.isNotEmpty) {
            segs.add(current);
            current = <(int, double)>[];
          }
          continue;
        }
        current.add((i, v));
      }
      if (current.isNotEmpty) segs.add(current);

      for (final seg in segs) {
        if (seg.isEmpty) continue;
        final frontPts = [for (final p in seg) project(p.$1, p.$2, zFront)];
        final backPts = [for (final p in seg) project(p.$1, p.$2, zBack)];
        final floorPts = [for (final p in seg) project(p.$1, 0, zFront)];

        if (seg.length == 1) {
          _draw3DSphere(canvas, frontPts.first, 4.2, s.color, floorPts.first);
          continue;
        }

        // 4a. Floor curtain glow beneath solid lines
        if (s.fillBelow && s.style == LineStrokeStyle.solid) {
          final curtain = Path()
            ..moveTo(floorPts.first.dx, floorPts.first.dy);
          for (final pt in frontPts) {
            curtain.lineTo(pt.dx, pt.dy);
          }
          curtain
            ..lineTo(floorPts.last.dx, floorPts.last.dy)
            ..close();
          canvas.drawPath(
            curtain,
            Paint()
              ..shader = LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  s.color.withValues(alpha: isDark ? 0.30 : 0.24),
                  s.color.withValues(alpha: 0.02),
                ],
              ).createShader(Rect.fromLTWH(padLeft, padTop, chartW, chartH)),
          );
        }

        // 4b. Soft drop shadow projected onto the 3D floor
        if (depthFactor > 0.1) {
          final shadowPath = Path()
            ..moveTo(floorPts.first.dx, floorPts.first.dy);
          for (final pt in floorPts.skip(1)) {
            shadowPath.lineTo(pt.dx, pt.dy);
          }
          canvas.drawPath(
            shadowPath,
            Paint()
              ..color = s.color.withValues(alpha: 0.16 * depthFactor)
              ..style = PaintingStyle.stroke
              ..strokeWidth = 3.2
              ..strokeCap = StrokeCap.round
              ..strokeJoin = StrokeJoin.round,
          );
        }

        // 4c. Extruded 3D ribbon top surface & side wall
        if (depthFactor > 0.05 && s.style == LineStrokeStyle.solid) {
          for (var k = 0; k < seg.length - 1; k++) {
            final fA = frontPts[k];
            final fB = frontPts[k + 1];
            final bA = backPts[k];
            final bB = backPts[k + 1];
            final goingUp = seg[k + 1].$2 >= seg[k].$2;
            final faceColor = goingUp
                ? _lighten(s.color, isDark ? 0.14 : 0.18)
                : _darken(s.color, 0.14);

            final ribbonFace = Path()
              ..moveTo(fA.dx, fA.dy)
              ..lineTo(fB.dx, fB.dy)
              ..lineTo(bB.dx, bB.dy)
              ..lineTo(bA.dx, bA.dy)
              ..close();
            canvas.drawPath(
              ribbonFace,
              Paint()
                ..shader = LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [
                    faceColor.withValues(alpha: 0.92),
                    _darken(s.color, 0.18).withValues(alpha: 0.78),
                  ],
                ).createShader(ribbonFace.getBounds()),
            );
            // Subtle crisp specular ridge along the back edge
            canvas.drawLine(
              bA,
              bB,
              Paint()
                ..color = Colors.white.withValues(alpha: isDark ? 0.25 : 0.45)
                ..strokeWidth = 0.9,
            );
          }

          // Vertical right end-cap for volumetric feel
          final endDrop = Path()
            ..moveTo(frontPts.last.dx, frontPts.last.dy)
            ..lineTo(backPts.last.dx, backPts.last.dy)
            ..lineTo(
              project(seg.last.$1, 0, zBack).dx,
              project(seg.last.$1, 0, zBack).dy,
            )
            ..lineTo(floorPts.last.dx, floorPts.last.dy)
            ..close();
          if (s.fillBelow) {
            canvas.drawPath(
              endDrop,
              Paint()..color = _darken(s.color, 0.20).withValues(alpha: 0.20),
            );
          }
        }

        // 4d. Front hero stroke with bevel shadow
        final path = Path()..moveTo(frontPts.first.dx, frontPts.first.dy);
        for (final pt in frontPts.skip(1)) {
          path.lineTo(pt.dx, pt.dy);
        }

        if (s.style == LineStrokeStyle.solid) {
          canvas.drawPath(
            path.shift(const Offset(0, 1.4)),
            Paint()
              ..color = _darken(s.color, 0.30).withValues(alpha: 0.32)
              ..strokeWidth = s.strokeWidth + 0.8
              ..style = PaintingStyle.stroke
              ..strokeCap = StrokeCap.round
              ..strokeJoin = StrokeJoin.round,
          );
          canvas.drawPath(
            path,
            Paint()
              ..color = s.color
              ..strokeWidth = s.strokeWidth
              ..style = PaintingStyle.stroke
              ..strokeCap = StrokeCap.round
              ..strokeJoin = StrokeJoin.round,
          );
        } else {
          final paint = Paint()
            ..color = s.color
            ..strokeWidth = s.strokeWidth
            ..style = PaintingStyle.stroke
            ..strokeCap = StrokeCap.round;
          if (s.style == LineStrokeStyle.dashed) {
            _drawStyledPath(canvas, path, paint, dash: 7, gap: 4.5);
          } else {
            _drawStyledPath(canvas, path, paint, dash: 1.5, gap: 5.5);
          }
        }

        // 4e. 3D glossy spherical nodes on key vertices
        final nodeStep = seg.length > 14 ? (seg.length / 6).ceil() : 1;
        for (var k = 0; k < seg.length; k++) {
          if (k == 0 || k == seg.length - 1 || k % nodeStep == 0) {
            final radius =
                k == seg.length - 1 ? 3.8 : (s.style == LineStrokeStyle.solid ? 2.8 : 2.3);
            _draw3DSphere(canvas, frontPts[k], radius, s.color, null);
          }
        }
      }
    }

    // 5. X-axis labels
    final labelIndices = <int>{0, ?todayIndex, (count - 1) ~/ 2, count - 1}
        .toList()
      ..sort();
    double lastLabelRight = -100;
    for (final idx in labelIndices) {
      if (idx < 0 || idx >= count) continue;
      final text = _fmtLabel(idx);
      final base = project(idx, 0, 0);
      final x = (base.dx - 15).clamp(padLeft, size.width - 42);
      if (x < lastLabelRight + 6) continue;
      _drawText(
        canvas,
        text,
        Offset(x, padTop + chartH + 7),
        fontSize: 9,
        color: labelColor,
      );
      lastLabelRight = x + text.length * 5.2;
    }

    // 6. Interactive 3D hover laser slice plane
    if (hoverIndex != null && hoverIndex! >= 0 && hoverIndex! < count) {
      final fB = project(hoverIndex!, 0, 0);
      final fT = project(hoverIndex!, maxY, 0);
      final bB = project(hoverIndex!, 0, 1);
      final bT = project(hoverIndex!, maxY, 1);

      if (depthFactor > 0.05) {
        final slice = Path()
          ..moveTo(fB.dx, fB.dy)
          ..lineTo(fT.dx, fT.dy)
          ..lineTo(bT.dx, bT.dy)
          ..lineTo(bB.dx, bB.dy)
          ..close();
        canvas.drawPath(
          slice,
          Paint()..color = todayColor.withValues(alpha: 0.12 * depthFactor),
        );
      }
      canvas.drawLine(
        fB,
        fT,
        Paint()
          ..color = todayColor.withValues(alpha: 0.65)
          ..strokeWidth = 1.4,
      );
      for (var sIdx = 0; sIdx < series.length; sIdx++) {
        final s = series[sIdx];
        if (hoverIndex! >= s.values.length || s.values[hoverIndex!] == null) {
          continue;
        }
        final zFront = n <= 1 ? 0.18 : 0.06 + (sIdx / n) * 0.72;
        final pt = project(hoverIndex!, s.values[hoverIndex!]!, zFront);
        final floorPt = project(hoverIndex!, 0, zFront);
        _draw3DSphere(canvas, pt, 4.6, s.color, floorPt);
      }
    }
  }

  @override
  bool shouldRepaint(covariant _MultiLine3DPainter old) =>
      old.hoverIndex != hoverIndex ||
      old.depthFactor != depthFactor ||
      old.maxY != maxY ||
      old.labels != labels ||
      old.series != series ||
      old.referenceLines != referenceLines;
}

/// Interactive **3D extruded stacked volume chart** — used in Journal for the
/// Academic Time Breakdown (`Independent study` / `Formal class` / `Supervised papers`).
class Stacked3DAreaChart extends StatefulWidget {
  const Stacked3DAreaChart({
    super.key,
    required this.title,
    required this.subtitle,
    required this.dates,
    required this.layers,
    this.unit = 'h',
    this.height = 220,
  });

  final String title;
  final String subtitle;
  final List<String> dates;
  final List<Stacked3DLayer> layers;
  final String unit;
  final double height;

  @override
  State<Stacked3DAreaChart> createState() => _Stacked3DAreaChartState();
}

class _Stacked3DAreaChartState extends State<Stacked3DAreaChart> {
  int? _hoverIndex;
  bool _is3D = true;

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
    final padded = m * 1.2;
    final step = padded <= 4 ? 1.0 : (padded <= 12 ? 2.0 : 4.0);
    return (padded / step).ceil() * step;
  }

  void _updateHover(Offset localPos, double chartWidth) {
    if (widget.dates.length < 2 || chartWidth <= 0) return;
    final padLeft = 40.0;
    final padRight = _is3D ? 28.0 : 12.0;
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
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: c.surfaceContainerLow,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: c.outline),
        boxShadow: [
          BoxShadow(
            color: c.shadowColor.withValues(alpha: c.isDark ? 0.35 : 0.14),
            blurRadius: 14,
            offset: const Offset(0, 6),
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
                    Text(
                      widget.subtitle,
                      style: TrululuTypography.labelSm(context),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              _DepthTogglePill(
                is3D: _is3D,
                onTap: () => setState(() => _is3D = !_is3D),
              ),
            ],
          ),
          const SizedBox(height: 10),
          if (_hoverIndex != null && _hoverIndex! < widget.dates.length)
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
                    for (final l in widget.layers)
                      if (_hoverIndex! < l.values.length)
                        Text(
                          '${l.label}: ${_fmtNum(l.values[_hoverIndex!])}${widget.unit}',
                          style: TrululuTypography.labelSm(
                            context,
                            color: l.color,
                          ),
                        ),
                  ],
                ),
              ),
            ),
          TweenAnimationBuilder<double>(
            tween: Tween<double>(end: _is3D ? 1.0 : 0.0),
            duration: const Duration(milliseconds: 280),
            curve: Curves.easeOutCubic,
            builder: (_, depthFactor, _) => LayoutBuilder(
              builder: (_, constraints) => GestureDetector(
                onTapDown: (d) =>
                    _updateHover(d.localPosition, constraints.maxWidth),
                onHorizontalDragUpdate: (d) =>
                    _updateHover(d.localPosition, constraints.maxWidth),
                child: SizedBox(
                  width: constraints.maxWidth,
                  height: widget.height,
                  child: CustomPaint(
                    painter: _Stacked3DAreaPainter(
                      dates: widget.dates,
                      layers: widget.layers,
                      maxY: maxY,
                      unit: widget.unit,
                      depthFactor: depthFactor,
                      hoverIndex: _hoverIndex,
                      isDark: c.isDark,
                      surfaceColor: c.surfaceContainerLow,
                      gridColor: c.outlineVariant,
                      labelColor: c.onSurfaceVariant,
                      highlightColor: c.primary,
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

class _Stacked3DAreaPainter extends CustomPainter {
  const _Stacked3DAreaPainter({
    required this.dates,
    required this.layers,
    required this.maxY,
    required this.unit,
    required this.depthFactor,
    required this.hoverIndex,
    required this.isDark,
    required this.surfaceColor,
    required this.gridColor,
    required this.labelColor,
    required this.highlightColor,
  });

  final List<String> dates;
  final List<Stacked3DLayer> layers;
  final double maxY;
  final String unit;
  final double depthFactor;
  final int? hoverIndex;
  final bool isDark;
  final Color surfaceColor;
  final Color gridColor;
  final Color labelColor;
  final Color highlightColor;

  @override
  void paint(Canvas canvas, Size size) {
    final count = dates.length;
    if (count < 2 || layers.isEmpty) return;

    final depthX = 20.0 * depthFactor;
    final depthY = 14.0 * depthFactor;
    const padLeft = 40.0;
    final padRight = 10.0 + depthX;
    final padTop = 16.0 + depthY;
    const padBottom = 24.0;
    final chartW = math.max(1.0, size.width - padLeft - padRight);
    final chartH = math.max(1.0, size.height - padTop - padBottom);

    Offset project(int i, double v, double z) {
      final bx = padLeft + (i / (count - 1)) * chartW;
      final by = padTop + chartH - (v.clamp(0.0, maxY) / maxY) * chartH;
      return Offset(bx + z * depthX, by - z * depthY);
    }

    _draw3DStage(
      canvas: canvas,
      project: project,
      maxY: maxY,
      lastIdx: count - 1,
      depthFactor: depthFactor,
      isDark: isDark,
      surfaceColor: surfaceColor,
      gridColor: gridColor,
      labelColor: labelColor,
      unit: unit,
      count: count,
    );

    final cumulative = <List<double>>[];
    final running = List<double>.filled(count, 0.0);
    for (final l in layers) {
      final next = List<double>.generate(count, (i) {
        final v = i < l.values.length ? math.max(0.0, l.values[i]) : 0.0;
        running[i] += v;
        return running[i];
      });
      cumulative.add(next);
    }

    const zFront = 0.14;
    const zBack = 0.72;

    // Draw slabs from bottom layer up so top roofs layer cleanly in 3D.
    for (var lIdx = 0; lIdx < layers.length; lIdx++) {
      final layer = layers[lIdx];
      final topVals = cumulative[lIdx];
      final botVals = lIdx == 0
          ? List<double>.filled(count, 0.0)
          : cumulative[lIdx - 1];

      final frontTop = [for (var i = 0; i < count; i++) project(i, topVals[i], zFront)];
      final frontBot = [for (var i = 0; i < count; i++) project(i, botVals[i], zFront)];
      final backTop = [for (var i = 0; i < count; i++) project(i, topVals[i], zBack)];
      final backBot = [for (var i = 0; i < count; i++) project(i, botVals[i], zBack)];

      // Front sculpted face
      final frontPath = Path()..moveTo(frontBot.first.dx, frontBot.first.dy);
      for (final p in frontTop) {
        frontPath.lineTo(p.dx, p.dy);
      }
      for (var i = frontBot.length - 1; i >= 0; i--) {
        frontPath.lineTo(frontBot[i].dx, frontBot[i].dy);
      }
      frontPath.close();
      canvas.drawPath(
        frontPath,
        Paint()
          ..shader = LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [
              layer.color.withValues(alpha: 0.90),
              _darken(layer.color, 0.14).withValues(alpha: 0.78),
            ],
          ).createShader(Rect.fromLTWH(padLeft, padTop, chartW, chartH)),
      );

      // Extruded 3D roof face on top edge
      if (depthFactor > 0.05) {
        for (var i = 0; i < count - 1; i++) {
          final roof = Path()
            ..moveTo(frontTop[i].dx, frontTop[i].dy)
            ..lineTo(frontTop[i + 1].dx, frontTop[i + 1].dy)
            ..lineTo(backTop[i + 1].dx, backTop[i + 1].dy)
            ..lineTo(backTop[i].dx, backTop[i].dy)
            ..close();
          canvas.drawPath(
            roof,
            Paint()
              ..color = _lighten(layer.color, isDark ? 0.16 : 0.22)
                  .withValues(alpha: 0.88),
          );
        }
        // Right end-cap wall
        final endCap = Path()
          ..moveTo(frontBot.last.dx, frontBot.last.dy)
          ..lineTo(frontTop.last.dx, frontTop.last.dy)
          ..lineTo(backTop.last.dx, backTop.last.dy)
          ..lineTo(backBot.last.dx, backBot.last.dy)
          ..close();
        canvas.drawPath(
          endCap,
          Paint()..color = _darken(layer.color, 0.24).withValues(alpha: 0.92),
        );
      }

      // Specular crest line
      final ridge = Path()..moveTo(frontTop.first.dx, frontTop.first.dy);
      for (final p in frontTop.skip(1)) {
        ridge.lineTo(p.dx, p.dy);
      }
      canvas.drawPath(
        ridge,
        Paint()
          ..color = Colors.white.withValues(alpha: isDark ? 0.30 : 0.55)
          ..strokeWidth = 1.2
          ..style = PaintingStyle.stroke,
      );
    }

    // X-axis labels
    final indices = <int>{0, (count - 1) ~/ 2, count - 1}.toList()..sort();
    for (final idx in indices) {
      final base = project(idx, 0, 0);
      _drawText(
        canvas,
        ColomboTime.formatDayMonth(dates[idx]),
        Offset((base.dx - 16).clamp(padLeft, size.width - 42), padTop + chartH + 7),
        fontSize: 9,
        color: labelColor,
      );
    }

    // Interactive hover slice
    if (hoverIndex != null && hoverIndex! >= 0 && hoverIndex! < count) {
      final fB = project(hoverIndex!, 0, zFront);
      final fT = project(hoverIndex!, maxY, zFront);
      canvas.drawLine(
        fB,
        fT,
        Paint()
          ..color = highlightColor.withValues(alpha: 0.65)
          ..strokeWidth = 1.4,
      );
      for (var lIdx = 0; lIdx < layers.length; lIdx++) {
        final pt = project(hoverIndex!, cumulative[lIdx][hoverIndex!], zFront);
        _draw3DSphere(canvas, pt, 4, layers[lIdx].color, null);
      }
    }
  }

  @override
  bool shouldRepaint(covariant _Stacked3DAreaPainter old) =>
      old.hoverIndex != hoverIndex ||
      old.depthFactor != depthFactor ||
      old.maxY != maxY ||
      old.layers != layers;
}

/// True **3D isometric stacked cube ledger** replacing flat Journal squares.
class Journal3DCubeLedger extends StatelessWidget {
  const Journal3DCubeLedger({
    super.key,
    required this.columns,
    required this.onSelectDay,
  });

  final List<CubeDayColumn> columns;
  final ValueChanged<String> onSelectDay;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final maxCubes = columns.fold<int>(
      1,
      (best, col) => math.max(best, col.cubeColors.length),
    );
    final manyDays = columns.length > 10;
    final colWidth = manyDays ? 28.0 : null;
    final height = math.max(138.0, math.min(200.0, 56.0 + maxCubes * 17.0));

    Widget buildCol(CubeDayColumn col) {
      return GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => onSelectDay(col.date),
        child: SizedBox(
          width: colWidth,
          height: height,
          child: CustomPaint(
            painter: _CubeColumn3DPainter(
              column: col,
              isDark: c.isDark,
              primaryColor: c.primary,
              highlightColor: c.plannerNote,
              outlineColor: c.outlineVariant,
              textColor: col.isSelected ? c.primary : c.onSurfaceVariant,
            ),
          ),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.fromLTRB(8, 12, 8, 8),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [
            c.plannerPaper,
            c.surfaceContainer.withValues(alpha: 0.7),
          ],
        ),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: c.outline),
      ),
      child: manyDays
          ? SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [for (final col in columns) buildCol(col)],
              ),
            )
          : Row(
              children: [
                for (final col in columns) Expanded(child: buildCol(col)),
              ],
            ),
    );
  }
}

class _CubeColumn3DPainter extends CustomPainter {
  const _CubeColumn3DPainter({
    required this.column,
    required this.isDark,
    required this.primaryColor,
    required this.highlightColor,
    required this.outlineColor,
    required this.textColor,
  });

  final CubeDayColumn column;
  final bool isDark;
  final Color primaryColor;
  final Color highlightColor;
  final Color outlineColor;
  final Color textColor;

  @override
  void paint(Canvas canvas, Size size) {
    final w = math.min(18.0, size.width * 0.56);
    final h = math.min(13.0, w * 0.74);
    final dx = w * 0.36;
    final dy = w * 0.24;
    final cx = size.width / 2 - dx * 0.45;
    final floorY = size.height - 24.0;

    // Glowing selection pedestal
    if (column.isSelected) {
      final halo = RRect.fromRectAndRadius(
        Rect.fromLTRB(2, 4, size.width - 2, size.height - 2),
        const Radius.circular(8),
      );
      canvas.drawRRect(
        halo,
        Paint()..color = highlightColor.withValues(alpha: isDark ? 0.24 : 0.85),
      );
      canvas.drawRRect(
        halo,
        Paint()
          ..color = primaryColor.withValues(alpha: 0.75)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.3,
      );
    }

    // 3D base tile on the floor
    final baseTile = Path()
      ..moveTo(cx - w / 2 - 2, floorY + 2)
      ..lineTo(cx + w / 2 + 2, floorY + 2)
      ..lineTo(cx + w / 2 + 2 + dx, floorY + 2 - dy)
      ..lineTo(cx - w / 2 - 2 + dx, floorY + 2 - dy)
      ..close();
    canvas.drawPath(
      baseTile,
      Paint()
        ..color = column.isToday
            ? primaryColor.withValues(alpha: 0.28)
            : outlineColor.withValues(alpha: isDark ? 0.35 : 0.6),
    );

    // Stacked 3D isometric cubes (bottom -> top)
    final stackStep = h + 2.5;
    for (var i = 0; i < column.cubeColors.length; i++) {
      final baseColor = column.cubeColors[i];
      final yBottom = floorY - i * stackStep;
      final yTop = yBottom - h;
      final x0 = cx - w / 2;
      final x1 = cx + w / 2;

      // Ground drop shadow under bottom cube
      if (i == 0) {
        canvas.drawOval(
          Rect.fromCenter(
            center: Offset(cx + dx * 0.5, floorY + 2.5),
            width: w + dx * 0.8,
            height: 4.5,
          ),
          Paint()..color = Colors.black.withValues(alpha: isDark ? 0.32 : 0.14),
        );
      }

      // Front face
      final front = Path()
        ..moveTo(x0, yBottom)
        ..lineTo(x1, yBottom)
        ..lineTo(x1, yTop)
        ..lineTo(x0, yTop)
        ..close();
      canvas.drawPath(
        front,
        Paint()
          ..shader = LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [_lighten(baseColor, 0.04), _darken(baseColor, 0.08)],
          ).createShader(Rect.fromLTWH(x0, yTop, w, h)),
      );

      // Right shaded bevel face
      final right = Path()
        ..moveTo(x1, yBottom)
        ..lineTo(x1 + dx, yBottom - dy)
        ..lineTo(x1 + dx, yTop - dy)
        ..lineTo(x1, yTop)
        ..close();
      canvas.drawPath(right, Paint()..color = _darken(baseColor, 0.20));

      // Top lit face
      final top = Path()
        ..moveTo(x0, yTop)
        ..lineTo(x1, yTop)
        ..lineTo(x1 + dx, yTop - dy)
        ..lineTo(x0 + dx, yTop - dy)
        ..close();
      canvas.drawPath(
        top,
        Paint()..color = _lighten(baseColor, isDark ? 0.14 : 0.20),
      );

      // Crisp specular highlight edges
      final edgePaint = Paint()
        ..color = Colors.black.withValues(alpha: isDark ? 0.28 : 0.12)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 0.7;
      canvas.drawPath(front, edgePaint);
      canvas.drawPath(right, edgePaint);
      canvas.drawPath(top, edgePaint);
    }

    // Day number label
    final tp = TextPainter(
      text: TextSpan(
        text: column.dayLabel,
        style: TextStyle(
          fontSize: 9.5,
          fontWeight: column.isSelected || column.isToday
              ? FontWeight.w700
              : FontWeight.w500,
          color: textColor,
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(canvas, Offset((size.width - tp.width) / 2, size.height - 16));
  }

  @override
  bool shouldRepaint(covariant _CubeColumn3DPainter old) =>
      old.column.isSelected != column.isSelected ||
      old.column.cubeColors.length != column.cubeColors.length ||
      old.isDark != isDark;
}

/// Glossy **3D beveled progress bar** with inner track depth and top specular sheen.
class Progress3DBar extends StatelessWidget {
  const Progress3DBar({
    super.key,
    required this.ratio,
    required this.color,
    this.height = 12,
  });

  final double ratio;
  final Color color;
  final double height;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final clamped = ratio.clamp(0.0, 1.0);
    return Container(
      height: height,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(999),
        gradient: LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [
            _darken(c.surfaceContainerHigh, c.isDark ? 0.08 : 0.06),
            c.surfaceContainerHigh,
          ],
        ),
        boxShadow: [
          BoxShadow(
            color: c.shadowColor.withValues(alpha: c.isDark ? 0.35 : 0.14),
            blurRadius: 3,
            offset: const Offset(0, 1.5),
          ),
        ],
      ),
      child: LayoutBuilder(
        builder: (_, constraints) {
          final fillW = constraints.maxWidth * clamped;
          if (fillW <= 0.5) return const SizedBox.shrink();
          return Align(
            alignment: Alignment.centerLeft,
            child: Container(
              width: fillW,
              height: height,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(999),
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [
                    _lighten(color, 0.18),
                    color,
                    _darken(color, 0.14),
                  ],
                ),
                boxShadow: [
                  BoxShadow(
                    color: color.withValues(alpha: 0.35),
                    blurRadius: 6,
                    offset: const Offset(0, 2),
                  ),
                ],
              ),
              child: Align(
                alignment: Alignment.topCenter,
                child: Container(
                  margin: const EdgeInsets.fromLTRB(4, 1.5, 4, 0),
                  height: height * 0.28,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(999),
                    color: Colors.white.withValues(alpha: 0.38),
                  ),
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

/// Tactile **3D extruded stacked horizontal pill bar** for NIE subject period
/// breakdown and Journal Academic Time Split.
class Stacked3DSegmentBar extends StatelessWidget {
  const Stacked3DSegmentBar({
    super.key,
    required this.segments,
    this.height = 14,
  });

  final List<Segment3D> segments;
  final double height;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final visible = segments.where((s) => s.value > 0).toList();
    return Container(
      height: height,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(999),
        color: c.surfaceContainerHigh,
        boxShadow: [
          BoxShadow(
            color: c.shadowColor.withValues(alpha: c.isDark ? 0.35 : 0.16),
            blurRadius: 5,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Stack(
        children: [
          Row(
            children: [
              for (final s in visible)
                Expanded(
                  flex: (s.value * 100).round().clamp(1, 100000),
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [
                          _lighten(s.color, 0.18),
                          s.color,
                          _darken(s.color, 0.16),
                        ],
                      ),
                    ),
                    child: const SizedBox.expand(),
                  ),
                ),
            ],
          ),
          // Continuous glossy specular highlight along top ridge
          Positioned(
            left: 4,
            right: 4,
            top: 1.8,
            child: Container(
              height: height * 0.25,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(999),
                color: Colors.white.withValues(alpha: 0.34),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

void _draw3DStage({
  required Canvas canvas,
  required Offset Function(int i, double v, double z) project,
  required double maxY,
  required int lastIdx,
  required double depthFactor,
  required bool isDark,
  required Color surfaceColor,
  required Color gridColor,
  required Color labelColor,
  required String unit,
  required int count,
}) {
  final f00 = project(0, 0, 0);
  final f10 = project(lastIdx, 0, 0);
  final f01 = project(0, maxY, 0);
  final b00 = project(0, 0, 1);
  final b10 = project(lastIdx, 0, 1);
  final b01 = project(0, maxY, 1);
  final b11 = project(lastIdx, maxY, 1);

  if (depthFactor > 0.05) {
    // Back wall gradient
    final backWall = Path()
      ..moveTo(b00.dx, b00.dy)
      ..lineTo(b10.dx, b10.dy)
      ..lineTo(b11.dx, b11.dy)
      ..lineTo(b01.dx, b01.dy)
      ..close();
    canvas.drawPath(
      backWall,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [
            isDark
                ? Colors.white.withValues(alpha: 0.04 * depthFactor)
                : _darken(surfaceColor, 0.03),
            isDark
                ? Colors.black.withValues(alpha: 0.16 * depthFactor)
                : _darken(surfaceColor, 0.06),
          ],
        ).createShader(backWall.getBounds()),
    );

    // Left depth wall
    final leftWall = Path()
      ..moveTo(f00.dx, f00.dy)
      ..lineTo(f01.dx, f01.dy)
      ..lineTo(b01.dx, b01.dy)
      ..lineTo(b00.dx, b00.dy)
      ..close();
    canvas.drawPath(
      leftWall,
      Paint()
        ..color = isDark
            ? Colors.black.withValues(alpha: 0.18 * depthFactor)
            : _darken(surfaceColor, 0.08),
    );

    // Perspective floor
    final floor = Path()
      ..moveTo(f00.dx, f00.dy)
      ..lineTo(f10.dx, f10.dy)
      ..lineTo(b10.dx, b10.dy)
      ..lineTo(b00.dx, b00.dy)
      ..close();
    canvas.drawPath(
      floor,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [
            isDark
                ? Colors.black.withValues(alpha: 0.28 * depthFactor)
                : _darken(surfaceColor, 0.11),
            isDark
                ? Colors.black.withValues(alpha: 0.08 * depthFactor)
                : _darken(surfaceColor, 0.04),
          ],
        ).createShader(floor.getBounds()),
    );
  }

  // Horizontal gridlines on back wall + depth ticks on left wall
  const ticks = 4;
  final gridPaint = Paint()
    ..color = gridColor.withValues(alpha: isDark ? 0.42 : 0.72)
    ..strokeWidth = 0.9;
  for (var i = 0; i <= ticks; i++) {
    final val = (maxY / ticks) * i;
    final bL = project(0, val, 1);
    final bR = project(lastIdx, val, 1);
    final fL = project(0, val, 0);
    canvas.drawLine(bL, bR, gridPaint);
    if (depthFactor > 0.05) {
      canvas.drawLine(fL, bL, gridPaint);
    }
    final label = '${_fmtNum(val)}$unit';
    _drawText(
      canvas,
      label,
      Offset(2, fL.dy - 6),
      fontSize: 9.2,
      color: labelColor,
    );
  }

  // Floor depth ribs
  if (depthFactor > 0.05) {
    final vSteps = math.min(6, count - 1);
    for (var k = 0; k <= vSteps; k++) {
      final idx = ((k / vSteps) * lastIdx).round();
      canvas.drawLine(
        project(idx, 0, 0),
        project(idx, 0, 1),
        Paint()
          ..color = gridColor.withValues(alpha: 0.35 * depthFactor)
          ..strokeWidth = 0.8,
      );
    }
  }

  // Crisp baseline strut
  canvas.drawLine(
    f00,
    f10,
    Paint()
      ..color = labelColor.withValues(alpha: 0.45)
      ..strokeWidth = 1.2,
  );
}

void _draw3DSphere(
  Canvas canvas,
  Offset center,
  double radius,
  Color color,
  Offset? floorShadow,
) {
  if (floorShadow != null) {
    canvas.drawOval(
      Rect.fromCenter(center: floorShadow, width: radius * 2.2, height: 3.5),
      Paint()..color = color.withValues(alpha: 0.25),
    );
  }
  canvas.drawCircle(
    center + const Offset(0, 1.3),
    radius,
    Paint()..color = _darken(color, 0.35).withValues(alpha: 0.38),
  );
  canvas.drawCircle(
    center,
    radius,
    Paint()
      ..shader = RadialGradient(
        center: const Alignment(-0.35, -0.4),
        radius: 0.9,
        colors: [_lighten(color, 0.32), color, _darken(color, 0.22)],
      ).createShader(Rect.fromCircle(center: center, radius: radius)),
  );
}

void _drawPillTag(
  Canvas canvas,
  String text,
  Offset offset,
  Color color, {
  required bool isDark,
}) {
  final tp = TextPainter(
    text: TextSpan(
      text: text,
      style: TextStyle(
        fontSize: 8.5,
        fontWeight: FontWeight.w700,
        color: isDark ? _lighten(color, 0.28) : _darken(color, 0.20),
      ),
    ),
    textDirection: TextDirection.ltr,
  )..layout();
  final rect = RRect.fromRectAndRadius(
    Rect.fromLTWH(offset.dx, offset.dy, tp.width + 8, tp.height + 3),
    const Radius.circular(6),
  );
  canvas.drawRRect(
    rect,
    Paint()
      ..color = isDark
          ? const Color(0xFF1C2431).withValues(alpha: 0.90)
          : Colors.white.withValues(alpha: 0.92),
  );
  canvas.drawRRect(
    rect,
    Paint()
      ..color = color.withValues(alpha: 0.65)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 0.9,
  );
  tp.paint(canvas, Offset(offset.dx + 4, offset.dy + 1.5));
}

void _drawDashedLine(
  Canvas canvas,
  Offset a,
  Offset b,
  Paint paint, {
  double dash = 5,
  double gap = 4,
}) {
  final total = (b - a).distance;
  if (total <= 0) return;
  final dir = (b - a) / total;
  var dist = 0.0;
  while (dist < total) {
    final end = math.min(dist + dash, total);
    canvas.drawLine(a + dir * dist, a + dir * end, paint);
    dist += dash + gap;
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
