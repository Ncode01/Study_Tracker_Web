import type { Item } from "./domain";

export type RecordingDuration = Pick<Item<"recording">, "durationSeconds" | "playbackRate" | "extraLearningMinutes" | "watchedSeconds">;

function safeNumber(value: number, minimum = 0, maximum = 86400) {
  return Number.isFinite(value) ? Math.min(maximum, Math.max(minimum, value)) : minimum;
}

export function estimatedStudyMinutes(recording: RecordingDuration): number {
  const seconds = safeNumber(recording.durationSeconds, 0, 86400);
  const rate = Number.isFinite(recording.playbackRate) && recording.playbackRate > 0 ? recording.playbackRate : 1;
  const extra = safeNumber(recording.extraLearningMinutes, 0, 1440);
  return Math.max(0, Math.ceil(seconds / rate / 60 + extra));
}

export function remainingStudyMinutes(recording: RecordingDuration): number {
  const duration = safeNumber(recording.durationSeconds, 0, 86400);
  if (!duration) return 0;
  const watched = Math.min(duration, safeNumber(recording.watchedSeconds, 0, 86400));
  const rate = Number.isFinite(recording.playbackRate) && recording.playbackRate > 0 ? recording.playbackRate : 1;
  const extra = safeNumber(recording.extraLearningMinutes, 0, 1440);
  // Additional learning remains an estimate until the learner explicitly revises it.
  return Math.max(0, Math.ceil((duration - watched) / rate / 60 + extra));
}

export function playbackProgress(recording: Pick<RecordingDuration, "durationSeconds" | "watchedSeconds">): number {
  const duration = safeNumber(recording.durationSeconds, 0, 86400);
  if (!duration) return 0;
  return Math.min(1, Math.max(0, safeNumber(recording.watchedSeconds, 0, 86400) / duration));
}
