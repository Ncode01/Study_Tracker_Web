import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_INTERVALS,
  LEARNING,
  PAPERS,
  PURPOSES,
  REVIEW_OUTCOMES,
  TERMS,
  backupSchema,
  defaultSubjects,
  models,
} from "../src/domain";

describe("shared cross-platform schema contract", () => {
  it("keeps contract.json aligned with web domain definitions", () => {
    const contract = JSON.parse(
      readFileSync(resolve("shared/schema/contract.json"), "utf8"),
    );

    expect(contract.schemaVersion).toBe(3);
    expect(contract.defaultIntervals).toEqual([...DEFAULT_INTERVALS]);
    expect(contract.kinds.sort()).toEqual(Object.keys(models).sort());
    expect(contract.defaultSubjects.map((s: { id: string; title: string }) => [s.id, s.title]))
      .toEqual(defaultSubjects().map((s) => [s.id, s.title]));
    expect(contract.enums.learning).toEqual([...LEARNING]);
    expect(contract.enums.reviewOutcome).toEqual(["Learned", ...REVIEW_OUTCOMES]);
    expect(contract.enums.purpose).toEqual([...PURPOSES]);
    expect(contract.enums.paper).toEqual([...PAPERS]);
    expect(contract.enums.term).toEqual([...TERMS]);
  });

  it("validates shared parity_fixtures.json against backupSchema v3", () => {
    const fixture = JSON.parse(
      readFileSync(resolve("shared/schema/parity_fixtures.json"), "utf8"),
    );
    const parsed = backupSchema.safeParse({
      version: fixture.version,
      records: fixture.records,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      const lesson = parsed.data.records.find((r) => r.kind === "lesson");
      expect(lesson?.kind).toBe("lesson");
      if (lesson?.kind === "lesson") {
        expect(lesson.caughtUpDates).toEqual({ "fixture-topic-1": "2026-12-25" });
      }
    }
  });
});
