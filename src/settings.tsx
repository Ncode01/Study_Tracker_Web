import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { Download, Upload } from "lucide-react";
import {
  academicRelationshipIssues,
  assessmentLinkProblem,
  hierarchyProblems,
  intervalsSchema,
  itemsOf,
  personalRoutineSchema,
  reviewProblems,
  topicRelationshipIssues,
  type Item,
  type PersonalRoutine,
} from "./domain";
import {
  defaultImportMode,
  exportBackup,
  prepareImport,
  readBackup,
  type BackupIssue,
  type ImportMode,
} from "./backup";
import { activityLabels, SeriesEditor } from "./commitment-editor";
import { dayKey } from "./calculations";
import { defaultPreferences, isWorkspaceItem } from "./al";
import { DEFAULT_PERSONAL_ROUTINE, clock } from "./planning";
import { isPopulationPackage, preparePopulation } from "./population";
import { download } from "./records";
import { PageHeader } from "./dashboard";
import { useWorkspace } from "./workspace";
import { academicSetupReview } from "./academic-setup-review";
import {
  mergeTuitionChoices,
  preferenceAckState,
  preferenceDraftAction,
  samePersonalRoutine,
  sameStudyPreferenceGroup,
  type PreferenceSaveAck,
  type StudyPreferenceGroup,
  type TuitionChoice,
} from "./settings-preference-conflicts";

export type Theme = "dark" | "light" | "system";
const legacyKinds = new Set<Item["kind"]>([
  "deck",
  "card",
  "review",
  "goal",
  "problem",
  "attempt",
]);
export function Settings({
  theme,
  setTheme,
}: {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}) {
  const {
    items,
    subjects,
    allRecords,
    invalid,
    username,
    logout,
    importItems,
    populate,
    sync,
    syncError,
  } = useWorkspace();
  const { hash } = useLocation();
  const [editingCommitment, setEditingCommitment] = useState<
    Item<"commitment"> | "new" | null
  >(null);
  const commitments = useMemo(
    () =>
      itemsOf(items, "commitment").sort((a, b) =>
        a.title.localeCompare(b.title),
      ),
    [items],
  );
  const topicIssues = useMemo(() => topicRelationshipIssues(allRecords), [allRecords]);
  const topicTitles = useMemo(() => new Map(
    itemsOf(allRecords, "topic").map((topic) => [topic.id, topic.title]),
  ), [allRecords]);
  const otherIssues = useMemo(() => {
    const assessments = new Map(itemsOf(allRecords, "assessment").map((item) => [item.id, item]));
    const issues = [
      ...hierarchyProblems(allRecords),
      ...reviewProblems(allRecords),
      ...academicRelationshipIssues(allRecords),
    ].map(([id, problem]) => ({ id, problem }));
    for (const mistake of itemsOf(allRecords, "mistake")) {
      const problem = assessmentLinkProblem(mistake, assessments.get(mistake.assessment ?? ""));
      if (problem) issues.push({ id: mistake.id, problem: `${problem} (${mistake.assessment})` });
    }
    return issues;
  }, [allRecords]);
  const [selected, setSelected] = useState<{ input: unknown }>();
  const [mode, setMode] = useState<ImportMode>("merge");
  const { preview, population, previewError } = useMemo(() => {
    if (!selected) return {};
    try {
      if (isPopulationPackage(selected.input))
        return { population: preparePopulation(selected.input, allRecords, username) };
      return { preview: prepareImport(selected.input, allRecords, mode) };
    } catch (error) {
      return { previewError: error instanceof Error ? error.message : String(error) };
    }
  }, [selected, allRecords, mode, username]);
  const [archiveOpen, setArchiveOpen] = useState(hash === "#legacy");
  const [archiveFilter, setArchiveFilter] = useState("All records");
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const subjectIds = new Set(
    itemsOf(allRecords, "subject")
      .filter((item) => item.track === "al-2028")
      .map((item) => item.id),
  );
  const topicIds = new Set(
    itemsOf(allRecords, "topic")
      .filter((item) => item.track === "al-2028")
      .map((item) => item.id),
  );
  const archive = allRecords.filter(
    (item) =>
      !isWorkspaceItem(item) ||
      legacyKinds.has(item.kind) ||
      ((item.kind === "note" || item.kind === "mistake") &&
        (!subjectIds.has(item.subject ?? "") ||
          (!!item.topic && !topicIds.has(item.topic)))),
  );
  const categories = [
    "All records",
    "AI Olympiads",
    "Flashcards",
    "Goals",
    "Other records",
  ];
  const archived = archive.filter(
    (item) =>
      archiveFilter === "All records" ||
      (archiveFilter === "AI Olympiads"
        ? item.track === "ai-olympiads"
        : archiveFilter === "Flashcards"
          ? ["deck", "card", "review"].includes(item.kind)
          : archiveFilter === "Goals"
            ? item.kind === "goal"
            : item.track === "al-2028" &&
              !["deck", "card", "review", "goal"].includes(item.kind)),
  );
  useEffect(() => {
    const id = hash.slice(1);
    if (["legacy", "study-preferences", "timetable", "routine"].includes(id))
      document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, [hash]);
  return (
    <>
      <PageHeader title="Settings" />
      <div className="sf-layout">
        <section className="panel inset sf-stack">
          <h2>Account</h2>
          <p>
            {username}
            {username !== "nadula" && " · " + sync}
          </p>
          {syncError && <p role="alert">{syncError}</p>}
          <p>
            {username === "nadula" ? "Trululu" : "StudyForge"} caches workspace
            data in this browser. Use a trusted device. To remove cached data
            after signing out, clear this site's data in your browser.
          </p>
          <p>
            Cached records are available offline. Saving records and reviews
            requires a connection. The timer can keep running locally.
          </p>
          <button
            className="secondary"
            onClick={() =>
              void logout().catch((error) => setMessage(String(error)))
            }
          >
            Sign out
          </button>
        </section>
        <section className="panel inset sf-stack">
          <h2>Appearance</h2>
          <div className="segmented">
            {(["dark", "light", "system"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={theme === value}
                className={theme === value ? "selected" : ""}
                onClick={() => setTheme(value)}
              >
                {value[0].toUpperCase() + value.slice(1)}
              </button>
            ))}
          </div>
        </section>
      </div>
      <StudyPreferences />
      {username === "nadula" && <>
        <section id="timetable" className="panel inset sf-stack">
          <div className="sf-row">
            <h2>Recurring timetable</h2>
            <button
              type="button"
              className="secondary"
              onClick={() => setEditingCommitment("new")}
            >
              Add recurring commitment
            </button>
          </div>
          {commitments.length > 0 ? (
            <ul className="timetable-list sf-stack">
              {commitments.map((commitment) => {
                const rule = commitment.rules.at(-1);
                const weekday = rule?.weekday
                  ? routineWeekdays[rule.weekday - 1]?.[1]
                  : "Weekday unconfirmed";
                const time =
                  rule?.startMinute !== undefined
                    ? rule.durationMinutes
                      ? clock(rule.startMinute) +
                        "–" +
                        clock(rule.startMinute + rule.durationMinutes)
                      : clock(rule.startMinute)
                    : (rule?.hint ?? "Time unconfirmed");
                const subjectLabel =
                  commitment.subjectGroup === "combined-maths"
                    ? "Combined Maths"
                    : subjects.find((s) => s.id === commitment.subject)?.title;
                return (
                  <li key={commitment.id} className="timetable-row sf-row">
                    <div>
                      <strong>{commitment.title}</strong>
                      <small>
                        {[
                          activityLabels[commitment.activity],
                          subjectLabel,
                          weekday,
                          time,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="secondary compact"
                      onClick={() => setEditingCommitment(commitment)}
                    >
                      Edit
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>No recurring commitments saved yet.</p>
          )}
          <Link to="/planner">Manage dates and occurrence changes in Planner</Link>
        </section>
        <PersonalRoutineSettings />
        <AcademicSetupReview />
        {editingCommitment && (
          <SeriesEditor
            date={dayKey()}
            series={editingCommitment === "new" ? undefined : editingCommitment}
            close={() => setEditingCommitment(null)}
          />
        )}
      </>}
      <section className="panel inset sf-stack">
        <h2>Backups</h2>
        <p>
          Backups include legacy history. Restore recovers history in a new
          workspace or resumes an interrupted restore. Merge adds records to
          an existing workspace and stops on conflicts.
        </p>
        <div className="actions">
          <button
            className="primary"
            onClick={() => {
              const exported = exportBackup(allRecords, invalid.length > 0);
              const raw = "problem" in exported;
              download(
                "studyforge-" + (raw ? "recovery-" : "") + dayKey() + ".json",
                exported.contents,
              );
              setMessage(
                raw
                  ? `Recovery file downloaded. ${exported.problem}`
                  : exported.warnings.length
                    ? "Backup downloaded with historical warnings. Review them in Restore mode."
                    : "Backup downloaded.",
              );
            }}
          >
            <Download size={16} /> Export backup
          </button>
          <label className="secondary file-button">
            <Upload size={16} /> Choose backup or schedule package
            <input
              type="file"
              accept=".json,application/json"
              aria-label="Choose backup"
              disabled={busy}
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                setSelected(undefined);
                setMessage("");
                if (!file) return;
                try {
                  setSelected({ input: await readBackup(file) });
                  setMode(defaultImportMode(allRecords));
                } catch (error) {
                  setMessage(String(error));
                }
              }}
            />
          </label>
        </div>
        {selected && (
          <div className="recovery sf-stack">
            {!isPopulationPackage(selected.input) && <label>
              Backup action
              <select
                value={mode}
                disabled={busy}
                onChange={(event) => {
                  setMode(event.target.value === "restore" ? "restore" : "merge");
                  setMessage("");
                }}
              >
                <option value="restore">Restore history</option>
                <option value="merge">Merge records</option>
              </select>
            </label>}
            {previewError && <p role="alert">{previewError}</p>}
            {population && (
              <>
                <p>{population.changes.length} changes · {population.duplicates} commitments already present</p>
                {population.routineChange && <p>Save the supplied school routine in Asia/Colombo.</p>}
                <ul>
                  {population.commitments.map((item, index) => {
                    const rule = item.rules.at(-1)!;
                    const weekday = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
                    const day = rule.weekday ? weekday[rule.weekday - 1] : "Weekday unconfirmed";
                    const time = rule.startMinute === undefined
                      ? rule.hint ?? "Time unconfirmed"
                      : rule.durationMinutes
                        ? clock(rule.startMinute) + "–" + clock(rule.startMinute + rule.durationMinutes)
                        : clock(rule.startMinute);
                    return <li key={item.id + "-" + index}>{item.title} · {day} · {time}</li>;
                  })}
                </ul>
                {!!population.warnings.length && (
                  <details>
                    <summary>Check scheduling conflicts</summary>
                    <ul>{population.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
                  </details>
                )}
                {population.context.length > 0 && (
                  <details>
                    <summary>Teaching context to confirm in Studies</summary>
                    {population.context.map(({ reportedOn, summary, subject, topics }) => (
                      <div key={subject.id + summary}>
                        <p>{summary} · Reported {reportedOn}</p>
                        {topics.length ? (
                          <ul>{topics.map((topic) => (
                            <li key={topic.id}>
                              <Link to={`/syllabus/${subject.id}?topic=${encodeURIComponent(topic.id)}`}>
                                {topic.parent && topicTitles.get(topic.parent)
                                  ? topicTitles.get(topic.parent) + " / " : ""}
                                {topic.title}
                              </Link>
                            </li>
                          ))}</ul>
                        ) : <Link to={`/syllabus/${subject.id}`}>Open {subject.title} coverage</Link>}
                      </div>
                    ))}
                  </details>
                )}
              </>
            )}
            {preview && (
              <>
                <p>
                  {preview.fresh.length} new records · {preview.duplicates}{" "}
                  duplicates skipped
                </p>
                <BackupIssues issues={preview.warnings} label="historical warnings" />
                <BackupIssues issues={preview.unresolved} label="unresolved records" />
                {preview.unresolved.length > 0 && (
                  <p>Keep the original backup. Unresolved records will stay in that file.</p>
                )}
              </>
            )}
            <div className="actions">
              <button
                className="primary"
                disabled={busy || !(population?.changes.length ?? preview?.fresh.length)}
                onClick={async () => {
                  setBusy(true);
                  setMessage("");
                  try {
                    if (population) {
                      const saved = await populate(selected.input, population.changes);
                      setMessage(`Applied ${saved} schedule changes.`);
                      return;
                    }
                    const { saved, plan } = await importItems(selected.input, mode);
                    setMessage(
                      `Saved ${saved} records. ${plan.unresolved.length} unresolved records and ${plan.warnings.length} historical warnings.`,
                    );
                    if (!plan.unresolved.length && !plan.warnings.length)
                      setSelected(undefined);
                  } catch (error) {
                    setMessage(String(error));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {isPopulationPackage(selected.input)
                  ? "Apply schedule package"
                  : mode === "restore" ? "Restore records" : "Confirm import"}
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => setSelected(undefined)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        {invalid.length > 0 && (
          <div className="recovery sf-stack">
            <p role="alert">
              {invalid.length} records could not be read. Export their original
              data for recovery.
            </p>
            <button
              className="secondary"
              onClick={() =>
                download(
                  "studyforge-recovery-" + dayKey() + ".json",
                  JSON.stringify(invalid, null, 2),
                )
              }
            >
              Export unreadable records
            </button>
          </div>
        )}
        {topicIssues.length > 0 && (
          <details className="recovery">
            <summary>{topicIssues.length} curriculum links need review</summary>
            <ul>
              {topicIssues.map(({ id, topic, problem }) => (
                <li key={id + "/" + topic}>{problem} ({id}, topic {topic}).</li>
              ))}
            </ul>
          </details>
        )}
        <BackupIssues issues={otherIssues} label="record relationships need review" />
        {message && <p role="status">{message}</p>}
      </section>
      <details
        className="panel inset sf-stack"
        id="legacy"
        open={archiveOpen}
        onToggle={(event) => setArchiveOpen(event.currentTarget.open)}
      >
        <summary>Legacy archive · {archive.length} records</summary>
        <p>Historical data is available here and in the full backup.</p>
        <label>
          Archive filter
          <select
            value={archiveFilter}
            onChange={(event) => setArchiveFilter(event.target.value)}
          >
            {categories.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </label>
        <p>{archived.length} matching records</p>
        <div className="sf-checklist">
          {archived.map((item) => (
            <details key={item.id}>
              <summary>
                {"title" in item ? item.title : item.kind} ·{" "}
                {item.created.slice(0, 10)}
              </summary>
              <pre>{JSON.stringify(item, null, 2)}</pre>
            </details>
          ))}
        </div>
      </details>
    </>
  );
}

function AcademicSetupReview() {
  const { username, allRecords, topics, lessons, prefs, sync } = useWorkspace();
  const [open, setOpen] = useState(false);
  if (username !== "nadula") return null;
  const today = dayKey();
  return (
    <details
      className="panel inset sf-stack"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>Review academic setup</summary>
      {open && (
        <AcademicSetupReviewContent
          allRecords={allRecords}
          topics={topics}
          lessons={lessons}
          today={today}
          prefs={prefs}
          sync={sync}
        />
      )}
    </details>
  );
}

function AcademicSetupReviewContent({
  allRecords,
  topics,
  lessons,
  today,
  prefs,
  sync,
}: {
  allRecords: Item[];
  topics: ReturnType<typeof useWorkspace>["topics"];
  lessons: ReturnType<typeof useWorkspace>["lessons"];
  today: string;
  prefs: ReturnType<typeof useWorkspace>["prefs"];
  sync: string;
}) {
  const review = useMemo(
    () => academicSetupReview(allRecords, topics, lessons, today, prefs),
    [allRecords, topics, lessons, today, prefs],
  );
  const lessonSummary = (
    label: string,
    count: { total: number; attended: number; missed: number; unknown: number },
  ) => count.total === 0
    ? `No recorded ${label} lessons`
    : `${count.total} recorded · ${count.attended} attended · ${count.missed} missed · ${count.unknown} attendance unknown`;
  const tuitionLabel = (setting: "unconfigured" | "on" | "off") =>
    setting === "unconfigured" ? "Not configured" : setting === "on" ? "On" : "Off";
  const activityLabel = (activity: Item<"commitment">["activity"]) =>
    activity === "required-recording"
      ? "Required recording"
      : activity === "optional-recording"
        ? "Optional recording"
        : activity[0].toUpperCase() + activity.slice(1);

  return (
    <div className="sf-stack">
      <p>
        Read-only overview of saved records and the current Planner projection. It does not add or change records.
      </p>
      {sync !== "Synced" && (
        <p role="status">
          Showing the available workspace snapshot · sync status: {sync}.
        </p>
      )}

      <section className="sf-stack" aria-labelledby="setup-subjects-heading">
        <h3 id="setup-subjects-heading">Subjects and recorded evidence</h3>
        <p>
          Catalog mapping is a label only; it does not mean mastery or imported progress. No lesson record is distinct from a lesson with unknown attendance.
        </p>
        <ul className="sf-stack">
          {review.subjects.map((subject) => (
            <li key={subject.id} className="sf-stack">
              <strong>{subject.title}</strong>
              <span>
                {subject.activeLeaves} active topic leaves · {subject.mappedConcepts} mapped catalog concepts · {subject.scheduledReviews} active review schedules
                {subject.scheduledReviews === 0 && " (no topics enrolled for review)"}
              </span>
              <span>
                School: {lessonSummary("school", subject.schoolLessons)}. Tuition: {lessonSummary("tuition", subject.tuitionLessons)}. Class tracking: {tuitionLabel(subject.tuitionSetting)}.
              </span>
              <div className="actions">
                <Link to={subject.syllabusPath}>Open syllabus</Link>
                <Link to={subject.journeyPath}>Review Journey curriculum</Link>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="sf-stack" aria-labelledby="setup-routine-heading">
        <h3 id="setup-routine-heading">Personal routine</h3>
        {review.routine ? (
          <p>
            Saved routine · {review.routine.schoolWeekdays.length} school weekdays
            {review.routine.schoolWeekdays.length
              ? `: ${review.routine.schoolWeekdays.join(", ")}`
              : " · no weekdays selected"}
          </p>
        ) : (
          <p>No personal routine is saved. Planner defaults are not shown here as a saved setup.</p>
        )}
        <Link to="/settings#routine">Open personal routine settings</Link>
      </section>

      <section className="sf-stack" aria-labelledby="setup-series-heading">
        <h3 id="setup-series-heading">Recurring timetable</h3>
        {!review.series.length ? (
          <p>No recurring commitments are saved.</p>
        ) : (
          <ul className="sf-stack">
            {review.series.map((item) => (
              <li key={item.id}>
                <strong>{item.title}</strong> · {activityLabel(item.activity)} · {item.subjectLabel}
                <br />
                <small>
                  {item.status}{item.date ? ` · ${item.date}` : ""} · {item.weekday} · {item.time}
                </small>
              </li>
            ))}
          </ul>
        )}
        <Link to="/settings#timetable">Review timetable and add a commitment</Link>
      </section>

      <section className="sf-stack" aria-labelledby="setup-pending-heading">
        <h3 id="setup-pending-heading">Pending papers and recordings</h3>
        <p>
          Canonical academic workload: {review.pending.papers} paper occurrences, {review.pending.requiredRecordings} required recordings, and {review.pending.optionalRecordings} optional recordings pending.
        </p>
        <p>
          This projection includes saved occurrences and rule-derived dates, including explicit historical rule dates and virtual dates through the next six days. Past outcomes remain unrecorded until entered; projected work does not create evidence.
        </p>
        <p>
          Pending paper marks: {review.pending.marks}. This results queue is separate from study workload.
        </p>
        <div className="actions">
          <Link to={review.routes.planner}>Open this week in Planner</Link>
          <Link to={review.routes.assessments}>Review assessments and marks</Link>
          <Link to="/settings#study-preferences">Open study preferences</Link>
        </div>
      </section>
    </div>
  );
}
function BackupIssues({ issues, label }: { issues: BackupIssue[]; label: string }) {
  if (!issues.length) return null;
  return (
    <details>
      <summary>{issues.length} {label}</summary>
      <ul>
        {issues.map(({ id, problem }) => <li key={id + "/" + problem}>{id} · {problem}</li>)}
      </ul>
    </details>
  );
}
function refreshSettingsPage() {
  if (document.querySelector('form[aria-busy="true"]')) {
    window.alert("A settings save is still in progress. Wait for it to finish before refreshing.");
    return;
  }
  if (
    window.confirm(
      "Refreshing Settings will discard all unsaved changes on this page, including drafts in other settings sections. Refresh now?",
    )
  ) {
    window.location.reload();
  }
}
function StudyPreferences() {
  const { items, prefs, savePreferences } = useWorkspace();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const created = useRef<string | undefined>(undefined);
  const [baseline, setBaseline] = useState(prefs);
  const [resetToken, setResetToken] = useState(0);
  const [conflict, setConflict] = useState(false);
  const [pendingAck, setPendingAck] =
    useState<PreferenceSaveAck<StudyPreferenceGroup>>();
  const [ackTimedOut, setAckTimedOut] = useState(false);
  const observed = itemsOf(items, "preferences")[0] ?? prefs;
  const ackState = pendingAck
    ? preferenceAckState(pendingAck, observed, sameStudyPreferenceGroup)
    : undefined;
  useEffect(() => {
    if (!pendingAck || !ackState || ackState === "awaiting") return;
    const action = preferenceDraftAction(ackState, false);
    setPendingAck(undefined);
    setAckTimedOut(false);
    if (action === "refresh") {
      setBaseline(observed);
      setResetToken((value) => value + 1);
      setMessage("A newer preference update arrived after saving. Current values were loaded.");
    } else setBaseline(observed);
  }, [pendingAck, ackState, observed]);
  useEffect(() => {
    if (!pendingAck) return;
    const timeout = window.setTimeout(() => setAckTimedOut(true), 5000);
    return () => window.clearTimeout(timeout);
  }, [pendingAck]);
  const subjects = itemsOf(items, "subject").sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || pendingAck) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const tuitionEnabled = Object.fromEntries(
        subjects.map(({ id }) => {
          const value = data.get(id);
          return [id, value === "unknown" ? "unknown" : value] as const;
        }),
      ) as Record<string, TuitionChoice>;
      const current = itemsOf(items, "preferences")[0];
      const effectiveCurrent = current ?? prefs;
      if (!sameStudyPreferenceGroup(baseline, effectiveCurrent)) {
        setConflict(true);
        setMessage("These study preferences changed elsewhere. Reload current preferences before saving this draft.");
        return;
      }
      const updated = {
        ...(current ?? baseline),
        tuitionEnabled: mergeTuitionChoices(
          effectiveCurrent.tuitionEnabled,
          baseline.tuitionEnabled,
          tuitionEnabled,
        ),
        created:
          current?.created ??
          (created.current ??= new Date().toISOString()),
        dailyTargetMinutes: Number(data.get("daily")),
        reviewBudgetMinutes: Number(data.get("budget")),
        reviewEstimateMinutes: Number(data.get("estimate")),
        intervals: intervalsSchema.parse(
          Array.from({ length: 7 }, (_, i) => Number(data.get("interval" + i))),
        ),
      };
      await savePreferences(updated, current ?? null);
      setBaseline(updated);
      setPendingAck({ before: baseline, after: updated });
      setAckTimedOut(false);
      setConflict(false);
      setMessage("Preferences saved.");
    } catch (error) {
      const text = String(error);
      if (text.includes("This record changed on another device")) {
        setConflict(true);
        setMessage("These study preferences changed while saving. Reload current preferences before continuing.");
      } else setMessage(text);
    } finally {
      setBusy(false);
    }
  }
  function reloadCurrent() {
    const latest = itemsOf(items, "preferences")[0] ?? prefs;
    setBaseline(latest);
    setConflict(false);
    setResetToken((value) => value + 1);
    setMessage("Current preferences loaded. The previous draft was discarded.");
  }
  return (
    <section id="study-preferences" className="panel inset sf-stack">
      <h2>Study preferences</h2>
      <form className="sf-form" key={resetToken} aria-busy={busy} onSubmit={submit}>
        <div className="sf-fields">
          <label>
            Daily study target (minutes)
            <input
              type="number"
              name="daily"
              min={0}
              max={1440}
              required
              disabled={busy || !!pendingAck}
              defaultValue={baseline.dailyTargetMinutes}
            />
            <small>0 leaves the target unset.</small>
          </label>
          <label>
            Daily review budget (minutes)
            <input
              type="number"
              name="budget"
              min={0}
              max={240}
              required
              disabled={busy || !!pendingAck}
              defaultValue={baseline.reviewBudgetMinutes}
            />
          </label>
          <label>
            Default review estimate (minutes)
            <input
              type="number"
              name="estimate"
              min={1}
              max={120}
              required
              disabled={busy || !!pendingAck}
              defaultValue={baseline.reviewEstimateMinutes}
            />
          </label>
        </div>
        <h3>Class tracking</h3>
        <div className="sf-fields">
          {subjects.map(({ id, title }) => (
            <label key={id}>
              {title}
              <select
                name={id}
                disabled={busy || !!pendingAck}
                defaultValue={
                  baseline.tuitionEnabled[id] === undefined
                    ? "unknown"
                    : baseline.tuitionEnabled[id]
                      ? "on"
                      : "off"
                }
              >
                <option value="unknown">Unknown</option>
                <option value="on">Enabled</option>
                <option value="off">Not applicable</option>
              </select>
            </label>
          ))}
        </div>
        <details>
          <summary>Advanced review intervals</summary>
          <p>
            Enter seven increasing intervals starting with one day. Saved
            changes apply to future reviews.
          </p>
          <div className="sf-fields">
            {baseline.intervals.map((day, index) => (
              <label key={index}>
                Stage {index + 1} (days)
                <input
                  type="number"
                  name={"interval" + index}
                  min={1}
                  max={365}
                  required
                  disabled={busy || !!pendingAck}
                  defaultValue={day}
                />
              </label>
            ))}
          </div>
        </details>
        <button className="primary" disabled={busy || !!pendingAck}>
          Save preferences
        </button>
        {conflict && (
          <button type="button" className="secondary" onClick={reloadCurrent} disabled={busy || !!pendingAck}>
            Reload current preferences / discard draft
          </button>
        )}
        {ackTimedOut && pendingAck && (
          <div role="status">
            The save has not appeared in the latest workspace snapshot yet.
            <button
              type="button"
              className="secondary"
              onClick={refreshSettingsPage}
              disabled={busy}
            >
              Refresh settings
            </button>
          </div>
        )}
        {message && <p role="status">{message}</p>}
      </form>
    </section>
  );
}

const routineWeekdays = [
  [1, "Monday"],
  [2, "Tuesday"],
  [3, "Wednesday"],
  [4, "Thursday"],
  [5, "Friday"],
  [6, "Saturday"],
  [7, "Sunday"],
] as const;
const routineClock = (value?: number) =>
  value === undefined
    ? ""
    : String(Math.floor(value / 60)).padStart(2, "0") +
      ":" +
      String(value % 60).padStart(2, "0");
const routineMinute = (value: string) =>
  Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
function PersonalRoutineSettings() {
  const { items, savePreferences } = useWorkspace();
  const current = itemsOf(items, "preferences")[0];
  const saved = current?.personalRoutine ?? DEFAULT_PERSONAL_ROUTINE;
  const [routine, setRoutine] = useState<PersonalRoutine>(saved);
  const [baseline, setBaseline] = useState<PersonalRoutine>(saved);
  const [dirty, setDirty] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [pendingAck, setPendingAck] =
    useState<PreferenceSaveAck<PersonalRoutine>>();
  const [ackTimedOut, setAckTimedOut] = useState(false);
  const [nonSchoolEnabled, setNonSchoolEnabled] = useState(
    saved.nonSchoolStudyStartMinute !== undefined,
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const ackState = pendingAck
    ? preferenceAckState(pendingAck, saved, samePersonalRoutine)
    : undefined;
  useEffect(() => {
    if (pendingAck && ackState && ackState !== "awaiting") {
      const action = preferenceDraftAction(ackState, dirty);
      setPendingAck(undefined);
      setAckTimedOut(false);
      if (action === "accept") {
        setBaseline(saved);
      } else if (action === "refresh") {
        setBaseline(saved);
        setRoutine(saved);
        setNonSchoolEnabled(saved.nonSchoolStudyStartMinute !== undefined);
        setDirty(false);
        setConflict(false);
        setMessage("A newer routine update arrived after saving. Current values were loaded.");
      } else {
        setConflict(true);
        setMessage("The routine changed again while your draft was open. Your draft is preserved; reload current routine to discard it.");
      }
      return;
    }
    if (pendingAck || dirty) return;
    if (samePersonalRoutine(saved, baseline)) return;
    setBaseline(saved);
    setRoutine(saved);
    setNonSchoolEnabled(saved.nonSchoolStudyStartMinute !== undefined);
  }, [saved, baseline, dirty, pendingAck, ackState]);
  useEffect(() => {
    if (!pendingAck) return;
    const timeout = window.setTimeout(() => setAckTimedOut(true), 5000);
    return () => window.clearTimeout(timeout);
  }, [pendingAck]);
  function setTime(
    field:
      | "wakeMinute"
      | "leaveMinute"
      | "returnMinute"
      | "schoolStudyStartMinute"
      | "schoolStudyEndMinute"
      | "bedtimeMinute"
      | "nonSchoolStudyStartMinute"
      | "nonSchoolStudyEndMinute",
    value: string,
  ) {
    setDirty(true);
    setRoutine((previous) => ({
      ...previous,
      [field]: value ? routineMinute(value) : undefined,
    }));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || pendingAck) return;
    const parsed = personalRoutineSchema.safeParse(routine);
    if (!parsed.success) {
      setMessage(parsed.error.issues.map((issue) => issue.message).join(" "));
      return;
    }
    setBusy(true);
    setMessage("");
    const latest = itemsOf(items, "preferences")[0];
    const latestRoutine = latest?.personalRoutine ?? DEFAULT_PERSONAL_ROUTINE;
    if (!samePersonalRoutine(baseline, latestRoutine)) {
      setConflict(true);
      setMessage("The personal routine changed elsewhere. Reload the current routine before saving this draft.");
      setBusy(false);
      return;
    }
    try {
      await savePreferences(
        {
          ...(latest ?? defaultPreferences(items)),
          created: latest?.created ?? new Date().toISOString(),
          personalRoutine: parsed.data,
        },
        latest ?? null,
      );
      setBaseline(parsed.data);
      setRoutine(parsed.data);
      setDirty(false);
      setPendingAck({ before: baseline, after: parsed.data });
      setAckTimedOut(false);
      setConflict(false);
      setMessage("Personal routine saved. Confirmed Planner dates were left unchanged.");
    } catch (failure) {
      const text = failure instanceof Error ? failure.message : String(failure);
      if (text.includes("This record changed on another device")) {
        setConflict(true);
        setMessage("The personal routine changed while saving. Reload the current routine before continuing.");
      } else setMessage(text);
    } finally {
      setBusy(false);
    }
  }
  function reloadCurrentRoutine() {
    const latest = itemsOf(items, "preferences")[0]?.personalRoutine ??
      DEFAULT_PERSONAL_ROUTINE;
    setBaseline(latest);
    setRoutine(latest);
    setNonSchoolEnabled(latest.nonSchoolStudyStartMinute !== undefined);
    setDirty(false);
    setConflict(false);
    setPendingAck(undefined);
    setAckTimedOut(false);
    setMessage("Current routine loaded. The previous draft was discarded.");
  }
  const timeField = (
    label: string,
    field: Parameters<typeof setTime>[0],
    value: number | undefined,
    required = true,
  ) => (
    <label key={field}>
      {label}
      <input
        type="time"
        value={routineClock(value)}
        required={required}
        disabled={busy || !!pendingAck || (!required && !nonSchoolEnabled)}
        onChange={(event) => setTime(field, event.target.value)}
      />
    </label>
  );
  return (
    <section id="routine" className="panel inset sf-stack">
      <h2>Personal routine</h2>
      <p>
        These are editable defaults for your A/L Planner. They never create
        attendance or study records, and past availability is not inferred.
      </p>
      <form className="sf-form" aria-busy={busy} onSubmit={(event) => void submit(event)}>
        <fieldset className="sf-fields">
          <legend>Normal school days</legend>
          {routineWeekdays.map(([weekday, label]) => (
            <label className="sf-inline" key={weekday}>
              <input
                type="checkbox"
                checked={routine.schoolWeekdays.includes(weekday)}
                disabled={busy || !!pendingAck}
                onChange={(event) => {
                  setDirty(true);
                  setRoutine((previous) => ({
                    ...previous,
                    schoolWeekdays: event.target.checked
                      ? [...previous.schoolWeekdays, weekday].sort((a, b) => a - b)
                      : previous.schoolWeekdays.filter((day) => day !== weekday),
                  }));
                }}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <div className="sf-fields">
          {timeField("Wake up", "wakeMinute", routine.wakeMinute)}
          {timeField("Leave home", "leaveMinute", routine.leaveMinute)}
          {timeField("Return home", "returnMinute", routine.returnMinute)}
          {timeField(
            "School-day study starts",
            "schoolStudyStartMinute",
            routine.schoolStudyStartMinute,
          )}
          {timeField(
            "School-day study ends",
            "schoolStudyEndMinute",
            routine.schoolStudyEndMinute,
          )}
          {timeField("Bedtime", "bedtimeMinute", routine.bedtimeMinute)}
        </div>
        <label className="sf-inline">
          <input
            type="checkbox"
            checked={nonSchoolEnabled}
            disabled={busy || !!pendingAck}
            onChange={(event) => {
              setDirty(true);
              setNonSchoolEnabled(event.target.checked);
              if (!event.target.checked)
                setRoutine((previous) => ({
                  ...previous,
                  nonSchoolStudyStartMinute: undefined,
                  nonSchoolStudyEndMinute: undefined,
                }));
            }}
          />
          Set a non-school-day study window
        </label>
        {nonSchoolEnabled && (
          <div className="sf-fields">
            {timeField(
              "Non-school study starts",
              "nonSchoolStudyStartMinute",
              routine.nonSchoolStudyStartMinute,
            )}
            {timeField(
              "Non-school study ends",
              "nonSchoolStudyEndMinute",
              routine.nonSchoolStudyEndMinute,
            )}
          </div>
        )}
        <div className="actions">
          <button className="primary" disabled={busy || !!pendingAck}>
            {busy ? "Saving…" : "Save personal routine"}
          </button>
          {conflict && (
            <button
              type="button"
              className="secondary"
              onClick={reloadCurrentRoutine}
              disabled={busy || !!pendingAck}
            >
              Reload current routine / discard draft
            </button>
          )}
          {ackTimedOut && pendingAck && (
            <span role="status">
              The save has not appeared in the latest workspace snapshot yet.
              <button
                type="button"
                className="secondary"
                onClick={refreshSettingsPage}
                disabled={busy}
              >
                Refresh settings
              </button>
            </span>
          )}
          {message && <span role="status">{message}</span>}
        </div>
      </form>
    </section>
  );
}
