import { describe, expect, it } from "vitest";
import { defaultSubjects, itemSchema, type Item } from "../src/domain";
import { excludeConflictingDates, occurrenceId, previewOccurrences } from "../src/commitments";
import { secondsForDay } from "../src/calculations";
import { agendaForDay } from "../src/planning";

const created = "2026-12-15T00:00:00.000Z";
const [math] = defaultSubjects();
const series: Item<"commitmentSeries"> = { kind: "commitmentSeries", id: "school-series", created, track: "al-2028", title: "Monday class", category: "school", subject: math.id, weekdays: [1], startDate: "2026-12-28", endDate: "2027-01-11", startMinute: 540, durationMinutes: 90 };

describe("recurring commitment previews", () => {
  it("uses Monday=1 and respects effective start/end dates across a year", () => {
    expect(itemSchema.safeParse(series).success).toBe(true);
    const preview = previewOccurrences(series, "2026-12-27", "2027-01-11", [math]);
    expect(preview.proposed.map((block) => block.date)).toEqual(["2026-12-28", "2027-01-04", "2027-01-11"]);
    expect(preview.proposed.every((block) => block.seriesId === series.id)).toBe(true);
  });
  it("keeps occurrence IDs deterministic and repeated generation does not duplicate", () => {
    const id = occurrenceId(series.id, "2027-01-04");
    expect(id).toBe(occurrenceId(series.id, "2027-01-04"));
    expect(id.length).toBeLessThanOrEqual(100);
    const first = previewOccurrences(series, "2027-01-04", "2027-01-04", []);
    const second = previewOccurrences(series, "2027-01-04", "2027-01-04", first.proposed);
    expect(second.proposed).toEqual([]);
    expect(second.existing).toHaveLength(1);
    const changedSeries = { ...series, title: "Renamed future class", durationMinutes: 120 };
    expect(previewOccurrences(changedSeries, "2027-01-04", "2027-01-04", first.proposed).existing[0]).toMatchObject({ title: series.title, minutes: series.durationMinutes });
  });
  it("honors skipped dates, detects block/task conflicts and limits date ranges", () => {
    const skipped = { ...series, skippedDates: ["2027-01-04"] };
    const block: Item<"block"> = { kind: "block", id: "meal", created, track: "al-2028", title: "Meal", category: "meal", date: "2027-01-11", time: "09:30", minutes: 30 };
    const task: Item<"task"> = { kind: "task", id: "study", created, track: "al-2028", title: "Study", priority: "Normal", date: "2027-01-18", startMinute: 540, slotMinutes: 30 };
    const preview = previewOccurrences({ ...skipped, endDate: "2027-01-18" }, "2027-01-04", "2027-01-18", [block, task]);
    expect(preview.skipped).toEqual(["2027-01-04"]);
    expect(preview.conflicts.map((entry) => entry.occurrence.date)).toEqual(["2027-01-11", "2027-01-18"]);
    expect(excludeConflictingDates({ ...preview, proposed: [...preview.proposed, ...preview.conflicts.map((entry) => entry.occurrence)] }, ["2027-01-18"]).map((entry) => entry.date)).toEqual(["2027-01-11"]);
    expect(() => previewOccurrences(series, "2026-12-01", "2027-01-01", [])).toThrow(/31 days/);
  });
  it("rejects invalid weekdays and day overflow", () => {
    expect(itemSchema.safeParse({ ...series, weekdays: [1, 1] }).success).toBe(false);
    expect(itemSchema.safeParse({ ...series, startMinute: 1430, durationMinutes: 60 }).success).toBe(false);
    expect(itemSchema.safeParse({ ...series, skippedDates: ["2027-01-04", "2027-01-04"] }).success).toBe(false);
  });
  it("places dated occurrences in the agenda without creating measured study time", () => {
    const occurrence = previewOccurrences(series, "2026-12-28", "2026-12-28", []).proposed[0];
    expect(agendaForDay([occurrence], occurrence.date)).toHaveLength(1);
    expect(agendaForDay([occurrence], occurrence.date)[0].item).toMatchObject({ kind: "block", seriesId: series.id });
    expect(secondsForDay([], occurrence.date)).toBe(0);
    expect(() => previewOccurrences({ ...series, archived: true }, "2026-12-28", "2026-12-28", [])).toThrow(/Unarchive/);
  });
});
