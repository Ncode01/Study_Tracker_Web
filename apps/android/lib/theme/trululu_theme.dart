import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';

/// Exact design tokens extracted from Stitch project
/// "Doodle Sketch Practical Notebook" (Trululu).
class TrululuColors extends ThemeExtension<TrululuColors> {
  const TrululuColors({
    required this.surface,
    required this.onSurface,
    required this.surfaceContainerLow,
    required this.surfaceContainer,
    required this.surfaceContainerHigh,
    required this.onSurfaceVariant,
    required this.primary,
    required this.onPrimary,
    required this.primaryContainer,
    required this.onPrimaryContainer,
    required this.outline,
    required this.outlineVariant,
    required this.plannerPaper,
    required this.plannerLavender,
    required this.plannerNote,
    required this.gridLine,
    required this.shadowColor,
    required this.subjectMaths,
    required this.subjectPhysics,
    required this.subjectChemistry,
    required this.subjectOther,
    required this.highlighter,
    required this.success,
    required this.onSuccess,
    required this.warning,
    required this.onWarning,
    required this.error,
    required this.onError,
    required this.isDark,
  });

  final Color surface;
  final Color onSurface;
  final Color surfaceContainerLow;
  final Color surfaceContainer;
  final Color surfaceContainerHigh;
  final Color onSurfaceVariant;
  final Color primary;
  final Color onPrimary;
  final Color primaryContainer;
  final Color onPrimaryContainer;
  final Color outline;
  final Color outlineVariant;
  final Color plannerPaper;
  final Color plannerLavender;
  final Color plannerNote;
  final Color gridLine;
  final Color shadowColor;
  final Color subjectMaths;
  final Color subjectPhysics;
  final Color subjectChemistry;
  final Color subjectOther;
  final Color highlighter;
  final Color success;
  final Color onSuccess;
  final Color warning;
  final Color onWarning;
  final Color error;
  final Color onError;
  final bool isDark;

  static const light = TrululuColors(
    surface: Color(0xFFF9F6ED),
    onSurface: Color(0xFF2D416B),
    surfaceContainerLow: Color(0xFFFFFDF6),
    surfaceContainer: Color(0xFFF3EFE5),
    surfaceContainerHigh: Color(0xFFF0EADD),
    onSurfaceVariant: Color(0xFF566276),
    primary: Color(0xFF344C83),
    onPrimary: Color(0xFFFFFFFF),
    primaryContainer: Color(0xFFE4EAF1),
    onPrimaryContainer: Color(0xFF2D416B),
    outline: Color(0xFFDEDBD2),
    outlineVariant: Color(0xFFE6E2D8),
    plannerPaper: Color(0xFFFCF9F5),
    plannerLavender: Color(0xFFE9EAFA),
    plannerNote: Color(0xFFFFF6DF),
    gridLine: Color(0x0F2D416B), // rgba(45,65,107,0.06)
    shadowColor: Color(0x142D416B),
    subjectMaths: Color(0xFFE99C49),
    subjectPhysics: Color(0xFFE8D34F),
    subjectChemistry: Color(0xFFC68DBB),
    subjectOther: Color(0xFF91AB91),
    highlighter: Color(0xFFE8D34F),
    success: Color(0xFF72A984),
    onSuccess: Color(0xFF181F2B),
    warning: Color(0xFFD8A15D),
    onWarning: Color(0xFF181F2B),
    error: Color(0xFFA72D2D),
    onError: Color(0xFFFFFFFF),
    isDark: false,
  );

  static const dark = TrululuColors(
    surface: Color(0xFF181F2B),
    onSurface: Color(0xFFE7E1D6),
    surfaceContainerLow: Color(0xFF222B39),
    surfaceContainer: Color(0xFF1C2431),
    surfaceContainerHigh: Color(0xFF293343),
    onSurfaceVariant: Color(0xFFB8C5DA),
    primary: Color(0xFFB8C5DA),
    onPrimary: Color(0xFF181F2B),
    primaryContainer: Color(0xFF344052),
    onPrimaryContainer: Color(0xFFE7E1D6),
    outline: Color(0xFF394354),
    outlineVariant: Color(0xFF2E3746),
    plannerPaper: Color(0xFF1D2533),
    plannerLavender: Color(0xFF2C3148),
    plannerNote: Color(0xFF332F22),
    gridLine: Color(0x14B8C5DA),
    shadowColor: Color(0x40000000),
    subjectMaths: Color(0xFFE99C49),
    subjectPhysics: Color(0xFFE8D34F),
    subjectChemistry: Color(0xFFC68DBB),
    subjectOther: Color(0xFF91AB91),
    highlighter: Color(0x99E8D34F),
    success: Color(0xFF72A984),
    onSuccess: Color(0xFF181F2B),
    warning: Color(0xFFD8A15D),
    onWarning: Color(0xFF181F2B),
    error: Color(0xFFE06C6C),
    onError: Color(0xFF181F2B),
    isDark: true,
  );

  Color subjectColor(String? subjectIdOrName) {
    if (subjectIdOrName == null) return subjectOther;
    final lower = subjectIdOrName.toLowerCase();
    if (lower == 'al-2028-subject-0' ||
        lower == 'al-2028-subject-1' ||
        lower.contains('math')) {
      return subjectMaths;
    }
    if (lower == 'al-2028-subject-2' || lower.contains('phys')) {
      return subjectPhysics;
    }
    if (lower == 'al-2028-subject-3' || lower.contains('chem')) {
      return subjectChemistry;
    }
    return subjectOther;
  }

  String subjectShortLabel(String? subjectIdOrName) {
    if (subjectIdOrName == null) return 'Other';
    final lower = subjectIdOrName.toLowerCase();
    if (lower == 'al-2028-subject-0' || lower.contains('pure')) {
      return 'Pure Maths';
    }
    if (lower == 'al-2028-subject-1' || lower.contains('applied')) {
      return 'Applied Maths';
    }
    if (lower == 'al-2028-subject-2' || lower.contains('phys')) {
      return 'Physics';
    }
    if (lower == 'al-2028-subject-3' || lower.contains('chem')) {
      return 'Chemistry';
    }
    if (lower == 'al-2028-temp-ai-olympiad' || lower.contains('olympiad')) {
      return 'AI Olympiad';
    }
    return subjectIdOrName;
  }

  @override
  TrululuColors copyWith({
    Color? surface,
    Color? onSurface,
    Color? surfaceContainerLow,
    Color? surfaceContainer,
    Color? surfaceContainerHigh,
    Color? onSurfaceVariant,
    Color? primary,
    Color? onPrimary,
    Color? primaryContainer,
    Color? onPrimaryContainer,
    Color? outline,
    Color? outlineVariant,
    Color? plannerPaper,
    Color? plannerLavender,
    Color? plannerNote,
    Color? gridLine,
    Color? shadowColor,
    Color? subjectMaths,
    Color? subjectPhysics,
    Color? subjectChemistry,
    Color? subjectOther,
    Color? highlighter,
    Color? success,
    Color? onSuccess,
    Color? warning,
    Color? onWarning,
    Color? error,
    Color? onError,
    bool? isDark,
  }) {
    return TrululuColors(
      surface: surface ?? this.surface,
      onSurface: onSurface ?? this.onSurface,
      surfaceContainerLow: surfaceContainerLow ?? this.surfaceContainerLow,
      surfaceContainer: surfaceContainer ?? this.surfaceContainer,
      surfaceContainerHigh: surfaceContainerHigh ?? this.surfaceContainerHigh,
      onSurfaceVariant: onSurfaceVariant ?? this.onSurfaceVariant,
      primary: primary ?? this.primary,
      onPrimary: onPrimary ?? this.onPrimary,
      primaryContainer: primaryContainer ?? this.primaryContainer,
      onPrimaryContainer: onPrimaryContainer ?? this.onPrimaryContainer,
      outline: outline ?? this.outline,
      outlineVariant: outlineVariant ?? this.outlineVariant,
      plannerPaper: plannerPaper ?? this.plannerPaper,
      plannerLavender: plannerLavender ?? this.plannerLavender,
      plannerNote: plannerNote ?? this.plannerNote,
      gridLine: gridLine ?? this.gridLine,
      shadowColor: shadowColor ?? this.shadowColor,
      subjectMaths: subjectMaths ?? this.subjectMaths,
      subjectPhysics: subjectPhysics ?? this.subjectPhysics,
      subjectChemistry: subjectChemistry ?? this.subjectChemistry,
      subjectOther: subjectOther ?? this.subjectOther,
      highlighter: highlighter ?? this.highlighter,
      success: success ?? this.success,
      onSuccess: onSuccess ?? this.onSuccess,
      warning: warning ?? this.warning,
      onWarning: onWarning ?? this.onWarning,
      error: error ?? this.error,
      onError: onError ?? this.onError,
      isDark: isDark ?? this.isDark,
    );
  }

  @override
  TrululuColors lerp(covariant ThemeExtension<TrululuColors>? other, double t) {
    if (other is! TrululuColors) return this;
    return TrululuColors(
      surface: Color.lerp(surface, other.surface, t)!,
      onSurface: Color.lerp(onSurface, other.onSurface, t)!,
      surfaceContainerLow: Color.lerp(surfaceContainerLow, other.surfaceContainerLow, t)!,
      surfaceContainer: Color.lerp(surfaceContainer, other.surfaceContainer, t)!,
      surfaceContainerHigh: Color.lerp(surfaceContainerHigh, other.surfaceContainerHigh, t)!,
      onSurfaceVariant: Color.lerp(onSurfaceVariant, other.onSurfaceVariant, t)!,
      primary: Color.lerp(primary, other.primary, t)!,
      onPrimary: Color.lerp(onPrimary, other.onPrimary, t)!,
      primaryContainer: Color.lerp(primaryContainer, other.primaryContainer, t)!,
      onPrimaryContainer: Color.lerp(onPrimaryContainer, other.onPrimaryContainer, t)!,
      outline: Color.lerp(outline, other.outline, t)!,
      outlineVariant: Color.lerp(outlineVariant, other.outlineVariant, t)!,
      plannerPaper: Color.lerp(plannerPaper, other.plannerPaper, t)!,
      plannerLavender: Color.lerp(plannerLavender, other.plannerLavender, t)!,
      plannerNote: Color.lerp(plannerNote, other.plannerNote, t)!,
      gridLine: Color.lerp(gridLine, other.gridLine, t)!,
      shadowColor: Color.lerp(shadowColor, other.shadowColor, t)!,
      subjectMaths: Color.lerp(subjectMaths, other.subjectMaths, t)!,
      subjectPhysics: Color.lerp(subjectPhysics, other.subjectPhysics, t)!,
      subjectChemistry: Color.lerp(subjectChemistry, other.subjectChemistry, t)!,
      subjectOther: Color.lerp(subjectOther, other.subjectOther, t)!,
      highlighter: Color.lerp(highlighter, other.highlighter, t)!,
      success: Color.lerp(success, other.success, t)!,
      onSuccess: Color.lerp(onSuccess, other.onSuccess, t)!,
      warning: Color.lerp(warning, other.warning, t)!,
      onWarning: Color.lerp(onWarning, other.onWarning, t)!,
      error: Color.lerp(error, other.error, t)!,
      onError: Color.lerp(onError, other.onError, t)!,
      isDark: t < 0.5 ? isDark : other.isDark,
    );
  }
}

extension TrululuThemeContext on BuildContext {
  TrululuColors get trululu =>
      Theme.of(this).extension<TrululuColors>() ?? TrululuColors.light;
}

class TrululuTypography {
  static TextStyle display(BuildContext context, {double size = 28, Color? color}) {
    final c = context.trululu;
    return GoogleFonts.lora(
      fontSize: size,
      height: size >= 32 ? 42 / 36 : 34 / 28,
      letterSpacing: size * -0.035,
      fontWeight: FontWeight.w600,
      fontStyle: FontStyle.italic,
      color: color ?? c.onSurface,
    );
  }

  static TextStyle headlineLg(BuildContext context, {Color? color}) {
    final c = context.trululu;
    return GoogleFonts.dmSans(
      fontSize: 24,
      height: 30 / 24,
      letterSpacing: -0.6,
      fontWeight: FontWeight.w600,
      color: color ?? c.onSurface,
    );
  }

  static TextStyle headlineMd(BuildContext context, {Color? color}) {
    final c = context.trululu;
    return GoogleFonts.dmSans(
      fontSize: 18,
      height: 24 / 18,
      letterSpacing: -0.27,
      fontWeight: FontWeight.w600,
      color: color ?? c.onSurface,
    );
  }

  static TextStyle titleMd(BuildContext context, {Color? color}) {
    final c = context.trululu;
    return GoogleFonts.dmSans(
      fontSize: 15,
      height: 21 / 15,
      fontWeight: FontWeight.w600,
      color: color ?? c.onSurface,
    );
  }

  static TextStyle bodyMd(BuildContext context, {Color? color, TextDecoration? decoration}) {
    final c = context.trululu;
    return GoogleFonts.dmSans(
      fontSize: 14,
      height: 21 / 14,
      fontWeight: FontWeight.w400,
      color: color ?? c.onSurface,
      decoration: decoration,
    );
  }

  static TextStyle labelLg(BuildContext context, {Color? color}) {
    final c = context.trululu;
    return GoogleFonts.dmSans(
      fontSize: 14,
      height: 18 / 14,
      letterSpacing: 0.14,
      fontWeight: FontWeight.w500,
      color: color ?? c.onSurface,
    );
  }

  static TextStyle labelSm(BuildContext context, {Color? color}) {
    final c = context.trululu;
    return GoogleFonts.dmSans(
      fontSize: 12,
      height: 16 / 12,
      letterSpacing: 0.24,
      fontWeight: FontWeight.w500,
      color: color ?? c.onSurfaceVariant,
    );
  }

  static TextStyle monoLg(BuildContext context, {double size = 24, Color? color}) {
    final c = context.trululu;
    return GoogleFonts.ibmPlexMono(
      fontSize: size,
      height: size >= 32 ? 42 / 36 : 30 / 24,
      letterSpacing: size >= 32 ? -0.8 : -0.48,
      fontWeight: FontWeight.w500,
      color: color ?? c.onSurface,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
  }

  static TextStyle monoSm(BuildContext context, {Color? color}) {
    final c = context.trululu;
    return GoogleFonts.ibmPlexMono(
      fontSize: 12,
      height: 16 / 12,
      fontWeight: FontWeight.w500,
      color: color ?? c.onSurfaceVariant,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
  }
}

class TrululuSpacing {
  static const double xs = 4;
  static const double sm = 8;
  static const double md = 12;
  static const double lg = 16;
  static const double xl = 24;
  static const double section = 24;
  static const double pageMargin = 16;

  static const double radiusSm = 8;
  static const double radiusMd = 12;
  static const double radiusLg = 16;
  static const double radiusXl = 20;
}

ThemeData buildTrululuTheme(TrululuColors c) {
  final baseScheme = c.isDark ? const ColorScheme.dark() : const ColorScheme.light();
  final textTheme = GoogleFonts.dmSansTextTheme(
    c.isDark ? ThemeData.dark().textTheme : ThemeData.light().textTheme,
  ).apply(bodyColor: c.onSurface, displayColor: c.onSurface);

  return ThemeData(
    useMaterial3: true,
    brightness: c.isDark ? Brightness.dark : Brightness.light,
    scaffoldBackgroundColor: c.surface,
    colorScheme: baseScheme.copyWith(
      primary: c.primary,
      onPrimary: c.onPrimary,
      primaryContainer: c.primaryContainer,
      onPrimaryContainer: c.onPrimaryContainer,
      surface: c.surface,
      onSurface: c.onSurface,
      onSurfaceVariant: c.onSurfaceVariant,
      outline: c.outline,
      outlineVariant: c.outlineVariant,
      error: c.error,
      onError: c.onError,
    ),
    textTheme: textTheme,
    extensions: [c],
    dividerTheme: DividerThemeData(color: c.outlineVariant, thickness: 1, space: 1),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: c.surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(TrululuSpacing.radiusSm),
        borderSide: BorderSide(color: c.outline),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(TrululuSpacing.radiusSm),
        borderSide: BorderSide(color: c.outline),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(TrululuSpacing.radiusSm),
        borderSide: BorderSide(color: c.primary, width: 1.5),
      ),
    ),
    checkboxTheme: CheckboxThemeData(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(4)),
      side: BorderSide(color: c.outline, width: 1.5),
      fillColor: WidgetStateProperty.resolveWith((states) {
        if (states.contains(WidgetState.selected)) return c.primary;
        return Colors.transparent;
      }),
      checkColor: WidgetStatePropertyAll(c.onPrimary),
    ),
  );
}
