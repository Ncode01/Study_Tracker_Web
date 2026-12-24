import 'dart:convert';

enum FocusMode { stopwatch, countdown, pomodoro }

String focusModeLabel(FocusMode mode) {
  switch (mode) {
    case FocusMode.stopwatch:
      return 'Stopwatch';
    case FocusMode.countdown:
      return 'Countdown';
    case FocusMode.pomodoro:
      return 'Pomodoro';
  }
}

FocusMode focusModeFromLabel(String? value) {
  switch (value) {
    case 'Countdown':
      return FocusMode.countdown;
    case 'Pomodoro':
      return FocusMode.pomodoro;
    default:
      return FocusMode.stopwatch;
  }
}

/// Active timer state persisted safely on device, mirroring `Active` in `src/timer.ts`.
class ActiveTimerState {
  const ActiveTimerState({
    required this.id,
    required this.subject,
    this.topic,
    this.topicTitle,
    this.task,
    this.purpose = 'Practicing',
    this.work,
    this.mode = FocusMode.stopwatch,
    this.focusMinutes = 60,
    this.restMinutes = 5,
    required this.startedMs,
    this.accumulatedMs = 0,
    this.pausedMs = 0,
    this.phase = 'focus',
    this.roundStartMs = 0,
    this.runningSinceMs,
    this.pausedSinceMs,
  });

  final String id;
  final String subject;
  final String? topic;
  final String? topicTitle;
  final String? task;
  final String purpose;
  final Map<String, dynamic>? work;
  final FocusMode mode;
  final int focusMinutes;
  final int restMinutes;
  final int startedMs;
  final int accumulatedMs;
  final int pausedMs;
  final String phase; // 'focus' | 'break'
  final int roundStartMs;
  final int? runningSinceMs;
  final int? pausedSinceMs;

  bool get isRunning => runningSinceMs != null;

  int elapsedMs([int? nowMs]) {
    final now = nowMs ?? DateTime.now().millisecondsSinceEpoch;
    final extra = runningSinceMs == null ? 0 : (now - runningSinceMs!).clamp(0, 86400000);
    final raw = accumulatedMs + extra;
    if (phase == 'focus' && mode != FocusMode.stopwatch) {
      final cap = roundStartMs + focusMinutes * 60000;
      return raw > cap ? cap : raw;
    }
    return raw;
  }

  int totalPausedMs([int? nowMs]) {
    final now = nowMs ?? DateTime.now().millisecondsSinceEpoch;
    final extra = pausedSinceMs == null ? 0 : (now - pausedSinceMs!).clamp(0, 86400000);
    return pausedMs + extra;
  }

  int get goalSeconds =>
      mode == FocusMode.pomodoro ? 25 * 60 : focusMinutes * 60;

  ActiveTimerState pause([int? nowMs]) {
    if (!isRunning) return this;
    final now = nowMs ?? DateTime.now().millisecondsSinceEpoch;
    final extra = (now - runningSinceMs!).clamp(0, 86400000);
    return copyWith(
      accumulatedMs: phase == 'focus' ? accumulatedMs + extra : accumulatedMs,
      pausedMs: phase == 'break' ? pausedMs + extra : pausedMs,
      runningSinceMs: null,
      pausedSinceMs: now,
    );
  }

  ActiveTimerState resume([int? nowMs]) {
    if (isRunning) return this;
    final now = nowMs ?? DateTime.now().millisecondsSinceEpoch;
    final extraPause =
        pausedSinceMs == null ? 0 : (now - pausedSinceMs!).clamp(0, 86400000);
    return copyWith(
      pausedMs: pausedMs + extraPause,
      runningSinceMs: now,
      pausedSinceMs: null,
    );
  }

  ActiveTimerState switchMode(FocusMode nextMode) => copyWith(
        mode: nextMode,
        focusMinutes: nextMode == FocusMode.pomodoro ? 25 : 60,
        restMinutes: nextMode == FocusMode.pomodoro ? 5 : 5,
      );

  ActiveTimerState copyWith({
    String? subject,
    String? topic,
    String? topicTitle,
    String? task,
    String? purpose,
    Map<String, dynamic>? work,
    FocusMode? mode,
    int? focusMinutes,
    int? restMinutes,
    int? accumulatedMs,
    int? pausedMs,
    String? phase,
    int? roundStartMs,
    Object? runningSinceMs = _keep,
    Object? pausedSinceMs = _keep,
  }) {
    return ActiveTimerState(
      id: id,
      subject: subject ?? this.subject,
      topic: topic ?? this.topic,
      topicTitle: topicTitle ?? this.topicTitle,
      task: task ?? this.task,
      purpose: purpose ?? this.purpose,
      work: work ?? this.work,
      mode: mode ?? this.mode,
      focusMinutes: focusMinutes ?? this.focusMinutes,
      restMinutes: restMinutes ?? this.restMinutes,
      startedMs: startedMs,
      accumulatedMs: accumulatedMs ?? this.accumulatedMs,
      pausedMs: pausedMs ?? this.pausedMs,
      phase: phase ?? this.phase,
      roundStartMs: roundStartMs ?? this.roundStartMs,
      runningSinceMs: runningSinceMs == _keep
          ? this.runningSinceMs
          : runningSinceMs as int?,
      pausedSinceMs: pausedSinceMs == _keep
          ? this.pausedSinceMs
          : pausedSinceMs as int?,
    );
  }

  static const _keep = Object();

  Map<String, dynamic> toJson() => {
        'id': id,
        'subject': subject,
        if (topic != null) 'topic': topic,
        if (topicTitle != null) 'topicTitle': topicTitle,
        if (task != null) 'task': task,
        'purpose': purpose,
        if (work != null) 'work': work,
        'mode': focusModeLabel(mode),
        'focusMinutes': focusMinutes,
        'restMinutes': restMinutes,
        'startedMs': startedMs,
        'accumulatedMs': accumulatedMs,
        'pausedMs': pausedMs,
        'phase': phase,
        'roundStartMs': roundStartMs,
        if (runningSinceMs != null) 'runningSinceMs': runningSinceMs,
        if (pausedSinceMs != null) 'pausedSinceMs': pausedSinceMs,
      };

  String encode() => jsonEncode(toJson());

  static ActiveTimerState? tryDecode(String? raw) {
    if (raw == null || raw.isEmpty) return null;
    try {
      final map = jsonDecode(raw) as Map<String, dynamic>;
      return ActiveTimerState(
        id: map['id'] as String,
        subject: map['subject'] as String,
        topic: map['topic'] as String?,
        topicTitle: map['topicTitle'] as String?,
        task: map['task'] as String?,
        purpose: (map['purpose'] as String?) ?? 'Practicing',
        work: map['work'] is Map
            ? Map<String, dynamic>.from(map['work'] as Map)
            : null,
        mode: focusModeFromLabel(map['mode'] as String?),
        focusMinutes: (map['focusMinutes'] as num?)?.toInt() ?? 60,
        restMinutes: (map['restMinutes'] as num?)?.toInt() ?? 5,
        startedMs: (map['startedMs'] as num).toInt(),
        accumulatedMs: (map['accumulatedMs'] as num?)?.toInt() ?? 0,
        pausedMs: (map['pausedMs'] as num?)?.toInt() ?? 0,
        phase: (map['phase'] as String?) ?? 'focus',
        roundStartMs: (map['roundStartMs'] as num?)?.toInt() ?? 0,
        runningSinceMs: (map['runningSinceMs'] as num?)?.toInt(),
        pausedSinceMs: (map['pausedSinceMs'] as num?)?.toInt(),
      );
    } catch (_) {
      return null;
    }
  }
}

/// Frozen draft created when the user hits Finish on Focus Timer.
class FinishDraft {
  const FinishDraft({
    required this.sessionId,
    required this.startedIso,
    required this.endedIso,
    required this.seconds,
    required this.pausedSeconds,
    this.notes = '',
    this.markCaughtUp = false,
  });

  final String sessionId;
  final String startedIso;
  final String endedIso;
  final int seconds;
  final int pausedSeconds;
  final String notes;
  final bool markCaughtUp;
}
