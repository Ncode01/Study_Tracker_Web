import 'dart:ui';

import 'package:material_ui/material_ui.dart';

import 'trululu_theme.dart';

/// Paints the signature 18px graph-paper notebook background behind screens.
class NotebookGridBackground extends StatelessWidget {
  const NotebookGridBackground({
    super.key,
    required this.child,
    this.backgroundColor,
    this.gridStep = 18,
  });

  final Widget child;
  final Color? backgroundColor;
  final double gridStep;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return ColoredBox(
      color: backgroundColor ?? c.surface,
      child: CustomPaint(
        painter: _GridPainter(color: c.gridLine, step: gridStep),
        child: child,
      ),
    );
  }
}

class _GridPainter extends CustomPainter {
  const _GridPainter({required this.color, required this.step});

  final Color color;
  final double step;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = 1;
    for (double x = 0; x <= size.width; x += step) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), paint);
    }
    for (double y = 0; y <= size.height; y += step) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), paint);
    }
  }

  @override
  bool shouldRepaint(covariant _GridPainter oldDelegate) =>
      oldDelegate.color != color || oldDelegate.step != step;
}

/// Crisp paper card with subtle ink drop-shadow matching Stitch `.paper-shadow`.
class PaperCard extends StatelessWidget {
  const PaperCard({
    super.key,
    required this.child,
    this.color,
    this.borderColor,
    this.borderWidth = 1,
    this.padding = const EdgeInsets.all(TrululuSpacing.lg),
    this.radius = TrululuSpacing.radiusLg,
    this.elevated = true,
    this.clip = false,
  });

  final Widget child;
  final Color? color;
  final Color? borderColor;
  final double borderWidth;
  final EdgeInsetsGeometry padding;
  final double radius;
  final bool elevated;
  final bool clip;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return Container(
      clipBehavior: clip ? Clip.antiAlias : Clip.none,
      decoration: BoxDecoration(
        color: color ?? c.surfaceContainerLow,
        borderRadius: BorderRadius.circular(radius),
        border: Border.all(
          color: (borderColor ?? c.outline).withValues(alpha: borderColor != null ? 1.0 : 0.85),
          width: borderWidth,
        ),
        boxShadow: elevated
            ? [
                BoxShadow(
                  color: c.shadowColor.withValues(alpha: c.isDark ? 0.24 : 0.08),
                  offset: const Offset(0, 5),
                  blurRadius: 14,
                ),
                BoxShadow(
                  color: c.shadowColor.withValues(alpha: 0.04),
                  offset: const Offset(0, 1),
                  blurRadius: 1,
                ),
              ]
            : null,
      ),
      child: Material(
        type: MaterialType.transparency,
        borderRadius: BorderRadius.circular(radius),
        clipBehavior: clip ? Clip.antiAlias : Clip.none,
        child: Padding(padding: padding, child: child),
      ),
    );
  }
}

/// Dashed-border card visually encoding **Planned** / **Tentative** / **Remaining**
/// states (contrasted against solid borders for actual / recorded work).
class DashedPaperCard extends StatelessWidget {
  const DashedPaperCard({
    super.key,
    required this.child,
    this.color,
    this.dashColor,
    this.padding = EdgeInsets.zero,
    this.radius = TrululuSpacing.radiusLg,
  });

  final Widget child;
  final Color? color;
  final Color? dashColor;
  final EdgeInsetsGeometry padding;
  final double radius;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return CustomPaint(
      painter: _DashedRoundedRectPainter(
        color: dashColor ?? c.outline,
        radius: radius,
        strokeWidth: 1.2,
        dashWidth: 5,
        dashSpace: 4,
      ),
      child: Container(
        decoration: BoxDecoration(
          color: color ?? c.surfaceContainerLow,
          borderRadius: BorderRadius.circular(radius),
        ),
        padding: padding,
        child: child,
      ),
    );
  }
}

class _DashedRoundedRectPainter extends CustomPainter {
  const _DashedRoundedRectPainter({
    required this.color,
    required this.radius,
    required this.strokeWidth,
    required this.dashWidth,
    required this.dashSpace,
  });

  final Color color;
  final double radius;
  final double strokeWidth;
  final double dashWidth;
  final double dashSpace;

  @override
  void paint(Canvas canvas, Size size) {
    final rrect = RRect.fromRectAndRadius(
      Offset.zero & size,
      Radius.circular(radius),
    );
    final path = Path()..addRRect(rrect);
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth;

    for (final metric in path.computeMetrics()) {
      double distance = 0;
      while (distance < metric.length) {
        final next = (distance + dashWidth).clamp(0.0, metric.length);
        canvas.drawPath(metric.extractPath(distance, next), paint);
        distance += dashWidth + dashSpace;
      }
    }
  }

  @override
  bool shouldRepaint(covariant _DashedRoundedRectPainter oldDelegate) =>
      oldDelegate.color != color ||
      oldDelegate.radius != radius ||
      oldDelegate.strokeWidth != strokeWidth;
}

/// Dashed study-square placeholder for remaining daily target slots.
class DashedSquare extends StatelessWidget {
  const DashedSquare({super.key, this.size = 16});
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return SizedBox(
      width: size,
      height: size,
      child: CustomPaint(
        painter: _DashedRoundedRectPainter(
          color: c.outline,
          radius: 4,
          strokeWidth: 1.2,
          dashWidth: 3,
          dashSpace: 2.5,
        ),
      ),
    );
  }
}

/// Filled study-square matching Wijeya graph-paper tracker style.
class StudySquare extends StatelessWidget {
  const StudySquare({
    super.key,
    required this.color,
    this.size = 16,
    this.radius = 4,
    this.tooltip,
  });

  final Color color;
  final double size;
  final double radius;
  final String? tooltip;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final box = Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(radius),
        border: Border.all(color: c.onSurface, width: 1),
      ),
    );
    if (tooltip == null) return box;
    return Tooltip(message: tooltip!, child: box);
  }
}

/// Highlighter-underlined Lora italic display title matching Today & Planner.
class HighlighterTitle extends StatelessWidget {
  const HighlighterTitle(this.text, {super.key, this.showHighlight = true});
  final String text;
  final bool showHighlight;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return Stack(
      clipBehavior: Clip.none,
      children: [
        if (showHighlight)
          Positioned(
            left: -2,
            right: -2,
            bottom: 2,
            height: 7,
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: c.highlighter,
                borderRadius: BorderRadius.circular(3),
              ),
            ),
          ),
        Text(text, style: TrululuTypography.display(context)),
      ],
    );
  }
}

/// Compact subject color dot.
class SubjectDot extends StatelessWidget {
  const SubjectDot({
    super.key,
    required this.color,
    this.size = 10,
    this.outlined = false,
  });

  final Color color;
  final double size;
  final bool outlined;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: color,
        shape: BoxShape.circle,
        border: outlined ? Border.all(color: c.onSurface, width: 1) : null,
      ),
    );
  }
}

/// Top-bar sync status chip (`Synced`, `Offline cache`, `Local only`, `Syncing`).
class SyncBadge extends StatelessWidget {
  const SyncBadge({
    super.key,
    required this.label,
    required this.dotColor,
    this.onTap,
  });

  final String label;
  final Color dotColor;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return Material(
      color: c.surfaceContainerLow,
      shape: StadiumBorder(side: BorderSide(color: c.outline)),
      child: InkWell(
        onTap: onTap,
        customBorder: const StadiumBorder(),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 8,
                height: 8,
                decoration: BoxDecoration(color: dotColor, shape: BoxShape.circle),
              ),
              const SizedBox(width: 6),
              Text(
                label,
                style: TrululuTypography.labelSm(context, color: c.onSurfaceVariant),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Frosted-glass sticky top header bar matching the Stitch notebook screens.
class FrostedTopBar extends StatelessWidget {
  const FrostedTopBar({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return ClipRect(
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: 12, sigmaY: 12),
        child: Container(
          decoration: BoxDecoration(
            color: c.surfaceContainer.withValues(alpha: 0.90),
            border: Border(bottom: BorderSide(color: c.outline)),
          ),
          child: SafeArea(
            bottom: false,
            child: Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: TrululuSpacing.pageMargin,
                vertical: 10,
              ),
              child: child,
            ),
          ),
        ),
      ),
    );
  }
}

/// Renders the extracted Flork ballpoint-pen doodle artwork with multiply blend
/// on light cream paper and subtle cream circular badge on dark mode.
class FlorkSketch extends StatelessWidget {
  const FlorkSketch({
    super.key,
    required this.assetPath,
    this.size = 76,
    this.circular = false,
  });

  final String assetPath;
  final double size;
  final bool circular;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final img = Image.asset(
      assetPath,
      width: size,
      height: size,
      fit: BoxFit.cover,
      colorBlendMode: c.isDark ? null : BlendMode.multiply,
    );
    if (circular) {
      return Container(
        width: size,
        height: size,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: c.isDark ? const Color(0xFFF6F2E8) : Colors.transparent,
        ),
        child: img,
      );
    }
    return Container(
      width: size,
      height: size,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(TrululuSpacing.radiusSm),
        color: c.isDark ? const Color(0xFFF6F2E8) : Colors.transparent,
      ),
      child: img,
    );
  }
}

/// Safely pops the current route only if it is still the active top route and
/// can be popped. Prevents red-screen double-pop crashes when users tap Cancel
/// rapidly during a dialog/sheet exit animation.
void safePop<T>(BuildContext context, [T? result]) {
  final route = ModalRoute.of(context);
  if (route == null || !route.isCurrent) return;
  final nav = Navigator.of(context);
  if (nav.canPop()) {
    nav.pop<T>(result);
  }
}

/// Owns [TextEditingController] instances created inside a dialog and disposes
/// them in [State.dispose], which Flutter runs strictly *after* the route's
/// exit animation finishes — eliminating "TextEditingController was used after
/// being disposed" red-screen crashes on Cancel / dismiss.
class ManagedDialogScope {
  final Map<String, TextEditingController> _controllers = {};

  TextEditingController controller(String key, {String text = ''}) =>
      _controllers.putIfAbsent(key, () => TextEditingController(text: text));

  void _dispose() {
    for (final c in _controllers.values) {
      c.dispose();
    }
    _controllers.clear();
  }
}

class _ManagedDialogHost extends StatefulWidget {
  const _ManagedDialogHost({required this.builder});

  final Widget Function(BuildContext context, ManagedDialogScope scope) builder;

  @override
  State<_ManagedDialogHost> createState() => _ManagedDialogHostState();
}

class _ManagedDialogHostState extends State<_ManagedDialogHost> {
  final ManagedDialogScope _scope = ManagedDialogScope();

  @override
  void dispose() {
    _scope._dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.builder(context, _scope);
}

/// Wrapper around [showDialog] whose [ManagedDialogScope] guarantees every
/// [TextEditingController] stays alive through the entire exit transition.
Future<T?> showManagedDialog<T>({
  required BuildContext context,
  required Widget Function(BuildContext context, ManagedDialogScope scope)
      builder,
  bool barrierDismissible = true,
}) {
  return showDialog<T>(
    context: context,
    barrierDismissible: barrierDismissible,
    builder: (_) => _ManagedDialogHost(builder: builder),
  );
}
