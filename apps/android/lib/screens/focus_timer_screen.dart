import 'dart:async';
import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../data/workspace_controller.dart';
import '../models/al_logic.dart';
import '../models/record_models.dart';
import '../models/timer_models.dart';
import '../theme/paper_widgets.dart';
import '../theme/trululu_theme.dart';
import 'app_shell.dart';

/// Unified 3D Focus Timer tab matching the Trululu paper-and-ink design.
///
/// - **One screen** for Ready-to-Start, Running, Paused, Overtime, and Finish Draft.
/// - Compact context pills (`Subject ▾`, `Unit/Lesson ▾`, `Purpose ▾`) + tappable
///   serif topic headline directly on the timer canvas.
/// - 3D extruded dashed dial ring with gentle perspective breathing & orbiting bead.
/// - **Overflow / Overtime appreciation animation**: passing the planned goal
///   blooms a shimmering gold-emerald bonus ring with gently rising sparkles and
///   a warm bonus badge while recording every real extra second.
class FocusTimerScreen extends StatefulWidget {
  const FocusTimerScreen({super.key, this.embedded = false});

  final bool embedded;

  @override
  State<FocusTimerScreen> createState() => _FocusTimerScreenState();
}

class _FocusTimerScreenState extends State<FocusTimerScreen>
    with SingleTickerProviderStateMixin {
  // Pre-start local selection state (mirrors active timer when running)
  String _selectedSubject = 'al-2028-subject-2';
  String? _selectedTopicId;
  String _selectedPurpose = 'Revising';
  FocusMode _selectedMode = FocusMode.stopwatch;
  int _selectedFocusMins = 60;
  bool _seededInitialTopic = false;

  // Finish draft state
  final _notesCtrl = TextEditingController();
  bool _markCaughtUp = false;
  bool _completePlan = true;
  bool _markLearned = false;
  String? _reviewOutcome;
  String? _learningUpdate;
  int? _rating;
  bool _saving = false;

  // Continuous ambient animation for 3D breathing & overflow sparkle particles
  late final AnimationController _ambientCtrl;

  @override
  void initState() {
    super.initState();
    _ambientCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 4200),
    );
  }

  void _syncAmbientAnimation(bool shouldRun) {
    if (shouldRun && !_ambientCtrl.isAnimating) {
      _ambientCtrl.repeat();
    } else if (!shouldRun && _ambientCtrl.isAnimating) {
      _ambientCtrl.stop();
    }
  }

  @override
  void dispose() {
    _ambientCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  void _ensureSeededTopic(WorkspaceController ctrl) {
    if (_seededInitialTopic || ctrl.activeTimer != null) return;
    _seededInitialTopic = true;
    final first = ctrl.topicIndex.leaves
        .where((t) => t.subject == _selectedSubject && !t.archived)
        .firstOrNull;
    if (first != null) _selectedTopicId = first.id;
  }

  void _closeOrReset() {
    setState(() {
      _saving = false;
      _notesCtrl.clear();
      _reviewOutcome = null;
      _learningUpdate = null;
      _rating = null;
      _markCaughtUp = false;
      _markLearned = false;
      _completePlan = true;
    });
    if (!widget.embedded && Navigator.of(context).canPop()) {
      Navigator.of(context).pop();
    }
  }

  String _unitShortLabel(WorkspaceController ctrl, StudyRecord? topic) {
    if (topic == null) return 'General';
    final parentId = topic.parent;
    if (parentId == null) return 'Topic';
    final parent = ctrl.topicIndex.byId[parentId];
    final raw = (parent?.title ?? '').trim();
    if (raw.isEmpty) return 'Lesson';
    final match = RegExp(r'(Unit|Lesson)\s*\d+', caseSensitive: false)
        .firstMatch(raw);
    if (match != null) return match.group(0)!;
    final words = raw.split(RegExp(r'\s+'));
    return words.take(2).join(' ');
  }

  Future<void> _pickSubjectSheet(
    BuildContext context,
    WorkspaceController ctrl,
    String currentSubject,
  ) async {
    final c = context.trululu;
    final picked = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      useSafeArea: true,
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Choose subject', style: TrululuTypography.headlineMd(ctx)),
            const SizedBox(height: 12),
            for (final s in ctrl.plannableSubjects(
              ctrl.today,
              includeSubjectId: currentSubject,
            ))
              ListTile(
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12)),
                selected: s.id == currentSubject,
                leading: SubjectDot(color: c.subjectColor(s.id), size: 12),
                title: Text(s.title ?? s.id),
                subtitle: StudySchema.isTemporarySubjectId(s.id)
                    ? Text(
                        'Temporary · until 24 Jan · total time only',
                        style: TrululuTypography.labelSm(ctx),
                      )
                    : null,
                trailing: s.id == currentSubject
                    ? Icon(Icons.check, color: c.primary)
                    : null,
                onTap: () => Navigator.pop(ctx, s.id),
              ),
          ],
        ),
      ),
    );
    if (picked == null || !mounted) return;
    final firstLeaf = ctrl.topicIndex.leaves
        .where((t) => t.subject == picked && !t.archived)
        .firstOrNull;
    if (ctrl.activeTimer != null) {
      await ctrl.updateActiveTimerContext(
        subjectId: picked,
        topicId: firstLeaf?.id,
        topicTitle: firstLeaf?.title,
      );
    } else {
      setState(() {
        _selectedSubject = picked;
        _selectedTopicId = firstLeaf?.id;
      });
    }
  }

  Future<void> _pickTopicSheet(
    BuildContext context,
    WorkspaceController ctrl,
    String subjectId,
    String? currentTopicId,
  ) async {
    final c = context.trululu;
    var query = '';
    final picked = await showModalBottomSheet<({bool clear, StudyRecord? topic})>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      useSafeArea: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) {
          final q = query.trim().toLowerCase();
          final leaves = ctrl.topicIndex.leaves
              .where((t) =>
                  t.subject == subjectId &&
                  !t.archived &&
                  (q.isEmpty || (t.title ?? '').toLowerCase().contains(q)))
              .toList();
          return Padding(
            padding: EdgeInsets.fromLTRB(
              20,
              4,
              20,
              20 + MediaQuery.of(ctx).viewInsets.bottom,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Choose topic', style: TrululuTypography.headlineMd(ctx)),
                const SizedBox(height: 10),
                TextField(
                  autofocus: false,
                  onChanged: (v) => setLocal(() => query = v),
                  decoration: const InputDecoration(
                    hintText: 'Search topics…',
                    prefixIcon: Icon(Icons.search, size: 18),
                  ),
                ),
                const SizedBox(height: 8),
                ListTile(
                  dense: true,
                  leading: Icon(Icons.auto_awesome_outlined, color: c.primary),
                  title: const Text('General study (no topic)'),
                  selected: currentTopicId == null,
                  onTap: () => Navigator.pop(ctx, (clear: true, topic: null)),
                ),
                const Divider(height: 8),
                ConstrainedBox(
                  constraints: const BoxConstraints(maxHeight: 300),
                  child: leaves.isEmpty
                      ? Padding(
                          padding: const EdgeInsets.all(16),
                          child: Text('No matching topics.',
                              style: TrululuTypography.labelSm(ctx)),
                        )
                      : ListView.builder(
                          shrinkWrap: true,
                          itemCount: leaves.length,
                          itemBuilder: (_, i) {
                            final t = leaves[i];
                            final selected = t.id == currentTopicId;
                            return ListTile(
                              dense: true,
                              selected: selected,
                              title: Text(t.title ?? 'Topic',
                                  overflow: TextOverflow.ellipsis),
                              subtitle: Text(
                                _unitShortLabel(ctrl, t),
                                style: TrululuTypography.labelSm(ctx),
                              ),
                              trailing: selected
                                  ? Icon(Icons.check,
                                      size: 18, color: c.primary)
                                  : null,
                              onTap: () => Navigator.pop(
                                ctx,
                                (clear: false, topic: t),
                              ),
                            );
                          },
                        ),
                ),
              ],
            ),
          );
        },
      ),
    );
    if (picked == null || !mounted) return;
    if (ctrl.activeTimer != null) {
      await ctrl.updateActiveTimerContext(
        topicId: picked.clear ? null : picked.topic?.id,
        topicTitle: picked.clear ? null : picked.topic?.title,
      );
    } else {
      setState(() {
        _selectedTopicId = picked.clear ? null : picked.topic?.id;
      });
    }
  }

  Future<void> _pickUnitSheet(
    BuildContext context,
    WorkspaceController ctrl,
    String subjectId,
    String? currentParentId,
  ) async {
    final c = context.trululu;
    final units = ctrl.topics
        .where((t) =>
            t.subject == subjectId &&
            !t.archived &&
            (ctrl.topicIndex.children[t.id]?.isNotEmpty ?? false))
        .toList();
    if (units.isEmpty) {
      await _pickTopicSheet(context, ctrl, subjectId, _selectedTopicId);
      return;
    }
    final pickedUnit = await showModalBottomSheet<StudyRecord>(
      context: context,
      showDragHandle: true,
      useSafeArea: true,
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxHeight: 380),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Choose lesson / unit',
                  style: TrululuTypography.headlineMd(ctx)),
              const SizedBox(height: 10),
              Flexible(
                child: ListView.builder(
                  shrinkWrap: true,
                  itemCount: units.length,
                  itemBuilder: (_, i) {
                    final u = units[i];
                    final selected = u.id == currentParentId;
                    return ListTile(
                      dense: true,
                      selected: selected,
                      leading: Icon(Icons.menu_book_outlined,
                          size: 18,
                          color: selected ? c.primary : c.onSurfaceVariant),
                      title: Text(u.title ?? 'Unit',
                          overflow: TextOverflow.ellipsis),
                      trailing: selected
                          ? Icon(Icons.check, size: 18, color: c.primary)
                          : null,
                      onTap: () => Navigator.pop(ctx, u),
                    );
                  },
                ),
              ),
            ],
          ),
        ),
      ),
    );
    if (pickedUnit == null || !mounted) return;
    final firstLeaf = ctrl.topicIndex.under(pickedUnit.id).firstOrNull;
    if (firstLeaf == null) return;
    if (ctrl.activeTimer != null) {
      await ctrl.updateActiveTimerContext(
        topicId: firstLeaf.id,
        topicTitle: firstLeaf.title,
      );
    } else {
      setState(() => _selectedTopicId = firstLeaf.id);
    }
  }

  Future<void> _pickPurposeSheet(
    BuildContext context,
    WorkspaceController ctrl,
    String currentPurpose,
  ) async {
    final c = context.trululu;
    final picked = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      useSafeArea: true,
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Choose purpose', style: TrululuTypography.headlineMd(ctx)),
            const SizedBox(height: 10),
            for (final p in StudySchema.purposes)
              ListTile(
                dense: true,
                selected: p == currentPurpose,
                leading: Icon(Icons.description_outlined,
                    size: 18,
                    color: p == currentPurpose ? c.primary : c.onSurfaceVariant),
                title: Text(p),
                trailing: p == currentPurpose
                    ? Icon(Icons.check, size: 18, color: c.primary)
                    : null,
                onTap: () => Navigator.pop(ctx, p),
              ),
          ],
        ),
      ),
    );
    if (picked == null || !mounted) return;
    if (ctrl.activeTimer != null) {
      await ctrl.updateActiveTimerContext(purpose: picked);
    } else {
      setState(() => _selectedPurpose = picked);
    }
  }

  Future<void> _confirmDiscard(WorkspaceController ctrl) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Discard timer?'),
        content: Text(ctrl.finishDraft != null
            ? 'This frozen session has not been saved.'
            : 'This active session will not be saved.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Keep going'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Discard'),
          ),
        ],
      ),
    );
    if (ok == true) {
      await ctrl.discardActiveTimer();
      if (mounted) _closeOrReset();
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final ctrl = WorkspaceScope.of(context);
    _ensureSeededTopic(ctrl);

    final timer = ctrl.activeTimer;
    final draft = ctrl.finishDraft;
    final isIdle = timer == null;
    _syncAmbientAnimation(timer?.isRunning == true && draft == null);

    // Resolve unified display state for BOTH idle and running
    final effectiveSubject = timer?.subject ?? _selectedSubject;
    final effectiveTopicId = isIdle ? _selectedTopicId : timer.topic;
    final activeTopic =
        effectiveTopicId != null ? ctrl.topicIndex.byId[effectiveTopicId] : null;
    final effectivePurpose = timer?.purpose ?? _selectedPurpose;
    final effectiveMode = timer?.mode ?? _selectedMode;
    final effectiveFocusMins = timer?.focusMinutes ?? _selectedFocusMins;

    final elapsedSec = draft?.seconds ?? (timer?.elapsedMs() ?? 0) ~/ 1000;
    final pausedSec = draft?.pausedSeconds ?? (timer?.totalPausedMs() ?? 0) ~/ 1000;
    final goalSec = timer?.goalSeconds ??
        ((effectiveMode == FocusMode.pomodoro ? 25 : effectiveFocusMins) * 60);
    final overtimeSec = timer?.overtimeSeconds() ?? 0;
    final isOvertime = draft == null && timer != null && timer.isOvertime();
    final isPomodoroDone = draft == null && timer != null && timer.isComplete();
    final isCountdownLike = effectiveMode != FocusMode.stopwatch;

    final ratio = isIdle
        ? 0.0
        : (goalSec > 0 ? (elapsedSec / goalSec).clamp(0.0, 1.0) : 0.0);
    final overflowRatio = isOvertime
        ? ((overtimeSec % math.max(60, goalSec)) / math.max(60, goalSec))
            .clamp(0.04, 1.0)
        : 0.0;

    final clockText = isIdle
        ? '${effectiveFocusMins.toString().padLeft(2, '0')}:00'
        : (draft == null && isCountdownLike && !isOvertime
            ? ColomboTime.formatHMS(timer.remainingSeconds())
            : ColomboTime.formatHMS(elapsedSec));

    final statusText = isIdle
        ? 'Ready to start · Recorded locally'
        : draft != null
            ? 'Session frozen · Ready to save'
            : isOvertime
                ? 'Overtime · Going above & beyond!'
                : isPomodoroDone
                    ? (timer.phase == 'break'
                        ? 'Break finished!'
                        : 'Round complete!')
                    : timer.phase == 'break'
                        ? 'Break phase · ${timer.restMinutes}m rest'
                        : timer.isRunning
                            ? 'Focus phase · Recorded locally'
                            : 'Paused · Recorded locally';

    final isTempSubject = StudySchema.isTemporarySubjectId(effectiveSubject);
    final subjectColor = c.subjectColor(effectiveSubject);
    final subjectShort = c.subjectShortLabel(effectiveSubject);
    final unitShort = _unitShortLabel(ctrl, activeTopic);
    final headlineTitle = isTempSubject
        ? (timer?.topicTitle ?? 'AI Olympiad session')
        : (activeTopic?.title ??
            timer?.topicTitle ??
            '$subjectShort focus session');

    final isEnrolled = activeTopic?.schedule != null;
    final hasMissedLesson = activeTopic != null &&
        ctrl.lessons.any((l) =>
            l.attendance == 'missed' &&
            l.topicIds.contains(activeTopic.id) &&
            !l.caughtUpTopicIds.contains(activeTopic.id));

    final body = NotebookGridBackground(
      child: SafeArea(
        bottom: !widget.embedded,
        child: Column(
          children: [
            // Top bar: < Today   ● Local timer safe
            Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: TrululuSpacing.pageMargin,
                vertical: 6,
              ),
              child: Row(
                children: [
                  TextButton.icon(
                    style: TextButton.styleFrom(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 4,
                      ),
                    ),
                    onPressed: () {
                      if (widget.embedded) {
                        AppShell.maybeOf(context)?.selectTab(0);
                      } else if (Navigator.of(context).canPop()) {
                        Navigator.of(context).pop();
                      }
                    },
                    icon: Icon(
                      widget.embedded
                          ? Icons.home_outlined
                          : Icons.keyboard_arrow_down,
                      size: 18,
                      color: c.onSurfaceVariant,
                    ),
                    label: Text(
                      widget.embedded ? 'Today' : 'Keep in background',
                      style: TrululuTypography.labelSm(context),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Flexible(
                    child: SyncBadge(
                      label: ctrl.liveTimerBadgeLabel,
                      dotColor: (ctrl.liveTimerSyncState == 'offline' ||
                              ctrl.liveTimerSyncState == 'error')
                          ? c.warning
                          : c.success,
                    ),
                  ),
                ],
              ),
            ),

            Expanded(
              child: SingleChildScrollView(
                padding: EdgeInsets.fromLTRB(
                  TrululuSpacing.pageMargin,
                  4,
                  TrululuSpacing.pageMargin,
                  widget.embedded ? 96 : TrululuSpacing.xl,
                ),
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 420),
                    child: Column(
                      children: [
                        if (ctrl.isRemoteFinishedByOther) ...[
                          Container(
                            width: double.infinity,
                            margin: const EdgeInsets.only(bottom: 12),
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: c.surfaceContainerHigh,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(
                                color: c.primary.withValues(alpha: 0.45),
                              ),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Finished on ${ctrl.remoteTimerUpdatedByLabel ?? "another device"} '
                                  '(${ColomboTime.formatHMS(ctrl.remoteFinishMeta!.seconds)})',
                                  style: TrululuTypography.titleMd(context),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  'Save it there, or take over to save right here.',
                                  style: TrululuTypography.bodyMd(context),
                                ),
                                const SizedBox(height: 10),
                                Wrap(
                                  spacing: 8,
                                  runSpacing: 8,
                                  children: [
                                    FilledButton(
                                      onPressed: () =>
                                          unawaited(ctrl.takeOverRemoteFinish()),
                                      child: const Text('Take over & save'),
                                    ),
                                    OutlinedButton(
                                      onPressed: () => unawaited(
                                          ctrl.resumeFromFinishDraft()),
                                      child: const Text('Resume studying'),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ],
                        // 1. Segmented mode pill (Stopwatch | Countdown | Pomodoro)
                        if (draft == null)
                          FittedBox(
                            fit: BoxFit.scaleDown,
                            child: Container(
                              padding: const EdgeInsets.all(4),
                              decoration: BoxDecoration(
                                color: c.surfaceContainerHigh,
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(
                                  color: c.outline.withValues(alpha: 0.7),
                                ),
                                boxShadow: [
                                  BoxShadow(
                                    color: c.shadowColor.withValues(alpha: 0.08),
                                    blurRadius: 6,
                                    offset: const Offset(0, 2),
                                  ),
                                ],
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: FocusMode.values.map((m) {
                                  final selected = effectiveMode == m;
                                  return InkWell(
                                    borderRadius: BorderRadius.circular(999),
                                    onTap: () {
                                      if (isIdle) {
                                        setState(() {
                                          _selectedMode = m;
                                          if (m == FocusMode.pomodoro) {
                                            _selectedFocusMins = 25;
                                          } else if (_selectedFocusMins == 25) {
                                            _selectedFocusMins = 60;
                                          }
                                        });
                                      } else {
                                        ctrl.switchTimerMode(m);
                                      }
                                    },
                                    child: AnimatedContainer(
                                      duration: const Duration(milliseconds: 220),
                                      curve: Curves.easeOutCubic,
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 14,
                                        vertical: 8,
                                      ),
                                      decoration: BoxDecoration(
                                        color: selected
                                            ? c.surfaceContainerLow
                                            : Colors.transparent,
                                        borderRadius: BorderRadius.circular(999),
                                        border: selected
                                            ? Border.all(color: c.outline)
                                            : null,
                                        boxShadow: selected
                                            ? [
                                                BoxShadow(
                                                  color: c.shadowColor
                                                      .withValues(alpha: 0.14),
                                                  blurRadius: 6,
                                                  offset: const Offset(0, 2),
                                                ),
                                              ]
                                            : null,
                                      ),
                                      child: Text(
                                        focusModeLabel(m),
                                        style: TrululuTypography.labelSm(
                                          context,
                                          color: selected
                                              ? c.primary
                                              : c.onSurfaceVariant,
                                        ),
                                      ),
                                    ),
                                  );
                                }).toList(),
                              ),
                            ),
                          ),

                        const SizedBox(height: 14),

                        // 2. Compact 3-pill context row: Subject | Lesson | Purpose
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          alignment: WrapAlignment.center,
                          children: [
                            _ContextPill(
                              leading:
                                  SubjectDot(color: subjectColor, size: 9),
                              label: subjectShort,
                              onTap: () => _pickSubjectSheet(
                                context,
                                ctrl,
                                effectiveSubject,
                              ),
                            ),
                            if (isTempSubject)
                              _ContextPill(
                                leading: Icon(Icons.timelapse_outlined,
                                    size: 13, color: c.onSurfaceVariant),
                                label: 'Until 24 Jan · Total time only',
                                onTap: () => _pickSubjectSheet(
                                  context,
                                  ctrl,
                                  effectiveSubject,
                                ),
                              )
                            else ...[
                              _ContextPill(
                                leading: Icon(Icons.menu_book_rounded,
                                    size: 13, color: c.primary),
                                label: unitShort,
                                onTap: () => _pickUnitSheet(
                                  context,
                                  ctrl,
                                  effectiveSubject,
                                  activeTopic?.parent,
                                ),
                              ),
                              _ContextPill(
                                leading: Icon(Icons.description_outlined,
                                    size: 13, color: c.onSurfaceVariant),
                                label: effectivePurpose == 'Revising'
                                    ? 'Revision'
                                    : effectivePurpose,
                                onTap: () => _pickPurposeSheet(
                                  context,
                                  ctrl,
                                  effectivePurpose,
                                ),
                              ),
                            ],
                          ],
                        ),

                        const SizedBox(height: 12),

                        // 3. Tappable serif topic title with caret
                        InkWell(
                          borderRadius: BorderRadius.circular(12),
                          onTap: isTempSubject
                              ? null
                              : () => _pickTopicSheet(
                                    context,
                                    ctrl,
                                    effectiveSubject,
                                    effectiveTopicId,
                                  ),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 4,
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              mainAxisAlignment: MainAxisAlignment.center,
                              crossAxisAlignment: CrossAxisAlignment.end,
                              children: [
                                Flexible(
                                  child: Text(
                                    headlineTitle,
                                    textAlign: TextAlign.center,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: TrululuTypography.display(
                                      context,
                                      size: 24,
                                    ).copyWith(fontStyle: FontStyle.italic),
                                  ),
                                ),
                                if (!isTempSubject) ...[
                                  const SizedBox(width: 4),
                                  Icon(Icons.keyboard_arrow_down,
                                      size: 20, color: c.onSurfaceVariant),
                                ],
                              ],
                            ),
                          ),
                        ),

                        const SizedBox(height: 2),
                        Text(
                          statusText,
                          style: TrululuTypography.labelSm(
                            context,
                            color: isOvertime
                                ? const Color(0xFFB45309)
                                : c.onSurfaceVariant,
                          ),
                        ),

                        const SizedBox(height: 18),

                        // 4. 3D Extruded Dial Ring + Floating Flork Medallion + Overflow Sparkles
                        AnimatedBuilder(
                          animation: _ambientCtrl,
                          builder: (_, _) {
                            final phase = _ambientCtrl.value;
                            final isRunning = timer?.isRunning == true;
                            final tiltX = isRunning
                                ? math.sin(phase * 2 * math.pi) * 0.045
                                : 0.0;
                            final tiltY = isRunning
                                ? math.cos(phase * 2 * math.pi) * 0.045
                                : 0.0;
                            final floatY = isRunning
                                ? math.sin(phase * 2 * math.pi) * 3.0
                                : 0.0;
                            final auraScale = isOvertime
                                ? 1.0 + math.sin(phase * 4 * math.pi) * 0.035
                                : 1.0;

                            return Transform(
                              alignment: Alignment.center,
                              transform: Matrix4.identity()
                                ..setEntry(3, 2, 0.0014)
                                ..rotateX(tiltX)
                                ..rotateY(tiltY),
                              child: SizedBox(
                                width: 224,
                                height: 224,
                                child: Stack(
                                  alignment: Alignment.center,
                                  children: [
                                    // Shimmering overflow halo behind dial when overtime!
                                    if (isOvertime)
                                      Transform.scale(
                                        scale: auraScale,
                                        child: Container(
                                          width: 218,
                                          height: 218,
                                          decoration: BoxDecoration(
                                            shape: BoxShape.circle,
                                            gradient: RadialGradient(
                                              colors: [
                                                const Color(0xFFF59E0B)
                                                    .withValues(alpha: 0.24),
                                                const Color(0xFF10B981)
                                                    .withValues(alpha: 0.14),
                                                Colors.transparent,
                                              ],
                                            ),
                                          ),
                                        ),
                                      ),

                                    // 3D Tick Dial + Overflow Bonus Ring + Sparkles
                                    CustomPaint(
                                      size: const Size(220, 220),
                                      painter: _Dial3DPainter(
                                        ratio: ratio,
                                        overflowRatio: overflowRatio,
                                        isIdle: isIdle,
                                        isOvertime: isOvertime,
                                        isBreak: timer?.phase == 'break',
                                        ambientPhase: phase,
                                        trackColor: c.outlineVariant,
                                        progressColor: c.primary,
                                        shadowColor: c.shadowColor,
                                      ),
                                    ),

                                    // Floating 3D raised Flork medallion
                                    Transform.translate(
                                      offset: Offset(0, floatY),
                                      child: Container(
                                        width: 142,
                                        height: 142,
                                        decoration: BoxDecoration(
                                          shape: BoxShape.circle,
                                          color: c.surfaceContainerLow,
                                          border: Border.all(
                                            color: isOvertime
                                                ? const Color(0xFFF59E0B)
                                                    .withValues(alpha: 0.65)
                                                : c.outline
                                                    .withValues(alpha: 0.35),
                                            width: isOvertime ? 2 : 1,
                                          ),
                                          boxShadow: [
                                            BoxShadow(
                                              color: isOvertime
                                                  ? const Color(0xFFF59E0B)
                                                      .withValues(alpha: 0.25)
                                                  : c.shadowColor
                                                      .withValues(alpha: 0.18),
                                              blurRadius: 18,
                                              offset: const Offset(0, 8),
                                            ),
                                            BoxShadow(
                                              color: Colors.white
                                                  .withValues(alpha: 0.7),
                                              blurRadius: 6,
                                              offset: const Offset(0, -3),
                                            ),
                                          ],
                                        ),
                                        child: const Center(
                                          child: FlorkSketch(
                                            assetPath:
                                                'assets/images/sketch_flork_focus.jpg',
                                            size: 112,
                                            circular: true,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            );
                          },
                        ),

                        const SizedBox(height: 12),

                        // 5. Overtime Appreciation Badge!
                        AnimatedSwitcher(
                          duration: const Duration(milliseconds: 280),
                          child: isOvertime
                              ? Container(
                                  key: const ValueKey('overtime-badge'),
                                  margin: const EdgeInsets.only(bottom: 8),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 14,
                                    vertical: 6,
                                  ),
                                  decoration: BoxDecoration(
                                    gradient: const LinearGradient(
                                      colors: [
                                        Color(0xFFFEF3C7),
                                        Color(0xFFD1FAE5),
                                      ],
                                    ),
                                    borderRadius: BorderRadius.circular(999),
                                    border: Border.all(
                                      color: const Color(0xFFF59E0B)
                                          .withValues(alpha: 0.65),
                                    ),
                                    boxShadow: [
                                      BoxShadow(
                                        color: const Color(0xFFF59E0B)
                                            .withValues(alpha: 0.2),
                                        blurRadius: 10,
                                        offset: const Offset(0, 3),
                                      ),
                                    ],
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      const Icon(
                                        Icons.auto_awesome,
                                        size: 15,
                                        color: Color(0xFFD97706),
                                      ),
                                      const SizedBox(width: 6),
                                      Text(
                                        '+${ColomboTime.formatMS(overtimeSec)} bonus · Crushing it!',
                                        style: TrululuTypography.labelSm(
                                          context,
                                          color: const Color(0xFF92400E),
                                        ),
                                      ),
                                    ],
                                  ),
                                )
                              : const SizedBox.shrink(
                                  key: ValueKey('no-overtime'),
                                ),
                        ),

                        // 6. Big tabular monospace clock
                        Text(
                          clockText,
                          style: TrululuTypography.monoLg(
                            context,
                            size: isIdle ? 44 : 42,
                            color: isOvertime
                                ? const Color(0xFF92400E)
                                : c.onSurface,
                          ),
                        ),

                        const SizedBox(height: 8),

                        // 7. Idle: − 60 min + stepper & presets | Running: Paused · Goal
                        if (isIdle) ...[
                          Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              _CircleStepButton(
                                icon: Icons.remove,
                                onTap: () => setState(() {
                                  _selectedFocusMins =
                                      (_selectedFocusMins - 5).clamp(5, 240);
                                }),
                              ),
                              Padding(
                                padding:
                                    const EdgeInsets.symmetric(horizontal: 18),
                                child: Text(
                                  '$_selectedFocusMins min',
                                  style: TrululuTypography.monoSm(
                                    context,
                                    color: c.onSurface,
                                  ),
                                ),
                              ),
                              _CircleStepButton(
                                icon: Icons.add,
                                onTap: () => setState(() {
                                  _selectedFocusMins =
                                      (_selectedFocusMins + 5).clamp(5, 240);
                                }),
                              ),
                            ],
                          ),
                          const SizedBox(height: 14),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            alignment: WrapAlignment.center,
                            children: [25, 45, 60, 90].map((m) {
                              final selected = _selectedFocusMins == m;
                              return InkWell(
                                borderRadius: BorderRadius.circular(999),
                                onTap: () =>
                                    setState(() => _selectedFocusMins = m),
                                child: AnimatedContainer(
                                  duration: const Duration(milliseconds: 180),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 16,
                                    vertical: 8,
                                  ),
                                  decoration: BoxDecoration(
                                    color: selected
                                        ? c.surfaceContainerLow
                                        : c.surfaceContainerHigh
                                            .withValues(alpha: 0.6),
                                    borderRadius: BorderRadius.circular(999),
                                    border: Border.all(
                                      color: selected
                                          ? c.primary
                                          : c.outlineVariant,
                                      width: selected ? 1.5 : 1,
                                    ),
                                  ),
                                  child: Text(
                                    '${m}m',
                                    style: TrululuTypography.labelSm(
                                      context,
                                      color: selected
                                          ? c.primary
                                          : c.onSurfaceVariant,
                                    ),
                                  ),
                                ),
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 22),

                          // Direct 3D Start Focus button!
                          _TactileButton(
                            backgroundColor: c.primary,
                            foregroundColor: c.onPrimary,
                            shadowColor: c.primary.withValues(alpha: 0.45),
                            height: 56,
                            onTap: () => ctrl.startFocus(
                              subjectId: effectiveSubject,
                              topicId: effectiveTopicId,
                              topicTitle: activeTopic?.title,
                              purpose: effectivePurpose,
                              focusMode: effectiveMode,
                              focusMinutes: effectiveFocusMins,
                            ),
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: const [
                                Icon(Icons.play_arrow_rounded, size: 22),
                                SizedBox(width: 6),
                                Text('Start Focus'),
                              ],
                            ),
                          ),
                          const SizedBox(height: 12),
                          Text(
                            'Session will be recorded to your Studies log',
                            style: TrululuTypography.labelSm(
                              context,
                              color: c.onSurfaceVariant,
                            ),
                          ),
                        ] else ...[
                          Text(
                            draft == null && isCountdownLike && !isOvertime
                                ? 'Elapsed ${ColomboTime.formatMS(elapsedSec)} · Paused ${ColomboTime.formatMS(pausedSec)} · Goal ${timer.focusMinutes}m'
                                : 'Paused ${ColomboTime.formatMS(pausedSec)} · Goal ${timer.focusMinutes}m',
                            style: TrululuTypography.monoSm(context),
                          ),

                          if (isPomodoroDone) ...[
                            const SizedBox(height: 16),
                            PaperCard(
                              color: c.plannerNote,
                              borderColor: c.success,
                              child: Column(
                                children: [
                                  Text(
                                    timer.phase == 'break'
                                        ? 'Break finished!'
                                        : 'Pomodoro round done!',
                                    style: TrululuTypography.titleMd(context),
                                  ),
                                  const SizedBox(height: 10),
                                  Wrap(
                                    spacing: 8,
                                    alignment: WrapAlignment.center,
                                    children: [
                                      if (timer.phase == 'focus')
                                        FilledButton.tonal(
                                          onPressed: () =>
                                              ctrl.startTimerPhase('break'),
                                          child: Text(
                                              'Start ${timer.restMinutes}m break'),
                                        )
                                      else
                                        FilledButton.tonal(
                                          onPressed: () =>
                                              ctrl.startTimerPhase('focus'),
                                          child:
                                              const Text('Next focus round'),
                                        ),
                                      OutlinedButton(
                                        onPressed: () => ctrl.extendTimer(5),
                                        child: const Text('+5 min'),
                                      ),
                                      FilledButton(
                                        onPressed: () =>
                                            ctrl.prepareFinishDraft(),
                                        child: const Text('Finish & save'),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          ],

                          if (draft == null) ...[
                            const SizedBox(height: 22),
                            Row(
                              children: [
                                Expanded(
                                  child: _TactileButton(
                                    backgroundColor: c.primaryContainer,
                                    foregroundColor: c.primary,
                                    shadowColor:
                                        c.shadowColor.withValues(alpha: 0.16),
                                    height: 56,
                                    onTap: () => ctrl.toggleTimerRun(),
                                    child: Row(
                                      mainAxisAlignment:
                                          MainAxisAlignment.center,
                                      children: [
                                        Icon(
                                          timer.isRunning
                                              ? Icons.pause_rounded
                                              : Icons.play_arrow_rounded,
                                          size: 21,
                                        ),
                                        const SizedBox(width: 6),
                                        Text(timer.isRunning
                                            ? 'Pause'
                                            : 'Resume'),
                                      ],
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: _TactileButton(
                                    backgroundColor: c.primary,
                                    foregroundColor: c.onPrimary,
                                    shadowColor:
                                        c.primary.withValues(alpha: 0.45),
                                    height: 56,
                                    onTap: () => ctrl.prepareFinishDraft(),
                                    child: Row(
                                      mainAxisAlignment:
                                          MainAxisAlignment.center,
                                      children: const [
                                        Icon(Icons.check_rounded, size: 21),
                                        SizedBox(width: 6),
                                        Text('Finish'),
                                      ],
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 10),
                            TextButton(
                              onPressed: () => _confirmDiscard(ctrl),
                              child: Text(
                                'Discard session',
                                style: TextStyle(color: c.error),
                              ),
                            ),
                          ],
                        ],

                        // 8. Frozen Finish Draft Card
                        if (draft != null) ...[
                          const SizedBox(height: 18),
                          PaperCard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Text('Frozen finish draft',
                                              style: TrululuTypography.titleMd(
                                                  context)),
                                          Text(
                                            '${ColomboTime.formatDuration(draft.seconds)} locked safely on device',
                                            style: TrululuTypography.monoSm(
                                                context),
                                          ),
                                        ],
                                      ),
                                    ),
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 8,
                                        vertical: 4,
                                      ),
                                      decoration: BoxDecoration(
                                        color: c.plannerNote,
                                        borderRadius: BorderRadius.circular(8),
                                      ),
                                      child: Text(
                                        'Ready',
                                        style: TrululuTypography.labelSm(
                                          context,
                                          color: c.onSurface,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 12),
                                TextField(
                                  controller: _notesCtrl,
                                  maxLines: 2,
                                  decoration: const InputDecoration(
                                    hintText: 'Optional session note…',
                                  ),
                                ),
                                if (activeTopic != null && isEnrolled) ...[
                                  const SizedBox(height: 12),
                                  Text(
                                    'Spaced revision outcome (optional)',
                                    style: TrululuTypography.labelSm(context),
                                  ),
                                  const SizedBox(height: 6),
                                  Wrap(
                                    spacing: 6,
                                    children: StudySchema.reviewOutcomes
                                        .map((o) => ChoiceChip(
                                              label: Text(o),
                                              selected: _reviewOutcome == o,
                                              onSelected: (sel) => setState(
                                                  () => _reviewOutcome =
                                                      sel ? o : null),
                                            ))
                                        .toList(),
                                  ),
                                ],
                                if (activeTopic != null && !isEnrolled)
                                  CheckboxListTile(
                                    contentPadding: EdgeInsets.zero,
                                    controlAffinity:
                                        ListTileControlAffinity.leading,
                                    value: _markLearned,
                                    onChanged: (v) => setState(
                                        () => _markLearned = v == true),
                                    title: Text(
                                      'Mark topic as learned (review tomorrow)',
                                      style: TrululuTypography.bodyMd(context),
                                    ),
                                  ),
                                if (activeTopic != null) ...[
                                  const SizedBox(height: 8),
                                  DropdownButtonFormField<String?>(
                                    initialValue: _learningUpdate,
                                    isExpanded: true,
                                    decoration: const InputDecoration(
                                      labelText:
                                          'Update learning state (optional)',
                                    ),
                                    items: [
                                      const DropdownMenuItem(
                                          value: null,
                                          child: Text('Keep current')),
                                      for (final s
                                          in StudySchema.learningStates)
                                        DropdownMenuItem(
                                            value: s, child: Text(s)),
                                    ],
                                    onChanged: (v) =>
                                        setState(() => _learningUpdate = v),
                                  ),
                                ],
                                const SizedBox(height: 10),
                                Text('Focus rating',
                                    style: TrululuTypography.labelSm(context)),
                                const SizedBox(height: 4),
                                Wrap(
                                  spacing: 6,
                                  children: [1, 2, 3, 4, 5]
                                      .map((r) => ChoiceChip(
                                            label: Text('$r'),
                                            selected: _rating == r,
                                            onSelected: (sel) => setState(
                                                () => _rating = sel ? r : null),
                                          ))
                                      .toList(),
                                ),
                                if (hasMissedLesson)
                                  CheckboxListTile(
                                    contentPadding: EdgeInsets.zero,
                                    controlAffinity:
                                        ListTileControlAffinity.leading,
                                    value: _markCaughtUp,
                                    onChanged: (v) => setState(
                                        () => _markCaughtUp = v == true),
                                    title: Text(
                                      'Mark missed class topic caught up',
                                      style: TrululuTypography.bodyMd(context),
                                    ),
                                  ),
                                if (timer?.task != null)
                                  CheckboxListTile(
                                    contentPadding: EdgeInsets.zero,
                                    controlAffinity:
                                        ListTileControlAffinity.leading,
                                    value: _completePlan,
                                    onChanged: (v) => setState(
                                        () => _completePlan = v == true),
                                    title: Text(
                                      'Mark linked plan entry completed',
                                      style: TrululuTypography.bodyMd(context),
                                    ),
                                  ),
                                const SizedBox(height: 12),
                                SizedBox(
                                  height: 48,
                                  child: FilledButton(
                                    onPressed: _saving
                                        ? null
                                        : () async {
                                            setState(() => _saving = true);
                                            try {
                                              await ctrl.saveFinishDraft(
                                                notes: _notesCtrl.text,
                                                markCaughtUp: _markCaughtUp,
                                                completePlan: _completePlan,
                                                reviewOutcome: _markLearned
                                                    ? 'Learned'
                                                    : _reviewOutcome,
                                                learningUpdate: _learningUpdate,
                                                rating: _rating,
                                              );
                                              if (context.mounted) {
                                                _closeOrReset();
                                              }
                                            } catch (e) {
                                              if (context.mounted) {
                                                setState(() => _saving = false);
                                                ScaffoldMessenger.of(context)
                                                    .showSnackBar(
                                                  SnackBar(
                                                    content: Text(
                                                        'Could not save session: $e'),
                                                  ),
                                                );
                                              }
                                            }
                                          },
                                    child: Text(_saving
                                        ? 'Saving…'
                                        : 'Save study session'),
                                  ),
                                ),
                                const SizedBox(height: 6),
                                OutlinedButton.icon(
                                  onPressed: _saving
                                      ? null
                                      : () => ctrl.resumeFromFinishDraft(),
                                  icon: const Icon(Icons.play_arrow, size: 18),
                                  label: const Text('Resume timer'),
                                ),
                                TextButton(
                                  onPressed: () => _confirmDiscard(ctrl),
                                  child: Text('Discard timer',
                                      style: TextStyle(color: c.error)),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );

    return widget.embedded ? body : Scaffold(body: body);
  }
}

class _ContextPill extends StatelessWidget {
  const _ContextPill({
    required this.leading,
    required this.label,
    required this.onTap,
  });

  final Widget leading;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return InkWell(
      borderRadius: BorderRadius.circular(999),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
        decoration: BoxDecoration(
          color: c.surfaceContainerLow,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: c.outline.withValues(alpha: 0.75)),
          boxShadow: [
            BoxShadow(
              color: c.shadowColor.withValues(alpha: 0.08),
              blurRadius: 4,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            leading,
            const SizedBox(width: 5),
            Text(
              label,
              style: TrululuTypography.labelSm(context, color: c.onSurface),
            ),
            const SizedBox(width: 2),
            Icon(Icons.keyboard_arrow_down,
                size: 14, color: c.onSurfaceVariant),
          ],
        ),
      ),
    );
  }
}

class _CircleStepButton extends StatelessWidget {
  const _CircleStepButton({required this.icon, required this.onTap});
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return InkWell(
      customBorder: const CircleBorder(),
      onTap: onTap,
      child: Container(
        width: 36,
        height: 36,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: c.surfaceContainerLow,
          border: Border.all(color: c.outline.withValues(alpha: 0.7)),
          boxShadow: [
            BoxShadow(
              color: c.shadowColor.withValues(alpha: 0.12),
              blurRadius: 4,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Icon(icon, size: 18, color: c.onSurfaceVariant),
      ),
    );
  }
}

class _TactileButton extends StatefulWidget {
  const _TactileButton({
    required this.backgroundColor,
    required this.foregroundColor,
    required this.shadowColor,
    required this.height,
    required this.onTap,
    required this.child,
  });

  final Color backgroundColor;
  final Color foregroundColor;
  final Color shadowColor;
  final double height;
  final VoidCallback onTap;
  final Widget child;

  @override
  State<_TactileButton> createState() => _TactileButtonState();
}

class _TactileButtonState extends State<_TactileButton> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTapDown: (_) => setState(() => _pressed = true),
      onTapUp: (_) {
        setState(() => _pressed = false);
        widget.onTap();
      },
      onTapCancel: () => setState(() => _pressed = false),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 110),
        curve: Curves.easeOut,
        height: widget.height,
        transform: Matrix4.translationValues(0, _pressed ? 3 : 0, 0),
        decoration: BoxDecoration(
          color: widget.backgroundColor,
          borderRadius: BorderRadius.circular(18),
          boxShadow: [
            BoxShadow(
              color: widget.shadowColor,
              blurRadius: _pressed ? 4 : 12,
              offset: Offset(0, _pressed ? 1 : 5),
            ),
          ],
        ),
        child: DefaultTextStyle(
          style: TrululuTypography.labelLg(
            context,
            color: widget.foregroundColor,
          ),
          child: IconTheme(
            data: IconThemeData(color: widget.foregroundColor),
            child: Center(child: widget.child),
          ),
        ),
      ),
    );
  }
}

/// 3D extruded dashed dial ring with:
/// - subtle bevel shadow & highlight per tick
/// - smooth orbiting leading bead dot
/// - **overflow / overtime shimmering gold-emerald outer bonus lap** &
///   floating sparkle particles when running past the planned goal!
class _Dial3DPainter extends CustomPainter {
  const _Dial3DPainter({
    required this.ratio,
    required this.overflowRatio,
    required this.isIdle,
    required this.isOvertime,
    required this.isBreak,
    required this.ambientPhase,
    required this.trackColor,
    required this.progressColor,
    required this.shadowColor,
  });

  final double ratio;
  final double overflowRatio;
  final bool isIdle;
  final bool isOvertime;
  final bool isBreak;
  final double ambientPhase;
  final Color trackColor;
  final Color progressColor;
  final Color shadowColor;

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = size.width / 2 - 22;
    const tickCount = 56;
    const step = (2 * math.pi) / tickCount;
    const gold = Color(0xFFF59E0B);
    const emerald = Color(0xFF10B981);

    final activeColor = isBreak ? emerald : progressColor;
    final filledTicks = isOvertime
        ? tickCount
        : (ratio * tickCount).round().clamp(0, tickCount);

    // 1. Subtle 3D outer rim shadow behind the tick ring
    canvas.drawCircle(
      center + const Offset(0, 3),
      radius,
      Paint()
        ..color = shadowColor.withValues(alpha: 0.08)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 10,
    );

    // 2. Extruded 3D tick blocks
    for (var i = 0; i < tickCount; i++) {
      final angle = -math.pi / 2 + i * step;
      final isFilled = i < filledTicks;
      final isBonusShimmer = isOvertime &&
          ((i / tickCount - ambientPhase) % 1.0).abs() < 0.14;

      final color = isOvertime
          ? Color.lerp(
              gold,
              emerald,
              (math.sin(angle + ambientPhase * 2 * math.pi) + 1) / 2,
            )!
          : (isFilled ? activeColor : trackColor.withValues(alpha: 0.55));

      final tickLength = isBonusShimmer ? 12.5 : (isFilled ? 9.5 : 8.5);
      final tickWidth = isFilled ? 4.4 : 3.8;

      final start = Offset(
        center.dx + (radius - tickLength / 2) * math.cos(angle),
        center.dy + (radius - tickLength / 2) * math.sin(angle),
      );
      final end = Offset(
        center.dx + (radius + tickLength / 2) * math.cos(angle),
        center.dy + (radius + tickLength / 2) * math.sin(angle),
      );

      // Tick drop shadow for crisp 3D elevation
      canvas.drawLine(
        start + const Offset(0, 1.8),
        end + const Offset(0, 1.8),
        Paint()
          ..color = shadowColor.withValues(alpha: isFilled ? 0.2 : 0.08)
          ..strokeWidth = tickWidth
          ..strokeCap = StrokeCap.round,
      );

      // Main tick face
      canvas.drawLine(
        start,
        end,
        Paint()
          ..color = color
          ..strokeWidth = tickWidth
          ..strokeCap = StrokeCap.round,
      );
    }

    // 3. Orbiting leading bead dot when running inside goal
    if (!isIdle && !isOvertime) {
      final beadAngle = -math.pi / 2 + 2 * math.pi * ratio;
      final beadPos = Offset(
        center.dx + radius * math.cos(beadAngle),
        center.dy + radius * math.sin(beadAngle),
      );
      canvas.drawCircle(
        beadPos,
        8,
        Paint()..color = activeColor.withValues(alpha: 0.22),
      );
      canvas.drawCircle(
        beadPos,
        4.6,
        Paint()..color = activeColor,
      );
      canvas.drawCircle(
        beadPos + const Offset(-1.2, -1.2),
        1.5,
        Paint()..color = Colors.white.withValues(alpha: 0.8),
      );
    }

    // 4. Overflow bonus lap arc + rising sparkle particles when in overtime!
    if (isOvertime) {
      final outerRadius = radius + 13;
      final sweep = 2 * math.pi * overflowRatio;
      final bonusPaint = Paint()
        ..shader = SweepGradient(
          startAngle: -math.pi / 2,
          endAngle: 1.5 * math.pi,
          colors: const [gold, emerald, gold],
        ).createShader(Rect.fromCircle(center: center, radius: outerRadius))
        ..style = PaintingStyle.stroke
        ..strokeWidth = 4.2
        ..strokeCap = StrokeCap.round;

      canvas.drawArc(
        Rect.fromCircle(center: center, radius: outerRadius),
        -math.pi / 2,
        sweep,
        false,
        bonusPaint,
      );

      // Floating appreciation sparkle dots orbiting gracefully around the rim
      for (var p = 0; p < 10; p++) {
        final t = (ambientPhase + p / 10) % 1.0;
        final ang = p * (2 * math.pi / 10) + ambientPhase * 1.4;
        final r = outerRadius + 2 + math.sin(t * math.pi) * 10;
        final alpha = math.sin(t * math.pi).clamp(0.0, 1.0) * 0.9;
        final pos = Offset(
          center.dx + r * math.cos(ang),
          center.dy + r * math.sin(ang),
        );
        final dotColor = p.isEven ? gold : emerald;
        canvas.drawCircle(
          pos,
          p.isEven ? 3.2 : 2.3,
          Paint()..color = dotColor.withValues(alpha: alpha),
        );
      }
    }
  }

  @override
  bool shouldRepaint(covariant _Dial3DPainter old) =>
      old.ratio != ratio ||
      old.overflowRatio != overflowRatio ||
      old.isIdle != isIdle ||
      old.isOvertime != isOvertime ||
      old.isBreak != isBreak ||
      old.ambientPhase != ambientPhase ||
      old.trackColor != trackColor ||
      old.progressColor != progressColor;
}
