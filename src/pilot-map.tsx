import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  BookOpen,
  Check,
  ChevronDown,
  Circle,
  CircleDot,
  CircleDashed,
  CircleSlash,
  Clock3,
  FileText,
  Flag,
  List,
  Map,
  Minus,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import {
  breadcrumb,
  coverageForTopic,
  dayDistance,
  learningOf,
  learningStatus,
  orderedTopicIds,
  scopeSelection,
  sourceLabels,
  sources,
  type Source,
} from "./al";
import { itemsOf, LEARNING, makeBase, type Item } from "./domain";
import { subjectGroup } from "./notebook-data";
import { palette } from "./pilot";
import { StudyDialog, useToday } from "./study-ui";
import { TopicDetail } from "./topic-detail";
import { useWorkspace } from "./workspace";
import { useLeaveGuard } from "./use-leave-guard";
import {
  chaptersFor,
  isQuick,
  progress,
  quickLesson,
  type Chapter,
  type Topic,
} from "./syllabus-view";
import { StudySketch, Hills, Spark } from "./study-sketch";

type Exam = Item<"exam">;
type Props = {
  subject: Item<"subject">;
  exams: Exam[];
  exam?: Exam;
  chooseExam: (id: string) => void;
  openLesson: (lesson?: Item<"lesson">) => void;
  openExam: (exam?: Exam) => void;
  manage: (id: string) => void;
  outline: () => void;
};
type Action =
  | "School covered"
  | "Class covered"
  | "Set personal learning"
  | "Include in exam"
  | "Remove from exam"
  | "Add to plan";
const actions: Action[] = [
  "School covered",
  "Class covered",
  "Set personal learning",
  "Include in exam",
  "Remove from exam",
  "Add to plan",
];
type Preview = {
  action: Action;
  rows: Topic[];
  exam?: Exam;
  bulk: boolean;
  bases: ReturnType<typeof makeBase>[];
};
const marker = (subject: string) =>
  ({ "--pencil": palette[subjectGroup(subject)] }) as CSSProperties;
const icons = {
  "Not started": Circle,
  Learning: CircleDashed,
  Practicing: CircleDot,
  Confident: Check,
};
function LearningMark({ topic }: { topic: Topic }) {
  const Icon = icons[learningOf(topic)];
  return (
    <Icon size={learningOf(topic) === "Confident" ? 22 : 16} aria-hidden />
  );
}
function Atlas({
  chapters,
  chapter,
  select,
}: {
  chapters: Chapter[];
  chapter?: Chapter;
  select: (c: Chapter) => void;
}) {
  const grades = [...new Set(chapters.map((c) => c.grade))].sort();
  return (
    <nav aria-label="Chapters" className="chapters">
      {grades.map((grade) => {
        const group = chapters.filter((c) => c.grade === grade);
        const percent = progress(group.flatMap((c) => c.leaves)).percent;
        return (
          <details key={grade} open={grade === chapter?.grade || !grade}>
            <summary>
              {grade || "Chapters"}
              <span>
                {percent}%
                <i>
                  <b style={{ width: percent + "%" }} />
                </i>
              </span>
            </summary>
            {[...new Set(group.map((c) => c.term))].sort().map((term) => (
              <section key={term}>
                {term && <h3 className="tape">{term}</h3>}
                {group
                  .filter((c) => c.term === term)
                  .map((c) => (
                    <button
                      key={c.id}
                      aria-pressed={chapter === c}
                      onClick={() => select(c)}
                    >
                      <span>{c.title}</span>
                      <small>{progress(c.leaves).percent}%</small>
                    </button>
                  ))}
              </section>
            ))}
          </details>
        );
      })}
    </nav>
  );
}

export function PilotMap({
  subject,
  exams,
  exam,
  chooseExam,
  openLesson,
  openExam,
  manage,
  outline,
}: Props) {
  const w = useWorkspace();
  const { items, topics, user, lessons, prefs, edit } = w;
  // Retry against current connectivity and validation, retaining the original write baselines.
  const live = useRef(w);
  useEffect(() => {
    live.current = w;
  }, [w]);
  const subjects = itemsOf(items, "subject").sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  const today = useToday();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const key = "studies:" + user.uid;
  const chapters = useMemo(
    () => chaptersFor(subject, topics),
    [subject, topics],
  );
  const target = params.get("topic");
  const [chapterId, setChapter] = useState(() =>
    localStorage.getItem(key + ":" + subject.id),
  );
  const chapter =
    chapters.find((c) => c.leaves.some((t) => t.id === target)) ??
    chapters.find((c) => c.id === chapterId) ??
    chapters[0];
  const rows = chapter?.leaves ?? [];
  const [wide, setWide] = useState(
    () => matchMedia("(min-width: 1210px)").matches,
  );
  const [contents, setContents] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [anchor, setAnchor] = useState("");
  const [preview, setPreview] = useState<Preview>();
  useLeaveGuard(Boolean(preview));
  const [history, setHistory] = useState<{ topic: Topic; source: Source }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<() => Promise<void>>();
  const lock = useRef(false);
  const [closed, setClosed] = useState(false);
  const current =
    rows.find((t) => t.id === target) ??
    (wide && !closed ? rows[0] : undefined);
  const disabled = prefs.tuitionEnabled[subject.id] === false;
  const selectedRows = topics
    .under(subject.id)
    .filter((t) => selected.includes(t.id));
  const { count, percent } = progress(rows);
  const found = query.trim()
    ? topics.leaves.filter((t) =>
        breadcrumb(t.id, topics)
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      )
    : [];
  const scope = new Set(exam?.topicIds);
  const defaults = { track: "al-2028", subject: subject.id };
  const selection = selectedRows.length;
  const selectedChapter =
    rows.length > 0 && rows.every((t) => selected.includes(t.id));
  const visibleExams = exams.filter((e) => !e.archived);
  const status = exam?.scopeStatus;
  const examLabel =
    exam && status
      ? exam.title +
        " · " +
        status[0].toUpperCase() +
        status.slice(1) +
        " · " +
        exam.topicIds.length +
        (exam.topicIds.length === 1 ? " topic" : " topics")
      : "";
  useEffect(() => {
    const mq = matchMedia("(min-width: 1210px)");
    const update = () => setWide(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    localStorage.setItem(key, subject.id);
    if (chapter) localStorage.setItem(key + ":" + subject.id, chapter.id);
  }, [chapter, key, subject.id]);
  useEffect(() => {
    if (target && current?.id === target) {
      const el = document.getElementById("row-" + target);
      if (
        el &&
        (el.getBoundingClientRect().top < 0 ||
          el.getBoundingClientRect().bottom > innerHeight - 100)
      )
        el.scrollIntoView({ block: "center" });
    }
  }, [target, current?.id]);
  function show(topic?: Topic) {
    const next = new URLSearchParams(params);
    if (topic) next.set("topic", topic.id);
    else next.delete("topic");
    setParams(next, { replace: true, flushSync: true });
    setClosed(!topic);
    if (chapter) setChapter(chapter.id);
  }
  function pick(c: Chapter) {
    show();
    setChapter(c.id);
    setClosed(false);
    setContents(false);
    setQuery("");
    const el = document.querySelector(".chapterPage");
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView();
  }
  function select(ids: string[], on = true) {
    const set = new Set(selected);
    const removed = ids.filter((id) => set.has(id));
    setSkipped((prev) =>
      on
        ? prev.filter((id) => !ids.includes(id))
        : [...new Set([...prev, ...removed])],
    );
    for (const id of ids)
      if (on) set.add(id);
      else set.delete(id);
    if (!set.size) {
      setSkipped([]);
      setAnchor("");
    }
    setSelected([...set]);
  }
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setRetry(undefined);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setRetry(() => action);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function startPreview(action: Action, rows: Topic[], bulk = false) {
    setError("");
    setRetry(undefined);
    setPreview({ action, rows, exam, bulk, bases: rows.map(() => makeBase()) });
  }
  async function cover(list: Topic[], source: Source) {
    if (source === "tuition" && disabled)
      throw Error("Class tracking is off for this subject.");
    const fresh = list.filter(
      (t) => !coverageForTopic(t, lessons, prefs)[source].observations.length,
    );
    if (!fresh.length) return;
    const taken = new Set(items.map((i) => i.id));
    const marks = await Promise.all(
      fresh.map(async (t) => {
        const mark = await quickLesson(t, source, today);
        // A former quick record may have been explicitly repurposed in the lesson editor.
        if (taken.has(mark.id)) {
          const base = mark.id;
          let suffix = 1;
          while (taken.has(mark.id)) mark.id = base + "-" + suffix++;
        }
        return mark;
      }),
    );
    await live.current.saveMarks(marks, fresh);
  }
  function mark(topic: Topic, source: Source) {
    const records = coverageForTopic(topic, lessons, prefs)[source]
      .observations;
    const quick = records.find(isQuick);
    if (quick)
      void run(async () => {
        await live.current.removeRecord(quick);
        if (records.length > 1) setHistory({ topic, source });
      });
    else if (records.length) {
      setError("");
      setHistory({ topic, source });
    } else void run(() => cover([topic], source));
  }
  function changeExam(
    base: Exam,
    list: Topic[],
    include: boolean,
    certainty?: Exam["scopeStatus"],
  ) {
    if (list.some((t) => !live.current.topics.leafIds.has(t.id)))
      throw Error("The topic list changed. Check your selection.");
    const ids = list.map((t) => t.id);
    const next = include
      ? orderedTopicIds(subject.id, topics, [...base.topicIds, ...ids])
      : base.topicIds.filter((id) => !ids.includes(id));
    return live.current.saveExam(
      {
        ...base,
        topicIds: next,
        scopeStatus: next.length ? (certainty ?? base.scopeStatus) : "unknown",
      },
      base,
    );
  }
  function flag(topic: Topic) {
    if (!exam) {
      openExam();
      return;
    }
    const include = !scope.has(topic.id);
    if (status === "unknown" || (!include && scope.size === 1))
      startPreview(include ? "Include in exam" : "Remove from exam", [topic]);
    else void run(() => changeExam(exam, [topic], include));
  }
  async function apply(p: Preview, data: FormData) {
    const list = p.rows;
    if (list.some((t) => !topics.leafIds.has(t.id)))
      throw Error("A topic changed. Check your selection again.");
    switch (p.action) {
      case "School covered":
      case "Class covered":
        await cover(list, p.action === "School covered" ? "school" : "tuition");
        break;
      case "Set personal learning": {
        const learning = data.get("state") as NonNullable<Topic["learning"]>;
        await live.current.saveMarks(
          list.map((t) => ({
            ...t,
            learning,
            status: learningStatus(learning),
          })),
          list,
        );
        break;
      }
      case "Include in exam":
      case "Remove from exam": {
        if (!p.exam) throw Error("Choose an exam first.");
        await changeExam(
          p.exam,
          list,
          p.action === "Include in exam",
          data.get("certainty") as Exam["scopeStatus"] | undefined,
        );
        break;
      }
      case "Add to plan": {
        if (list.length > 100) throw Error("Add up to 100 studies at a time.");
        await live.current.saveMarks(
          list.map((t, i) => ({
            ...p.bases[i],
            kind: "task",
            track: "al-2028",
            subject: subject.id,
            topic: t.id,
            title: t.title,
            priority: "Normal",
            date: String(data.get("date")),
            minutes: Number(data.get("minutes")),
            purpose: data.get("purpose") as Item<"task">["purpose"],
          })),
          list,
        );
        break;
      }
    }
    if (p.bulk) {
      setSelected([]);
      setAnchor("");
      setSkipped([]);
    }
    setPreview(undefined);
  }
  const details = current && (
    <TopicDetail
      key={current.id}
      topic={current}
      close={() => show()}
      notebook={{
        plan: () => startPreview("Add to plan", [current]),
        through: () =>
          select(
            scopeSelection(
              { subject: subject.id, throughId: current.id },
              topics,
            ),
          ),
        lesson: openLesson,
      }}
    />
  );
  const feedback = error ? (
    <div className="inkFeedback" role="alert">
      {error}{" "}
      {retry && (
        <button type="button" onClick={() => void run(retry)}>
          Retry
        </button>
      )}{" "}
      <button type="button" onClick={() => setError("")}>
        Dismiss
      </button>
    </div>
  ) : busy ? (
    <div className="inkFeedback" role="status">
      Saving…
    </div>
  ) : null;
  const correction = history
    ? coverageForTopic(history.topic, lessons, prefs)[history.source]
        .observations
    : [];
  return (
    <div className="studies" style={marker(subject.id)}>
      <header className="studyTitle">
        <div>
          <h1>My Studies</h1>
          <em>A/L 2028 · Physical Science</em>
        </div>
        <StudySketch />
      </header>
      <nav aria-label="Subjects" className="pencilTabs">
        {subjects.map((s) => (
          <Link
            key={s.id}
            aria-current={s.id === subject.id ? "page" : undefined}
            to={"/syllabus/" + s.id}
            style={marker(s.id)}
          >
            {s.id === subject.id && <Spark />}
            {s.title}
          </Link>
        ))}
      </nav>
      <button
        className="atlasToggle"
        aria-expanded={contents}
        aria-controls="atlas"
        onClick={() => setContents(!contents)}
      >
        <List size={18} />
        Contents & search
        <ChevronDown size={16} />
      </button>
      <div className={"studyPages" + (!wide || !current ? " noSide" : "")}>
        <aside id="atlas" className={"atlas" + (contents ? " expanded" : "")}>
          <h2>
            <Map size={30} strokeWidth={1.4} />
            Curriculum Atlas
          </h2>
          <label className="atlasSearch">
            <Search size={17} />
            <input
              type="search"
              placeholder="Find a topic…"
              aria-label="Search topics"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {query.trim() ? (
            <div className="findResults">
              {found.length} results
              {found.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setQuery("");
                    setContents(false);
                    if (t.subject === subject.id) show(t);
                    else navigate("/syllabus/" + t.subject + "?topic=" + t.id);
                  }}
                >
                  <b>{t.title}</b>
                  <small>
                    {[
                      subjects.find((s) => s.id === t.subject)?.title,
                      ...topics
                        .breadcrumb(t.id)
                        .slice(0, -1)
                        .map((n) => n.title),
                    ].join(" / ")}
                  </small>
                </button>
              ))}
            </div>
          ) : (
            <Atlas chapters={chapters} chapter={chapter} select={pick} />
          )}
          {chapter && (
            <button className="addLine" onClick={() => edit("topic", defaults)}>
              <Plus size={16} />
              Add topic
            </button>
          )}
          <Hills />
        </aside>
        <section className="chapterPage">
          {chapter ? (
            <>
              <div className="chapterTitle">
                <div>
                  <span className="tape">
                    {[chapter.grade, chapter.term]
                      .filter(Boolean)
                      .join(" · ") || "Chapter"}
                  </span>
                  <h2>{chapter.title}</h2>
                </div>
                <div className="confidence">
                  <svg viewBox="0 0 40 40" aria-hidden>
                    <circle cx="20" cy="20" r="17" />
                    <circle
                      cx="20"
                      cy="20"
                      r="17"
                      pathLength="100"
                      strokeDasharray={percent + " 100"}
                    />
                  </svg>
                  {percent}%
                </div>
              </div>
              <div
                className="learningSquares"
                aria-label="Personal learning progress"
              >
                {rows.map((t) => (
                  <i
                    key={t.id}
                    data-level={learningOf(t)}
                    title={t.title + " · " + learningOf(t)}
                  />
                ))}
              </div>
              <div className="chapterMeta">
                <span>
                  {count} / {rows.length} confident
                </span>
                <button onClick={() => openLesson()}>
                  <Pencil size={15} />
                  Update coverage
                </button>
                {chapter.branch && (
                  <button
                    aria-label="Chapter actions"
                    title="Chapter actions"
                    onClick={() => manage(chapter.branch!.id)}
                  >
                    <BookOpen size={17} />
                  </button>
                )}
              </div>
              <div className="examLine">
                <FileText size={20} />
                {visibleExams.length ? (
                  <>
                    <label>
                      {examLabel || "Choose an exam"}
                      <ChevronDown size={18} />
                      <select
                        aria-label="Selected exam"
                        value={exam?.id ?? ""}
                        onChange={(e) => chooseExam(e.target.value)}
                      >
                        <option value="">Next upcoming exam</option>
                        {visibleExams.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.title} {e.date}
                          </option>
                        ))}
                      </select>
                    </label>
                    {exam && (
                      <button
                        title="Edit exam scope"
                        aria-label="Edit exam scope"
                        onClick={() => openExam(exam)}
                      >
                        <Pencil size={16} />
                      </button>
                    )}
                  </>
                ) : (
                  <button onClick={() => openExam()}>Exam scope</button>
                )}
                <button
                  aria-label="New exam"
                  title="New exam"
                  onClick={() => openExam()}
                >
                  <Plus size={18} />
                </button>
              </div>
              {selection > 0 && (
                <div
                  className="inkSelection"
                  role="group"
                  aria-label="Selected topics"
                >
                  <b>{selection} selected</b>
                  {actions.map((a) => (
                    <button
                      key={a}
                      disabled={
                        busy ||
                        (disabled && a === "Class covered") ||
                        (!exam && a.includes("exam"))
                      }
                      onClick={() => startPreview(a, selectedRows, true)}
                    >
                      {a}
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      setSelected([]);
                      setAnchor("");
                      setSkipped([]);
                    }}
                  >
                    Clear selection
                  </button>
                </div>
              )}
              {!preview && !history && feedback}
              <table className="inkTable">
                <thead>
                  <tr>
                    <th>
                      <label>
                        <input
                          type="checkbox"
                          aria-label="Select chapter"
                          checked={selectedChapter}
                          onChange={() =>
                            select(
                              rows.map((t) => t.id),
                              !selectedChapter,
                            )
                          }
                        />
                        Topic
                      </label>
                    </th>
                    <th>School</th>
                    <th>Class</th>
                    <th>Me</th>
                    <th>Exam</th>
                    <th aria-label="Revision">Rev.</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((topic) => {
                    const coverage = coverageForTopic(topic, lessons, prefs);
                    const state = learningOf(topic);
                    const due = topic.schedule?.due;
                    const days = due ? dayDistance(today, due) : 0;
                    const active = current?.id === topic.id;
                    const section = topics.breadcrumb(topic.id).slice(0, -1);
                    const subheading = section
                      .slice(1 + section.findIndex((t) => t.id === chapter.id))
                      .map((t) => t.title)
                      .join(" / ");
                    const included = scope.has(topic.id);
                    const checked = selected.includes(topic.id);
                    return (
                      <Fragment key={topic.id}>
                        <tr
                          id={"row-" + topic.id}
                          data-active={active}
                          data-checked={checked}
                        >
                          <td>
                            <div className="topicCell">
                              <input
                                type="checkbox"
                                aria-label={"Select " + topic.title}
                                checked={checked}
                                onChange={(e) => {
                                  const all = topics
                                    .under(subject.id)
                                    .map((t) => t.id);
                                  const a = all.indexOf(anchor),
                                    b = all.indexOf(topic.id);
                                  const range =
                                    (e.nativeEvent as MouseEvent).shiftKey &&
                                    a !== -1;
                                  select(
                                    range
                                      ? all.slice(
                                          Math.min(a, b),
                                          Math.max(a, b) + 1,
                                        )
                                      : [topic.id],
                                    e.target.checked,
                                  );
                                  setAnchor(topic.id);
                                }}
                              />
                              <button
                                aria-expanded={active}
                                title={breadcrumb(topic.id, topics)}
                                onClick={() =>
                                  show(active && !wide ? undefined : topic)
                                }
                              >
                                {chapter.branch && subheading && (
                                  <small>{subheading}</small>
                                )}
                                {topic.title}
                              </button>
                            </div>
                          </td>
                          {sources.map((source) => {
                            const { status, missed } = coverage[source];
                            const off = status === "not-applicable";
                            const Icon = off
                              ? Minus
                              : missed.length
                                ? CircleSlash
                                : status === "covered"
                                  ? Check
                                  : Circle;
                            const label =
                              sourceLabels[source] +
                              " · " +
                              (off
                                ? "Tracking off"
                                : missed.length
                                  ? "Covered · Missed"
                                  : status === "covered"
                                    ? "Covered"
                                    : "Unknown") +
                              " · " +
                              topic.title;
                            return (
                              <td key={source}>
                                <button
                                  disabled={busy || off}
                                  aria-label={label}
                                  title={label}
                                  onClick={() => mark(topic, source)}
                                >
                                  <Icon
                                    className={
                                      missed.length && !off ? "missed" : ""
                                    }
                                    size={Icon === Check ? 22 : 16}
                                  />
                                </button>
                              </td>
                            );
                          })}
                          <td>
                            <button
                              disabled={busy}
                              aria-label={"Me · " + state + " · " + topic.title}
                              title={
                                state === "Confident"
                                  ? "Return to Practicing"
                                  : "Mark confident"
                              }
                              onClick={() =>
                                void run(() =>
                                  live.current.saveTopicLearning(
                                    topic,
                                    state === "Confident"
                                      ? "Practicing"
                                      : "Confident",
                                  ),
                                )
                              }
                            >
                              <LearningMark topic={topic} />
                            </button>
                          </td>
                          <td>
                            <button
                              disabled={busy}
                              aria-label={
                                "Exam · " +
                                (!exam
                                  ? "New exam"
                                  : included
                                    ? "Remove"
                                    : "Include") +
                                " · " +
                                topic.title
                              }
                              aria-pressed={included}
                              title={
                                !exam
                                  ? "New exam"
                                  : included
                                    ? "Remove from exam"
                                    : "Include in exam"
                              }
                              onClick={() => flag(topic)}
                            >
                              <Flag
                                size={19}
                                className={included ? "flagged" : ""}
                              />
                            </button>
                          </td>
                          <td>
                            <button
                              aria-label={
                                "Revision · " +
                                (due ?? "Not enrolled") +
                                " · " +
                                topic.title
                              }
                              title={due ?? "Not enrolled"}
                              className={days < 0 ? "missed" : ""}
                              onClick={() => show(topic)}
                            >
                              {due ? (days === 0 ? "Today" : days + "d") : "–"}
                            </button>
                          </td>
                        </tr>
                        {!wide && active && (
                          <tr>
                            <td colSpan={6}>{details}</td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
              <div className="inkKey">
                <span>
                  <Check />
                  Covered / confident
                </span>
                <span>
                  <Circle />
                  Unknown / not started
                </span>
                <span>
                  <CircleDashed />
                  Learning
                </span>
                <span>
                  <CircleDot />
                  Practicing
                </span>
                <span>
                  <Flag className="flagged" />
                  In exam
                </span>
                <span>
                  <CircleSlash className="missed" />
                  Missed
                </span>
                {disabled && (
                  <span>
                    <Minus />
                    Class off
                  </span>
                )}
                <span>
                  <Clock3 />
                  Days to revision
                </span>
              </div>
            </>
          ) : (
            <div className="blankChapter">
              <BookOpen size={40} />
              <h2>{subject.title}</h2>
              <p>
                No active topics yet. Start with a topic or preview an editable
                outline.
              </p>
              <button className="secondary" onClick={outline}>
                Load starter outline
              </button>
              <button
                className="primary"
                onClick={() => edit("topic", defaults)}
              >
                Add topic
              </button>
            </div>
          )}
        </section>
        {wide && details}
      </div>
      {history && (
        <StudyDialog
          title={sourceLabels[history.source] + " · " + history.topic.title}
          busy={busy}
          close={() => {
            setHistory(undefined);
            setError("");
          }}
        >
          <p>
            Coverage comes from lesson history. Edit a lesson to correct its
            topics or attendance.
          </p>
          {correction.map((l) => (
            <div className="sf-row" key={l.id}>
              <span>
                {l.date} · {l.attendance} · {l.topicIds.length} topic(s)
              </span>
              <button
                className="secondary"
                onClick={() => {
                  setHistory(undefined);
                  openLesson(l);
                }}
              >
                Edit lesson
              </button>
              {l.topicIds.length === 1 && (
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        "Delete this lesson, including its attendance and catch-up history?",
                      )
                    )
                      void run(async () => {
                        await live.current.removeRecord(l);
                        setHistory(undefined);
                      });
                  }}
                >
                  Delete lesson
                </button>
              )}
            </div>
          ))}
          {feedback}
        </StudyDialog>
      )}
      {preview && (
        <StudyDialog
          title={preview.action}
          busy={busy}
          close={() => {
            setPreview(undefined);
            setError("");
          }}
        >
          <form
            className="sf-form"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              void run(() => apply(preview, data));
            }}
          >
            {preview.action === "Set personal learning" && (
              <label>
                My learning
                <select name="state" defaultValue="Confident">
                  {LEARNING.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </label>
            )}
            {preview.action === "Add to plan" && (
              <div className="sf-fields">
                <label>
                  Date
                  <input
                    name="date"
                    type="date"
                    required
                    defaultValue={today}
                  />
                </label>
                <label>
                  Minutes per topic
                  <input
                    name="minutes"
                    type="number"
                    required
                    min={1}
                    max={1440}
                    defaultValue={30}
                  />
                </label>
                <label>
                  Purpose
                  <select name="purpose">
                    <option>Learning</option>
                    <option>Practicing</option>
                    <option>Revising</option>
                  </select>
                </label>
              </div>
            )}
            {preview.action.endsWith("covered") && (
              <p>
                Record coverage as of {today} with unknown attendance. Existing
                observations stay unchanged.
              </p>
            )}
            {preview.action.includes("exam") && preview.exam && (
              <>
                <b>
                  {preview.exam.title} · {preview.exam.scopeStatus}
                </b>
                {preview.exam.scopeStatus === "unknown" && (
                  <label>
                    Scope certainty
                    <select name="certainty" required defaultValue="">
                      <option value="" disabled>
                        Choose certainty
                      </option>
                      <option value="tentative">Tentative</option>
                      <option value="confirmed">Confirmed</option>
                    </select>
                  </label>
                )}
                {preview.action === "Remove from exam" &&
                  preview.exam.topicIds.every((id) =>
                    preview.rows.some((t) => t.id === id),
                  ) && <p>This clears the scope and returns it to Unknown.</p>}
              </>
            )}
            {preview.bulk && skipped.length > 0 && (
              <details>
                <summary>{skipped.length} skipped</summary>
                <ul className="sf-checklist">
                  {skipped.map((id) => (
                    <li key={id}>{breadcrumb(id, topics) || id}</li>
                  ))}
                </ul>
              </details>
            )}
            <strong>{preview.rows.length} selected · Only these topics</strong>
            <ol className="sf-checklist">
              {preview.rows.map((t) => (
                <li key={t.id}>{breadcrumb(t.id, topics)}</li>
              ))}
            </ol>
            {feedback}
            <footer>
              <button className="primary" disabled={busy}>
                Apply changes
              </button>
            </footer>
          </form>
        </StudyDialog>
      )}
    </div>
  );
}
