import { describe, expect, it } from "vitest";
import { DEFAULT_PERSONAL_ROUTINE } from "../src/planning";
import {
  mergeTuitionChoices,
  samePersonalRoutine,
  sameStudyPreferenceGroup,
  type StudyPreferenceGroup,
} from "../src/settings-preference-conflicts";

const study = (
  changes: Partial<StudyPreferenceGroup> = {},
): StudyPreferenceGroup => ({
  dailyTargetMinutes: 90,
  reviewBudgetMinutes: 60,
  reviewEstimateMinutes: 10,
  intervals: [1, 3, 7, 14, 30, 60, 120],
  tuitionEnabled: { pure: true, applied: false },
  ...changes,
});

describe("settings-owned preference conflict checks", () => {
  it("compares only the Study Preferences owned group, including every interval and tuition key", () => {
    expect(sameStudyPreferenceGroup(study(), study({ tuitionEnabled: { applied: false, pure: true } })))
      .toBe(true);
    expect(sameStudyPreferenceGroup(study(), study({ dailyTargetMinutes: 120 }))).toBe(false);
    expect(sameStudyPreferenceGroup(study(), study({ intervals: [1, 3, 7, 14, 30, 60, 121] })))
      .toBe(false);
    expect(sameStudyPreferenceGroup(study(), study({ tuitionEnabled: { pure: true } })))
      .toBe(false);
    expect(sameStudyPreferenceGroup(study({ tuitionEnabled: {} }), study({ tuitionEnabled: {} })))
      .toBe(true);
  });

  it("applies only explicit tuition changes and preserves unknown or unrepresented entries", () => {
    expect(
      mergeTuitionChoices(
        { pure: true, applied: false, archivedSubject: true },
        { pure: true, applied: false },
        { pure: "on", applied: "unknown", newSubject: "off" },
      ),
    ).toEqual({ pure: true, archivedSubject: true, newSubject: false });
    expect(
      mergeTuitionChoices(
        { archivedSubject: true },
        {},
        { newSubject: "unknown" },
      ),
    ).toEqual({ archivedSubject: true });
    expect(
      mergeTuitionChoices({ pure: true }, { pure: true }, { pure: "unknown" }),
    ).toEqual({});
  });

  it("compares effective routines semantically while treating absent optional values as undefined", () => {
    const routine = { ...DEFAULT_PERSONAL_ROUTINE };
    const alternateWeekdayOrder = {
      ...routine,
      schoolWeekdays: [...routine.schoolWeekdays].reverse(),
      nonSchoolStudyStartMinute: undefined,
    };
    expect(samePersonalRoutine(routine, alternateWeekdayOrder)).toBe(true);
    expect(
      samePersonalRoutine(routine, { ...routine, wakeMinute: routine.wakeMinute + 1 }),
    ).toBe(false);
    expect(
      samePersonalRoutine(routine, {
        ...routine,
        nonSchoolStudyStartMinute: 500,
        nonSchoolStudyEndMinute: 600,
      }),
    ).toBe(false);
  });
});
