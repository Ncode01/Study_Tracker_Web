import { itemsOf, type Item } from "./domain";
import { buildBacklog, type BacklogItem } from "./backlog";
import { playbackProgress, remainingStudyMinutes } from "./recordings";

export type RecordingRecoveryStage = "no-recording" | "available" | "in-progress" | "playback-complete" | "resolved";
export type RecordingRecovery = {
  lesson: Item<"lesson">;
  recording?: Item<"recording">;
  stage: RecordingRecoveryStage;
  unresolvedTopicIds: string[];
  totalDurationSeconds?: number;
  playbackPositionSeconds?: number;
  playbackSpeed?: number;
  playbackPercent?: number;
  additionalLearningMinutes?: number;
  remainingStudyMinutes?: number;
  backlog?: BacklogItem;
};

export function deriveRecordingRecovery(records: Item[], date: string): RecordingRecovery[] {
  const lessons = itemsOf(records.filter((item) => item.track === "al-2028"), "lesson");
  const recordings = itemsOf(records.filter((item) => item.track === "al-2028"), "recording");
  const backlog = buildBacklog(records, date).filter((entry) => entry.reason === "missed-lesson");
  const pending = new Map(backlog.map((entry) => [entry.sourceRefs[0], entry]));
  const rows: RecordingRecovery[] = lessons.map((lesson) => {
    const obligation = pending.get(lesson.id);
    const recording = recordings.find((entry) => entry.lessonId === lesson.id);
    const stage: RecordingRecoveryStage = !obligation ? "resolved" : !recording ? "no-recording"
      : playbackProgress(recording) >= 1 ? "playback-complete"
      : recording.watchedSeconds > 0 ? "in-progress" : "available";
    return {
      lesson, recording, stage,
      unresolvedTopicIds: obligation?.topicIds ?? [],
      ...(recording ? {
        totalDurationSeconds: recording.durationSeconds,
        playbackPositionSeconds: recording.watchedSeconds,
        playbackSpeed: recording.playbackRate,
        playbackPercent: Math.round(playbackProgress(recording) * 100),
        additionalLearningMinutes: recording.extraLearningMinutes,
        remainingStudyMinutes: remainingStudyMinutes(recording),
      } : {}),
      backlog: obligation,
    };
  });
  return rows.filter((row) => row.stage !== "resolved").sort((a, b) => a.lesson.date.localeCompare(b.lesson.date) || a.lesson.id.localeCompare(b.lesson.id));
}
