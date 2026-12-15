import type { ActivityType, Item, Track } from "./domain";

/** Shared launch payload consumed by activity launch adapters and workstreams. */
export type ActivityLaunchContext = {
  track: Track;
  subject?: string;
  topicIds?: string[];
  activityType?: ActivityType;
  purpose?: Item<"session">["purpose"];
  taskId?: string;
  blockId?: string;
  recordingId?: string;
  paperPracticeId?: string;
  paperStage?: Item<"session">["paperStage"];
};

/** Completion is handed off only after the measured session has been saved. */
export type ActivityCompletionHandoff = { session: Item<"session"> };

export type MinuteInterval = { startMinute: number; endMinute: number };
export type DailyAvailability = {
  date: string;
  available: MinuteInterval[];
  fixedIntervals: MinuteInterval[];
};
export type FixedInterval = MinuteInterval & {
  id: string;
  kind: "block" | "task" | "event";
  title: string;
};
export type ScheduledActivity = MinuteInterval & {
  task: Item<"task">;
  fixed: boolean;
};
export type FlexibleProjection = {
  task: Item<"task">;
  projectedMinutes: number;
};
export type FreeInterval = MinuteInterval & { date: string };
export type RemainingStudyWorkload = {
  totalMinutes: number;
  bySubject: Record<string, number>;
};
export type UnallocatedActivity = {
  task: Item<"task">;
  reason: string;
};
export type SchedulingWarning = { code: string; message: string; recordIds?: string[] };
export type SchedulingExplanation = { code: string; message: string; recordIds?: string[] };
export type DayProjection = {
  date: string;
  availability: DailyAvailability;
  fixedIntervals: FixedInterval[];
  scheduledActivities: ScheduledActivity[];
  flexibleProjections: FlexibleProjection[];
  freeIntervals: FreeInterval[];
  remainingWorkload: RemainingStudyWorkload;
  unallocatedActivities: UnallocatedActivity[];
  warnings: SchedulingWarning[];
  explanations: SchedulingExplanation[];
  initialCapacityMinutes?: number;
  capacityAfterScheduledMinutes?: number;
  actualStudyMinutes?: number;
  activeStudyMinutes?: number;
  activeSessionRunning?: boolean;
  activeSessionId?: string;
  activeSessionStartMinute?: number;
  scheduledStudyMinutes?: number;
  projectedStudyMinutes?: number;
  remainingFreeMinutes?: number;
  knownRemainingMinutes?: number;
  unknownActivityIds?: string[];
};
export type WeekProjection = {
  startDate: string;
  endDate: string;
  days: DayProjection[];
  remainingWorkload: RemainingStudyWorkload;
  unallocatedActivities: UnallocatedActivity[];
  warnings: SchedulingWarning[];
  explanations: SchedulingExplanation[];
};
export type ProjectDayInput = {
  date: string;
  records: Item[];
  availability: DailyAvailability;
  /** Explicit clock for deterministic current-day and recovery projections. */
  now?: Date;
  /** Active in-memory execution tasks are protected even before session persistence. */
  activeTaskIds?: string[];
  activeStudyMinutes?: number;
  activeSessionRunning?: boolean;
  activeSessionId?: string;
  activeSessionStartMinute?: number;
};
export type ProjectWeekInput = {
  startDate: string;
  records: Item[];
  availability: DailyAvailability[];
  now?: Date;
  activeTaskIds?: string[];
  activeStudyMinutes?: number;
  activeSessionRunning?: boolean;
  activeSessionId?: string;
  activeSessionStartMinute?: number;
};
/** Integration boundaries: Agent C supplies the implementation. */
export type ProjectDay = (input: ProjectDayInput) => DayProjection;
export type ProjectWeek = (input: ProjectWeekInput) => WeekProjection;
