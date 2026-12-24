import type { Item, PersonalRoutine } from "./domain";

export type StudyPreferenceGroup = Pick<
  Item<"preferences">,
  | "dailyTargetMinutes"
  | "reviewBudgetMinutes"
  | "reviewEstimateMinutes"
  | "intervals"
  | "tuitionEnabled"
>;

export function sameStudyPreferenceGroup(
  left: StudyPreferenceGroup,
  right: StudyPreferenceGroup,
): boolean {
  return (
    left.dailyTargetMinutes === right.dailyTargetMinutes &&
    left.reviewBudgetMinutes === right.reviewBudgetMinutes &&
    left.reviewEstimateMinutes === right.reviewEstimateMinutes &&
    left.intervals.length === right.intervals.length &&
    left.intervals.every((day, index) => day === right.intervals[index]) &&
    sameTuitionEnabled(left.tuitionEnabled, right.tuitionEnabled)
  );
}

function sameTuitionEnabled(
  left: Record<string, boolean>,
  right: Record<string, boolean>,
): boolean {
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  return (
    leftKeys.length === rightKeys.length &&
    leftKeys.every((key, index) => key === rightKeys[index] && left[key] === right[key])
  );
}

export type TuitionChoice = "unknown" | "on" | "off";

export type PreferenceSaveAck<T> = { before: T; after: T };
export type PreferenceAckState = "awaiting" | "acknowledged" | "superseded";
export type PreferenceDraftAction = "wait" | "accept" | "refresh" | "conflict";

export function preferenceAckState<T>(
  pending: PreferenceSaveAck<T>,
  observed: T,
  sameGroup: (left: T, right: T) => boolean,
): PreferenceAckState {
  if (sameGroup(observed, pending.after)) return "acknowledged";
  if (sameGroup(observed, pending.before)) return "awaiting";
  return "superseded";
}

export function preferenceDraftAction(
  state: PreferenceAckState,
  dirty: boolean,
): PreferenceDraftAction {
  if (state === "awaiting") return "wait";
  if (state === "acknowledged") return "accept";
  return dirty ? "conflict" : "refresh";
}

export function mergeTuitionChoices(
  current: Record<string, boolean>,
  baseline: Record<string, boolean>,
  submitted: Record<string, TuitionChoice>,
): Record<string, boolean> {
  const next = { ...current };
  for (const [subject, choice] of Object.entries(submitted)) {
    const value = choice === "unknown" ? undefined : choice === "on";
    if (value === baseline[subject]) continue;
    if (value === undefined) delete next[subject];
    else next[subject] = value;
  }
  return next;
}

export function samePersonalRoutine(
  left: PersonalRoutine,
  right: PersonalRoutine,
): boolean {
  const weekdays = (days: number[]) => [...days].sort((a, b) => a - b);
  return (
    JSON.stringify(weekdays(left.schoolWeekdays)) ===
      JSON.stringify(weekdays(right.schoolWeekdays)) &&
    left.wakeMinute === right.wakeMinute &&
    left.leaveMinute === right.leaveMinute &&
    left.returnMinute === right.returnMinute &&
    left.schoolStudyStartMinute === right.schoolStudyStartMinute &&
    left.schoolStudyEndMinute === right.schoolStudyEndMinute &&
    left.bedtimeMinute === right.bedtimeMinute &&
    left.nonSchoolStudyStartMinute === right.nonSchoolStudyStartMinute &&
    left.nonSchoolStudyEndMinute === right.nonSchoolStudyEndMinute
  );
}
