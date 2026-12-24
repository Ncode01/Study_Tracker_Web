import { describe, expect, it } from "vitest";
import { assessmentMistakeContext } from "../src/assessments";

describe("paper mistake capture context", () => {
  it("prefills the exact individual paper identity", () => {
    expect(assessmentMistakeContext({
      id: "paper-1",
      track: "al-2028",
      subject: "pure-mathematics",
    })).toEqual({
      track: "al-2028",
      subject: "pure-mathematics",
      assessment: "paper-1",
    });
  });

  it("leaves subjectless assessment actions unavailable", () => {
    expect(assessmentMistakeContext({
      id: "aggregate-paper",
      track: "al-2028",
      subject: undefined,
    })).toBeUndefined();
  });
});
