import { itemsOf, type Item } from "./domain";
import { secondsForDay } from "./calculations";
import { getActivityType } from "./activity";

export type AcademicStatistics = {
  date: string;
  measuredStudySeconds: number;
  independentStudySeconds: number;
  selfStudySeconds: number;
  revisionSeconds: number;
  recordingStudySeconds: number;
  questionPracticeSeconds: number;
  paperAttemptSeconds: number;
  paperMarkingSeconds: number;
  paperCorrectionSeconds: number;
  unclassifiedPaperPracticeSeconds: number;
  schoolAttendanceMinutes: number;
  liveClassAttendanceMinutes: number;
  unknownDurationAttendanceRecords: number;
  bySubject: Record<string, { measuredStudySeconds: number; independentStudySeconds: number }>;
  combinedMathematics: { measuredStudySeconds: number; independentStudySeconds: number };
};

/**
 * Derives measured study and attendance from authoritative records. Cross-midnight
 * sessions are proportionally apportioned by secondsForDay because records have
 * no segment history; pauses or activity changes inside a session cannot be
 * assigned to a particular date more precisely.
 */
export function deriveAcademicStatistics(records: Item[], date: string): AcademicStatistics {
  const result: AcademicStatistics = {
    date, measuredStudySeconds: 0, independentStudySeconds: 0, selfStudySeconds: 0,
    revisionSeconds: 0, recordingStudySeconds: 0, questionPracticeSeconds: 0,
    paperAttemptSeconds: 0, paperMarkingSeconds: 0, paperCorrectionSeconds: 0,
    unclassifiedPaperPracticeSeconds: 0, schoolAttendanceMinutes: 0,
    liveClassAttendanceMinutes: 0, unknownDurationAttendanceRecords: 0,
    bySubject: {}, combinedMathematics: { measuredStudySeconds: 0, independentStudySeconds: 0 },
  };
  const sessions = new Map(itemsOf(records, "session").map((session) => [session.id, session]));
  for (const session of sessions.values()) {
    const seconds = secondsForDay([session], date);
    if (!seconds || session.track !== "al-2028") continue;
    result.measuredStudySeconds += seconds;
    const activity = getActivityType(session);
    if (activity === "revision") result.revisionSeconds += seconds;
    else if (activity === "watch-recording") result.recordingStudySeconds += seconds;
    else if (activity === "question-practice") result.questionPracticeSeconds += seconds;
    else if (activity === "paper-practice") {
      if (session.paperStage === "attempt") result.paperAttemptSeconds += seconds;
      else if (session.paperStage === "marking") result.paperMarkingSeconds += seconds;
      else if (session.paperStage === "correction") result.paperCorrectionSeconds += seconds;
      else result.unclassifiedPaperPracticeSeconds += seconds;
    } else if (activity === "self-study") result.selfStudySeconds += seconds;
    const row = result.bySubject[session.subject] ??= { measuredStudySeconds: 0, independentStudySeconds: 0 };
    row.measuredStudySeconds += seconds;
    if (session.subject === "al-2028-subject-0" || session.subject === "al-2028-subject-1")
      result.combinedMathematics.measuredStudySeconds += seconds;
    if (activity !== "school" && activity !== "live-class") {
      result.independentStudySeconds += seconds;
      row.independentStudySeconds += seconds;
      if (session.subject === "al-2028-subject-0" || session.subject === "al-2028-subject-1") {
        result.combinedMathematics.independentStudySeconds += seconds;
      }
    }
  }
  for (const lesson of itemsOf(records, "lesson")) {
    if (lesson.date !== date) continue;
    if (lesson.attendance === "unknown") result.unknownDurationAttendanceRecords++;
    if (lesson.attendance !== "attended") continue;
    if (lesson.attendanceMinutes === undefined) {
      result.unknownDurationAttendanceRecords++;
      continue;
    }
    if (lesson.source === "school") result.schoolAttendanceMinutes += lesson.attendanceMinutes;
    else result.liveClassAttendanceMinutes += lesson.attendanceMinutes;
  }
  return result;
}
