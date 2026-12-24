import 'dart:async';
import 'dart:ui';

import 'package:material_ui/material_ui.dart';

import '../data/class_notification_service.dart';
import '../data/workspace_controller.dart';
import '../theme/trululu_theme.dart';
import 'class_checkin_sheet.dart';
import 'focus_timer_screen.dart';
import 'notebook_screen.dart';
import 'planner_screen.dart';
import 'studies_screen.dart';
import 'today_screen.dart';

/// Root authenticated shell using the clean 5-tab bottom navigation bar
/// (`Today`, `Studies`, `Focus`, `Planner`, `Notebook`) adopted from the
/// Trululu v2/v3 redesign — eliminates floating-pill collisions with Studies'
/// docked bulk action bar while surfacing a live indicator dot when a timer runs.
class AppShell extends StatefulWidget {
  const AppShell({super.key});

  @override
  State<AppShell> createState() => AppShellState();

  static AppShellState? maybeOf(BuildContext context) =>
      context.findAncestorStateOfType<AppShellState>();
}

class AppShellState extends State<AppShell> {
  int _tabIndex = 0;
  StreamSubscription<ClassCheckInPayload>? _notifSub;

  @override
  void initState() {
    super.initState();
    _notifSub = ClassNotificationService.instance.onCheckInTap.listen((payload) {
      if (!mounted) return;
      showClassCheckInSheet(context, payload: payload);
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final pending = ClassNotificationService.instance.pendingLaunchPayload;
      if (pending != null && mounted) {
        ClassNotificationService.instance.pendingLaunchPayload = null;
        showClassCheckInSheet(context, payload: pending);
      }
    });
  }

  @override
  void dispose() {
    _notifSub?.cancel();
    super.dispose();
  }

  void selectTab(int index) {
    if (_tabIndex == index) return;
    setState(() => _tabIndex = index);
  }

  void openFocus({
    String? subjectId,
    String? topicId,
    String? topicTitle,
    String? taskId,
    String purpose = 'Practicing',
  }) {
    final ctrl = WorkspaceScope.of(context);
    if (topicId != null || taskId != null) {
      ctrl.startFocus(
        subjectId: subjectId ?? 'al-2028-subject-2',
        topicId: topicId,
        topicTitle: topicTitle,
        taskId: taskId,
        purpose: purpose,
      );
    }
    Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (_) => const FocusTimerScreen()),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final ctrl = WorkspaceScope.of(context);
    final timer = ctrl.activeTimer;
    final isRunning = timer?.isRunning == true;
    final hasTimer = timer != null;

    const pages = [
      TodayScreen(),
      StudiesScreen(),
      PlannerScreen(),
      NotebookScreen(),
    ];

    return Scaffold(
      extendBody: true,
      body: IndexedStack(index: _tabIndex, children: pages),
      bottomNavigationBar: ClipRect(
        child: BackdropFilter(
          filter: ImageFilter.blur(sigmaX: 12, sigmaY: 12),
          child: Container(
            decoration: BoxDecoration(
              color: c.surfaceContainer.withValues(alpha: 0.94),
              border: Border(top: BorderSide(color: c.outline)),
            ),
            child: SafeArea(
              top: false,
              child: SizedBox(
                height: 62,
                child: Row(
                  children: [
                    _NavTab(
                      icon: Icons.home_outlined,
                      selectedIcon: Icons.home_rounded,
                      label: 'Today',
                      selected: _tabIndex == 0,
                      onTap: () => selectTab(0),
                    ),
                    _NavTab(
                      icon: Icons.menu_book_outlined,
                      selectedIcon: Icons.menu_book_rounded,
                      label: 'Studies',
                      selected: _tabIndex == 1,
                      onTap: () => selectTab(1),
                    ),
                    _NavTab(
                      icon: Icons.timer_outlined,
                      selectedIcon: Icons.timer_rounded,
                      label: hasTimer ? (isRunning ? 'Running' : 'Paused') : 'Focus',
                      selected: false,
                      dotColor: hasTimer
                          ? (isRunning ? c.success : c.warning)
                          : null,
                      onTap: () => openFocus(),
                    ),
                    _NavTab(
                      icon: Icons.calendar_today_outlined,
                      selectedIcon: Icons.calendar_today_rounded,
                      label: 'Planner',
                      selected: _tabIndex == 2,
                      onTap: () => selectTab(2),
                    ),
                    _NavTab(
                      icon: Icons.bar_chart_outlined,
                      selectedIcon: Icons.bar_chart_rounded,
                      label: 'Notebook',
                      selected: _tabIndex == 3,
                      onTap: () => selectTab(3),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _NavTab extends StatelessWidget {
  const _NavTab({
    required this.icon,
    required this.selectedIcon,
    required this.label,
    required this.selected,
    required this.onTap,
    this.dotColor,
  });

  final IconData icon;
  final IconData selectedIcon;
  final String label;
  final bool selected;
  final VoidCallback onTap;
  final Color? dotColor;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final color = selected ? c.primary : (dotColor ?? c.onSurfaceVariant);
    return Expanded(
      child: InkWell(
        onTap: onTap,
        child: Container(
          margin: const EdgeInsets.symmetric(horizontal: 4, vertical: 6),
          decoration: BoxDecoration(
            color: selected ? c.plannerLavender : Colors.transparent,
            borderRadius: BorderRadius.circular(14),
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Stack(
                clipBehavior: Clip.none,
                children: [
                  Icon(selected ? selectedIcon : icon, size: 22, color: color),
                  if (dotColor != null)
                    Positioned(
                      right: -4,
                      top: -2,
                      child: Container(
                        width: 8,
                        height: 8,
                        decoration: BoxDecoration(
                          color: dotColor,
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: c.surfaceContainer,
                            width: 1.5,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 2),
              Text(
                label,
                overflow: TextOverflow.ellipsis,
                style: TrululuTypography.labelSm(context, color: color),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
