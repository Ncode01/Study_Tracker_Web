import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../data/workspace_controller.dart';
import '../models/al_logic.dart';
import '../models/record_models.dart';
import '../models/timer_models.dart';
import '../theme/paper_widgets.dart';
import '../theme/trululu_theme.dart';

/// Screen 8: Focus Timer — full parity with web `src/focus.tsx`.
/// Includes Setup state, live ring timer, and Frozen Finish Draft with atomic
/// revision outcome / learned enrollment / learning state / caught-up / plan completion.
class FocusTimerScreen extends StatefulWidget {
  const FocusTimerScreen({super.key});

  @override
  State<FocusTimerScreen> createState() => _FocusTimerScreenState();
}

class _FocusTimerScreenState extends State<FocusTimerScreen> {
  // Setup state
  String _setupSubject = 'al-2028-subject-2';
  String? _setupTopicId;
  String _setupPurpose = 'Practicing';
  FocusMode _setupMode = FocusMode.stopwatch;
  int _setupFocusMins = 60;

  // Draft state
  final _notesCtrl = TextEditingController();
  bool _markCaughtUp = false;
  bool _completePlan = true;
  bool _markLearned = false;
  String? _reviewOutcome;
  String? _learningUpdate;
  int? _rating;
  bool _saving = false;

  @override
  void dispose() {
    _notesCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final ctrl = WorkspaceScope.of(context);
    final timer = ctrl.activeTimer;
    final draft = ctrl.finishDraft;

    // ── SETUP STATE (no active timer) ──
    if (timer == null) {
      final leafTopics = ctrl.topicIndex.leaves
          .where((t) => t.subject == _setupSubject && !t.archived)
          .toList();
      return Scaffold(
        body: NotebookGridBackground(
          child: SafeArea(
            child: Column(
              children: [
                Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: TrululuSpacing.pageMargin,
                    vertical: 8,
                  ),
                  child: Row(
                    children: [
                      IconButton(
                        icon: Icon(Icons.close, color: c.onSurface),
                        onPressed: () => Navigator.of(context).pop(),
                      ),
                      Text('Start focus',
                          style: TrululuTypography.display(context)),
                    ],
                  ),
                ),
                Expanded(
                  child: ListView(
                    padding: const EdgeInsets.all(TrululuSpacing.pageMargin),
                    children: [
                      const Center(
                        child: FlorkSketch(
                          assetPath: 'assets/images/sketch_flork_focus.jpg',
                          size: 112,
                          circular: true,
                        ),
                      ),
                      const SizedBox(height: TrululuSpacing.lg),
                      PaperCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            DropdownButtonFormField<String>(
                              initialValue: _setupSubject,
                              decoration:
                                  const InputDecoration(labelText: 'Subject'),
                              items: const [
                                DropdownMenuItem(
                                    value: 'al-2028-subject-0',
                                    child: Text('Pure Mathematics')),
                                DropdownMenuItem(
                                    value: 'al-2028-subject-1',
                                    child: Text('Applied Mathematics')),
                                DropdownMenuItem(
                                    value: 'al-2028-subject-2',
                                    child: Text('Physics')),
                                DropdownMenuItem(
                                    value: 'al-2028-subject-3',
                                    child: Text('Chemistry')),
                              ],
                              onChanged: (v) => setState(() {
                                _setupSubject = v ?? 'al-2028-subject-2';
                                _setupTopicId = null;
                              }),
                            ),
                            const SizedBox(height: 12),
                            DropdownButtonFormField<String?>(
                              initialValue: _setupTopicId,
                              decoration: const InputDecoration(
                                  labelText: 'Topic (optional)'),
                              items: [
                                const DropdownMenuItem(
                                  value: null,
                                  child: Text('General study'),
                                ),
                                for (final t in leafTopics)
                                  DropdownMenuItem(
                                    value: t.id,
                                    child: Text(t.title ?? 'Topic',
                                        overflow: TextOverflow.ellipsis),
                                  ),
                              ],
                              onChanged: (v) =>
                                  setState(() => _setupTopicId = v),
                            ),
                            const SizedBox(height: 12),
                            DropdownButtonFormField<String>(
                              initialValue: _setupPurpose,
                              decoration:
                                  const InputDecoration(labelText: 'Purpose'),
                              items: StudySchema.purposes
                                  .map((p) => DropdownMenuItem(
                                      value: p, child: Text(p)))
                                  .toList(),
                              onChanged: (v) => setState(
                                  () => _setupPurpose = v ?? 'Practicing'),
                            ),
                            const SizedBox(height: 12),
                            Wrap(
                              spacing: 8,
                              children: FocusMode.values.map((m) {
                                return ChoiceChip(
                                  label: Text(focusModeLabel(m)),
                                  selected: _setupMode == m,
                                  onSelected: (_) => setState(() {
                                    _setupMode = m;
                                    _setupFocusMins =
                                        m == FocusMode.pomodoro ? 25 : 60;
                                  }),
                                );
                              }).toList(),
                            ),
                            if (_setupMode != FocusMode.stopwatch) ...[
                              const SizedBox(height: 12),
                              DropdownButtonFormField<int>(
                                initialValue: _setupFocusMins,
                                decoration: const InputDecoration(
                                    labelText: 'Target duration'),
                                items: const [
                                  DropdownMenuItem(
                                      value: 25, child: Text('25m')),
                                  DropdownMenuItem(
                                      value: 45, child: Text('45m')),
                                  DropdownMenuItem(
                                      value: 60, child: Text('60m')),
                                  DropdownMenuItem(
                                      value: 90, child: Text('90m')),
                                ],
                                onChanged: (v) => setState(
                                    () => _setupFocusMins = v ?? 60),
                              ),
                            ],
                            const SizedBox(height: 16),
                            SizedBox(
                              height: 50,
                              child: FilledButton.icon(
                                onPressed: () {
                                  final topic = _setupTopicId != null
                                      ? ctrl.topicIndex.byId[_setupTopicId!]
                                      : null;
                                  ctrl.startFocus(
                                    subjectId: _setupSubject,
                                    topicId: _setupTopicId,
                                    topicTitle: topic?.title,
                                    purpose: _setupPurpose,
                                    focusMode: _setupMode,
                                    focusMinutes: _setupFocusMins,
                                  );
                                },
                                icon: const Icon(Icons.play_arrow),
                                label: const Text('Start Focus'),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }

    // ── ACTIVE TIMER & FROZEN FINISH DRAFT ──
    final elapsedSec = draft?.seconds ?? (timer.elapsedMs() ~/ 1000);
    final pausedSec = draft?.pausedSeconds ?? (timer.totalPausedMs() ~/ 1000);
    final goalSec = timer.goalSeconds;
    final ratio = goalSec > 0 ? (elapsedSec / goalSec).clamp(0.0, 1.0) : 0.0;
    final subjectColor = c.subjectColor(timer.subject);
    final subjectName = c.subjectShortLabel(timer.subject);
    final activeTopic =
        timer.topic != null ? ctrl.topicIndex.byId[timer.topic!] : null;
    final isEnrolled = activeTopic?.schedule != null;
    final hasMissedLesson = timer.topic != null &&
        ctrl.lessons.any((l) =>
            l.attendance == 'missed' &&
            l.topicIds.contains(timer.topic!) &&
            !l.caughtUpTopicIds.contains(timer.topic!));

    final phaseSubtitle = switch (timer.mode) {
      FocusMode.pomodoro => 'Pomodoro 25/5 · Focus block',
      FocusMode.countdown => '${timer.focusMinutes}m target · Countdown',
      FocusMode.stopwatch =>
        '${timer.isRunning ? 'Focus phase' : 'Paused'} · Recorded locally',
    };

    return Scaffold(
      body: NotebookGridBackground(
        child: SafeArea(
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: TrululuSpacing.pageMargin,
                  vertical: 8,
                ),
                child: Row(
                  children: [
                    Flexible(
                      child: TextButton.icon(
                        onPressed: () => Navigator.of(context).pop(),
                        icon: Icon(Icons.keyboard_arrow_down,
                            size: 20, color: c.onSurfaceVariant),
                        label: Text(
                          'Keep in background',
                          overflow: TextOverflow.ellipsis,
                          style: TrululuTypography.labelSm(context),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    SyncBadge(label: 'Local timer safe', dotColor: c.success),
                  ],
                ),
              ),
              Expanded(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.symmetric(
                    horizontal: TrululuSpacing.pageMargin,
                    vertical: TrululuSpacing.sm,
                  ),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 420),
                    child: Column(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(4),
                          decoration: BoxDecoration(
                            color: c.surfaceContainerHigh,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: c.outline),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: FocusMode.values.map((m) {
                              final selected = timer.mode == m;
                              return InkWell(
                                borderRadius: BorderRadius.circular(999),
                                onTap: () => ctrl.switchTimerMode(m),
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 14, vertical: 8),
                                  decoration: BoxDecoration(
                                    color: selected
                                        ? c.surfaceContainerLow
                                        : Colors.transparent,
                                    borderRadius: BorderRadius.circular(999),
                                    border: selected
                                        ? Border.all(color: c.outline)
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
                        const SizedBox(height: TrululuSpacing.lg),
                        Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 10, vertical: 5),
                          decoration: BoxDecoration(
                            color: c.surfaceContainerLow,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: c.outline),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              SubjectDot(color: subjectColor, size: 10),
                              const SizedBox(width: 6),
                              Text(
                                '$subjectName · ${timer.purpose}',
                                style: TrululuTypography.labelSm(context,
                                    color: c.onSurface),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: TrululuSpacing.sm),
                        Text(
                          timer.topicTitle ?? '$subjectName focus session',
                          textAlign: TextAlign.center,
                          style: TrululuTypography.display(context, size: 24),
                        ),
                        const SizedBox(height: 4),
                        Text(phaseSubtitle,
                            style: TrululuTypography.labelSm(context)),
                        const SizedBox(height: TrululuSpacing.lg),
                        SizedBox(
                          width: 196,
                          height: 196,
                          child: Stack(
                            alignment: Alignment.center,
                            children: [
                              CustomPaint(
                                size: const Size(196, 196),
                                painter: _ProgressRingPainter(
                                  ratio: ratio,
                                  trackColor: c.outline,
                                  progressColor: c.primary,
                                ),
                              ),
                              const FlorkSketch(
                                assetPath:
                                    'assets/images/sketch_flork_focus.jpg',
                                size: 120,
                                circular: true,
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: TrululuSpacing.md),
                        Text(
                          ColomboTime.formatHMS(elapsedSec),
                          style: TrululuTypography.monoLg(context, size: 40),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Paused ${ColomboTime.formatMS(pausedSec)} · Goal ${timer.focusMinutes}m',
                          style: TrululuTypography.monoSm(context),
                        ),
                        const SizedBox(height: TrululuSpacing.lg),
                        Row(
                          children: [
                            Expanded(
                              child: SizedBox(
                                height: 56,
                                child: OutlinedButton.icon(
                                  onPressed: () => ctrl.toggleTimerRun(),
                                  icon: Icon(timer.isRunning
                                      ? Icons.pause
                                      : Icons.play_arrow),
                                  label: Text(
                                      timer.isRunning ? 'Pause' : 'Resume'),
                                  style: OutlinedButton.styleFrom(
                                    backgroundColor: c.primaryContainer,
                                    side: BorderSide(color: c.outline),
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(16),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: SizedBox(
                                height: 56,
                                child: FilledButton.icon(
                                  onPressed: () => ctrl.prepareFinishDraft(),
                                  icon: const Icon(Icons.check),
                                  label: const Text('Finish'),
                                  style: FilledButton.styleFrom(
                                    backgroundColor: c.primary,
                                    foregroundColor: c.onPrimary,
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(16),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: TrululuSpacing.lg),

                        // Frozen Finish Draft Card (atomic session + review + learning)
                        if (draft != null)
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
                                          horizontal: 8, vertical: 4),
                                      decoration: BoxDecoration(
                                        color: c.plannerNote,
                                        borderRadius: BorderRadius.circular(8),
                                      ),
                                      child: Text('Ready',
                                          style: TrululuTypography.labelSm(
                                              context,
                                              color: c.onSurface)),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 12),
                                TextField(
                                  controller: _notesCtrl,
                                  maxLines: 2,
                                  decoration: const InputDecoration(
                                    hintText: 'Optional session note...',
                                  ),
                                ),

                                if (activeTopic != null && isEnrolled) ...[
                                  const SizedBox(height: 12),
                                  Text('Spaced revision outcome (optional)',
                                      style:
                                          TrululuTypography.labelSm(context)),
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

                                if (timer.task != null)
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
                                              Navigator.of(context).pop();
                                            }
                                          },
                                    child: const Text('Save study session'),
                                  ),
                                ),
                                TextButton(
                                  onPressed: () async {
                                    final ok = await showDialog<bool>(
                                      context: context,
                                      builder: (ctx) => AlertDialog(
                                        title: const Text('Discard timer?'),
                                        content: const Text(
                                            'This frozen session has not been saved.'),
                                        actions: [
                                          TextButton(
                                              onPressed: () =>
                                                  Navigator.pop(ctx, false),
                                              child: const Text('Cancel')),
                                          FilledButton(
                                              onPressed: () =>
                                                  Navigator.pop(ctx, true),
                                              child: const Text('Discard')),
                                        ],
                                      ),
                                    );
                                    if (ok == true) {
                                      await ctrl.discardActiveTimer();
                                      if (context.mounted) {
                                        Navigator.of(context).pop();
                                      }
                                    }
                                  },
                                  child: Text('Discard timer',
                                      style: TextStyle(color: c.error)),
                                ),
                              ],
                            ),
                          ),
                        const SizedBox(height: TrululuSpacing.xl),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ProgressRingPainter extends CustomPainter {
  const _ProgressRingPainter({
    required this.ratio,
    required this.trackColor,
    required this.progressColor,
  });

  final double ratio;
  final Color trackColor;
  final Color progressColor;

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = size.width / 2 - 8;

    final trackPaint = Paint()
      ..color = trackColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 6;
    const dashCount = 48;
    const step = (2 * math.pi) / dashCount;
    for (var i = 0; i < dashCount; i++) {
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: radius),
        i * step,
        step * 0.55,
        false,
        trackPaint,
      );
    }

    if (ratio > 0) {
      final progPaint = Paint()
        ..color = progressColor
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeWidth = 6;
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: radius),
        -math.pi / 2,
        2 * math.pi * ratio,
        false,
        progPaint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _ProgressRingPainter oldDelegate) =>
      oldDelegate.ratio != ratio ||
      oldDelegate.trackColor != trackColor ||
      oldDelegate.progressColor != progressColor;
}
