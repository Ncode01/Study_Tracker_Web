import 'dart:ui';

import 'package:material_ui/material_ui.dart';

import '../data/workspace_controller.dart';
import '../models/al_logic.dart';
import '../theme/trululu_theme.dart';
import 'focus_timer_screen.dart';
import 'notebook_screen.dart';
import 'planner_screen.dart';
import 'studies_screen.dart';
import 'today_screen.dart';

/// Root authenticated shell matching the shared 4-tab bottom nav + floating
/// persistent mini Focus pill across Today, Studies, Planner, and Notebook.
class AppShell extends StatefulWidget {
  const AppShell({super.key});

  @override
  State<AppShell> createState() => AppShellState();

  static AppShellState? maybeOf(BuildContext context) =>
      context.findAncestorStateOfType<AppShellState>();
}

class AppShellState extends State<AppShell> {
  int _tabIndex = 0;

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
    if (ctrl.activeTimer == null || topicId != null || taskId != null) {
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

    final pages = const [
      TodayScreen(),
      StudiesScreen(),
      PlannerScreen(),
      NotebookScreen(),
    ];

    return Scaffold(
      extendBody: true,
      body: IndexedStack(index: _tabIndex, children: pages),
      bottomNavigationBar: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          // Persistent Mini Focus Pill
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Material(
              color: isRunning ? c.success : c.primary,
              elevation: 4,
              shadowColor: c.shadowColor,
              shape: StadiumBorder(
                side: BorderSide(color: isRunning ? c.success : c.primary),
              ),
              child: InkWell(
                customBorder: const StadiumBorder(),
                onTap: () => openFocus(),
                child: Padding(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 18, vertical: 11),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        timer == null
                            ? Icons.timer_outlined
                            : isRunning
                                ? Icons.pause
                                : Icons.play_arrow,
                        size: 18,
                        color: isRunning ? c.onSuccess : c.onPrimary,
                      ),
                      const SizedBox(width: 8),
                      Text(
                        timer == null
                            ? 'Start studying'
                            : '${isRunning ? 'Studying' : 'Paused'} · ${ColomboTime.formatMS(timer.elapsedMs() ~/ 1000)}',
                        style: TrululuTypography.labelLg(
                          context,
                          color: isRunning ? c.onSuccess : c.onPrimary,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),

          // Frosted-glass 4-tab navigation bar
          ClipRect(
            child: BackdropFilter(
              filter: ImageFilter.blur(sigmaX: 12, sigmaY: 12),
              child: Container(
                decoration: BoxDecoration(
                  color: c.surfaceContainer.withValues(alpha: 0.92),
                  border: Border(top: BorderSide(color: c.outline)),
                ),
                child: SafeArea(
                  top: false,
                  child: SizedBox(
                    height: 60,
                    child: Row(
                      children: [
                        _NavTab(
                          icon: Icons.wb_sunny_outlined,
                          selectedIcon: Icons.wb_sunny,
                          label: 'Today',
                          selected: _tabIndex == 0,
                          onTap: () => selectTab(0),
                        ),
                        _NavTab(
                          icon: Icons.menu_book_outlined,
                          selectedIcon: Icons.menu_book,
                          label: 'Studies',
                          selected: _tabIndex == 1,
                          onTap: () => selectTab(1),
                        ),
                        _NavTab(
                          icon: Icons.calendar_today_outlined,
                          selectedIcon: Icons.calendar_today,
                          label: 'Planner',
                          selected: _tabIndex == 2,
                          onTap: () => selectTab(2),
                        ),
                        _NavTab(
                          icon: Icons.edit_note_outlined,
                          selectedIcon: Icons.edit_note,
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
        ],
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
  });

  final IconData icon;
  final IconData selectedIcon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final color = selected ? c.primary : c.onSurfaceVariant;
    return Expanded(
      child: InkWell(
        onTap: onTap,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(selected ? selectedIcon : icon, size: 22, color: color),
            const SizedBox(height: 2),
            Text(
              label,
              style: TrululuTypography.labelSm(context, color: color),
            ),
          ],
        ),
      ),
    );
  }
}
