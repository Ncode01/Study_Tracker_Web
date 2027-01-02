import { InkFeedback } from "./mark-feedback";
import { AtlasSearch } from "./atlas-search";
import { InkRevision } from "./ink-revision";
import { StudyPlanForm } from "./ink-plan";
import { ExamForm } from "./exams";
import { Pencil } from "lucide-react";
import { createPortal } from "react-dom";
import { useLayoutEffect, useSyncExternalStore, useCallback } from "react";
import {
  School,
  Users,
  CheckCheck,
  HelpCircle,
  X,
  Settings2,
} from "lucide-react";
import { InkSelect, InkMenu, InkPopover, options } from "./ink";
import { InkLessons, type LessonPanel } from "./ink-lessons";
import { catchUpChange } from "./lesson-marks";
import {
  StudyRow,
  coverageCommands,
  learningCommands,
  type CoverageCommand,
  type RowAction,
  type CoverageState,
} from "./study-row";
import {
  projection,
  learningChange,
  scopeChange,
  quickChange,
  type Learning,
} from "./marks";
import { recall, remember } from "./pilot";
import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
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
  Minus,
  Plus,
} from "lucide-react";
import {
  breadcrumb,
  coverageForTopic,
  LessonIndex,
  learningOf,
  scopeSelection,
  sources,
  sourceLabels,
  type Source,
} from "./al";
import { LEARNING, type Item } from "./domain";
import { subjectGroup } from "./notebook-data";
import { palette } from "./pilot";
import { StudyDialog, useToday } from "./study-ui";
import { StudiesViews } from "./academic-journey";
import { TopicDetail } from "./topic-detail";
import { useWorkspace } from "./workspace";
import { useLeaveGuard } from "./use-leave-guard";
import {
  chaptersFor,
  isQuick,
  progress,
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
  | "Remove School quick marks"
  | "Remove Class quick marks"
  | "School covered"
  | "Class covered"
  | "Set personal learning"
  | "Include in exam"
  | "Remove from exam"
  | "Add to plan";
const selections = new WeakMap<
  object,
  Map<string, { selected: string[]; skipped: string[]; anchor: string }>
>();
type Preview = {
  action: Action;
  rows: Topic[];
  exam?: Exam;
  bulk: boolean;
};
const marker = (subject: string) =>
  ({ "--pencil": palette[subjectGroup(subject)] }) as CSSProperties;
function useRowAction(action: RowAction) {
  const ref = useRef(action);
  useLayoutEffect(() => {
    ref.current = action;
  });
  return useCallback<RowAction>((...args) => ref.current(...args), []);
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
  const grades = useMemo(
    () =>
      [...new Set(chapters.map((c) => c.grade))].sort().map((grade) => {
        const group = chapters.filter((c) => c.grade === grade);
        return {
          grade,
          percent: progress(group.flatMap((c) => c.leaves)).percent,
          group: group.map((c) => ({
            chapter: c,
            percent: progress(c.leaves).percent,
            term: c.term,
          })),
        };
      }),
    [chapters],
  );
  return (
    <nav aria-label="Chapters" className="chapters">
      {grades.map(({ grade, group, percent }) => {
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
                  .map(({ chapter: c, percent }) => (
                    <button
                      key={c.id}
                      aria-pressed={chapter === c}
                      onClick={() => select(c)}
                    >
                      <span>{c.title}</span>
                      <small>{percent}%</small>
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
  exam: canonicalExam,
  chooseExam,
  openLesson,
  openExam,
  manage,
  outline,
}: Props) {
  const w = useWorkspace();
  const { topics, user, lessons, prefs, edit } = w;
  const { subjects } = w;
  const today = useToday();
  const { marks } = w;
  const ops = useSyncExternalStore(marks.subscribe, marks.snapshot);
  const overlay = useMemo(() => projection(ops), [ops]);
  const exam =
    canonicalExam && (overlay.exams.get(canonicalExam.id) ?? canonicalExam);
  const learning = (t: Topic) => learningOf(overlay.learning.get(t.id) ?? t);
  const [root] = useState(() => document.createElement("div"));
  const side = useRef<HTMLDivElement>(null);
  const inline = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const page = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState(false);
  const [notice, setNotice] = useState<ReactNode>("");
  const [info, setInfo] = useState(false);
  const [bulkState, setBulkState] = useState<Learning>("Confident");
  const [certainty, setCertainty] = useState("");
  const [revision, setRevision] = useState<{
    topic: Topic;
    anchor: HTMLElement | null;
  }>();
  function revise(topic: Topic) {
    setRevision({
      topic,
      anchor:
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null,
    });
  }
  const [examPanel, setExamPanel] = useState<{
    exam: Exam;
    mode: "details" | "scope";
  }>();
  const [enable, setEnable] = useState(false);

  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const key = "studies:" + user.uid;
  const chapters = useMemo(
    () => chaptersFor(subject, topics),
    [subject, topics],
  );
  const chapterKey = key + ":" + subject.id;
  const [initial] = useState(() => ({
    chapter: recall(chapterKey),
    topic: recall(chapterKey + ":topic"),
  }));
  const target =
    params.get("topic") ?? (params.has("chapter") ? null : initial.topic);
  const byLeaf = useMemo(
    () =>
      new Map(chapters.flatMap((c) => c.leaves.map((t) => [t.id, c] as const))),
    [chapters],
  );
  const chapter =
    (target && byLeaf.get(target)) ||
    chapters.find((c) => c.id === (params.get("chapter") ?? initial.chapter)) ||
    chapters[0];
  const rows = chapter?.leaves ?? [];
  const [wide, setWide] = useState(false);

  const [contents, setContents] = useState(false);
  const [query, setQuery] = useState("");
  const prior = selections.get(marks)?.get(subject.id);
  const [selected, setSelected] = useState<string[]>(
    () => prior?.selected ?? [],
  );
  const [skipped, setSkipped] = useState<string[]>(() => prior?.skipped ?? []);
  const [anchor, setAnchor] = useState(prior?.anchor ?? "");
  useEffect(() => {
    const saved = selections.get(marks) ?? new Map();
    saved.set(subject.id, { selected, skipped, anchor });
    selections.set(marks, saved);
  }, [marks, subject.id, selected, skipped, anchor]);
  const [preview, setPreview] = useState<Preview>();
  useLeaveGuard(Boolean(preview));
  const [history, setHistory] = useState<LessonPanel>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<() => Promise<void>>();
  const lock = useRef(false);

  const disabled = prefs.tuitionEnabled[subject.id] === false;
  const selectedIds = useMemo(() => new Set(selected), [selected]);
  const all = topics.under(subject.id);
  const selectedRows = all.filter((t) => selectedIds.has(t.id));

  const count = rows.filter((t) => learning(t) === "Confident").length;
  const atlasScroll = useRef(Number(recall(chapterKey + ":scroll")) || 0);
  const atlasRef = useRef<HTMLElement>(null);
  const searching = !!query.trim();
  useLayoutEffect(() => {
    const el = atlasRef.current;
    if (!el) return;
    el.scrollTop = searching ? 0 : atlasScroll.current;
    if (searching || !el.clientHeight) return;
    const selectedChapter = el.querySelector<HTMLElement>(
      ".chapters [aria-pressed=true]",
    );
    if (!selectedChapter) return;
    const view = el.getBoundingClientRect(),
      row = selectedChapter.getBoundingClientRect();
    if (row.top < view.top + 48 || row.bottom > view.bottom)
      el.scrollTop += row.top - view.top - el.clientHeight / 2;
  }, [searching, chapter?.id, contents]);
  useLayoutEffect(
    () => () => remember(chapterKey + ":scroll", String(atlasScroll.current)),
    [chapterKey],
  );
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        !(e.metaKey || e.ctrlKey) ||
        e.key.toLowerCase() !== "k" ||
        document.querySelector("dialog[open]") ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLInputElement
      )
        return;
      e.preventDefault();
      setContents(true);
      requestAnimationFrame(() =>
        atlasRef.current?.querySelector("input")?.focus(),
      );
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  const scope = new Set(exam?.topicIds);
  const inkLessons = useMemo(() => {
    if (!overlay.lessons.size) return lessons;
    return new LessonIndex([
      ...Array.from(lessons.bySubject.values())
        .flat()
        .filter((l) => !overlay.lessons.has(l.id)),
      ...overlay.lessons.values(),
    ]);
  }, [lessons, overlay.lessons]);
  const coverage = useMemo(
    () =>
      new Map(all.map((t) => [t.id, coverageForTopic(t, inkLessons, prefs)])),
    [topics, subject.id, inkLessons, prefs],
  );
  function observation(t: Topic, source: Source): CoverageState {
    const c = coverage.get(t.id)![source],
      pending = overlay.coverage.get(source + ":" + t.id);
    if (c.status === "not-applicable") return "Tracking off";
    if (c.missed.length) return "Covered · Missed";
    if (c.observations.some((l) => l.caughtUpTopicIds.includes(t.id)))
      return "Covered · Caught up";
    return (
      pending
        ? pending.add || c.observations.some((l) => !isQuick(l))
        : c.status === "covered"
    )
      ? "Covered"
      : "Unknown";
  }
  const cues = (t: Topic) =>
    [
      ...sources.filter(
        (s) =>
          overlay.coverage.has(s + ":" + t.id) ||
          overlay.lessonKeys.has(s + ":" + t.id),
      ),
      overlay.learning.has(t.id) ? "me" : "",
      exam && overlay.flags.has(exam.id + ":" + t.id) ? "exam" : "",
    ]
      .join(" ")
      .trim();
  const defaults = { track: "al-2028", subject: subject.id };
  const selection = selectedRows.length;
  const skippedIds = new Set(skipped);
  const filters = [
    {
      id: "missed",
      label: "missed",
      Icon: CircleSlash,
      rows: rows.filter((t) =>
        sources.some((source) => observation(t, source) === "Covered · Missed"),
      ),
    },
    {
      id: "due",
      label: "reviews due",
      Icon: Clock3,
      rows: rows.filter((t) => t.schedule && t.schedule.due <= today),
    },
    {
      id: "study",
      label: "not confident",
      Icon: CircleDot,
      rows: rows.filter((t) => learning(t) !== "Confident"),
    },
  ];
  const filter = filters.find((f) => f.id === params.get("filter"));
  const shown = filter?.rows ?? rows;
  const current = shown.find((t) => t.id === target);
  const visible = shown.filter((t) => selectedIds.has(t.id)).length;
  const selectedChapter = visible > 0 && visible === shown.length;
  function toggleFilter(id?: string) {
    const next = new URLSearchParams(params);
    setRange(false);
    if (!id || id === filter?.id) next.delete("filter");
    else next.set("filter", id);
    if (chapter) next.set("chapter", chapter.id);
    setParams(next, { replace: true });
  }
  const rangeAvailable =
    anchor && (!filter || shown.some((t) => t.id === anchor));
  const visibleExams = exams.filter((e) => !e.archived);
  const status = exam?.scopeStatus;
  const examLabel =
    exam && status
      ? status[0].toUpperCase() +
        status.slice(1) +
        " · " +
        exam.topicIds.length +
        (exam.topicIds.length === 1 ? " topic" : " topics") +
        " · " +
        (exam.date ?? "Date unknown")
      : "";
  useLayoutEffect(() => {
    const element = page.current!;
    const resize = () => {
      const focus = document.activeElement;
      restoreFocus.current =
        focus instanceof HTMLElement && root.contains(focus) ? focus : null;
      setWide(element.clientWidth >= 1120);
    };
    resize();
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(resize);
    });
    observer.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);
  useLayoutEffect(() => {
    const el = wide ? side.current : inline.current;
    if (!el || el.contains(root)) return;
    const focus = restoreFocus.current ?? document.activeElement;
    if (el.moveBefore && root.isConnected) el.moveBefore(root, null);
    else el.appendChild(root);
    if (focus instanceof HTMLElement && root.contains(focus))
      focus.focus({ preventScroll: true });
  }, [wide, current?.id, root]);
  useEffect(() => {
    remember(key, subject.id);
    if (chapter) remember(chapterKey, chapter.id);
    remember(chapterKey + ":topic", current?.id ?? "");
  }, [chapter, key, subject.id, chapterKey, current?.id]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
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
  useLayoutEffect(() => {
    if (current) side.current?.scrollTo(0, 0);
  }, [current?.id]);
  function openTools(tree = false) {
    const d = document.getElementById("subjectTools") as HTMLDetailsElement;
    d.open = true;
    const target = tree
      ? document.getElementById("treeTools")
      : d.querySelector("summary");
    target?.scrollIntoView({ block: "center" });
    target?.focus();
  }
  function show(topic?: Topic, which = chapter, reset = false) {
    const next = new URLSearchParams(params);
    if (reset) next.delete("filter");
    if (topic) next.set("topic", topic.id);
    else next.delete("topic");
    if (which) next.set("chapter", which.id);
    setParams(next, { flushSync: true });
  }
  function pick(c: Chapter) {
    remember(chapterKey, c.id);
    remember(chapterKey + ":topic", "");
    show(undefined, c, true);
    setContents(false);
    setQuery("");
    const el = document.querySelector(".chapterPage");
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView();
  }
  function choose(t: Topic) {
    setContents(false);
    setQuery("");
    if (t.subject === subject.id) show(t, byLeaf.get(t.id), true);
    else navigate("/syllabus/" + t.subject + "?topic=" + t.id);
  }
  function clear() {
    setAnchor("");
    setSkipped([]);
    setSelected([]);
    setRange(false);
  }
  function select(ids: string[], on = true) {
    const set = new Set(selected);
    const removed = ids.filter((id) => set.has(id));
    const added = new Set(ids);
    setSkipped((prev) =>
      on
        ? prev.filter((id) => !added.has(id))
        : [...new Set([...prev, ...removed])],
    );
    for (const id of ids)
      if (on) set.add(id);
      else set.delete(id);
    if (!set.size) {
      setSkipped([]);
      setAnchor("");
      setRange(false);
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
    setCertainty("");

    setBulkState("Confident");
    if (action === "Add to plan")
      rows = rows.map((t) => overlay.learning.get(t.id) ?? t);
    setPreview({ action, rows, exam, bulk });
  }
  function attempt(fn: () => void) {
    try {
      setError("");
      setRetry(undefined);
      fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  function cover(list: Topic[], source: Source, bulk = false) {
    if (source === "tuition" && disabled) {
      setEnable(true);
      return;
    }
    const fresh = list.filter((t) => observation(t, source) === "Unknown");
    if (fresh.length > 400) throw Error("Select at most 400 uncovered topics.");
    if (!fresh.length) return setNotice("Already covered.");
    marks.enqueue(quickChange(fresh, source, w.allRecords), bulk);
  }
  function hasQuick(t: Topic, source: Source) {
    return (
      overlay.coverage.get(source + ":" + t.id)?.add ??
      coverage.get(t.id)![source].observations.some(isQuick)
    );
  }
  function quick(t: Topic, source: Source) {
    const pending = overlay.coverage.get(source + ":" + t.id);
    if (pending)
      return pending.add
        ? pending.lessons.then((ls) => ls.find((l) => l.topicIds[0] === t.id)!)
        : undefined;
    const record = coverage.get(t.id)![source].observations.find(isQuick);
    return record ? Promise.resolve(record) : undefined;
  }
  function hasHistory(t: Topic, source: Source) {
    return coverage.get(t.id)![source].observations.some((l) => !isQuick(l));
  }
  function caught(t: Topic, source: Source) {
    return coverage
      .get(t.id)!
      [source].observations.some((l) => l.caughtUpTopicIds.includes(t.id));
  }
  function actOnLessons(
    rows: Topic[],
    source: Source,
    command: CoverageCommand,
    bulk = false,
  ) {
    if (source === "tuition" && disabled) {
      setEnable(true);
      return;
    }
    if (command === "cover") return cover(rows, source, bulk);
    if (command === "remove") {
      const pairs = rows.flatMap((t) => {
        const lesson = quick(t, source);
        return lesson ? [{ t, lesson }] : [];
      });
      if (pairs.length)
        marks.enqueue(
          quickChange(
            pairs.map((p) => p.t),
            source,
            [],
            Promise.all(pairs.map((p) => p.lesson)),
          ),
          bulk,
        );
      return;
    }
    const records = new Map<string, Item<"lesson">>(),
      outstanding = new Map<string, string[]>();
    for (const t of rows) {
      const c = coverage.get(t.id)![source];
      c.observations.forEach((l) => records.set(l.id, l));
      for (const l of c.missed)
        outstanding.set(l.id, [...(outstanding.get(l.id) ?? []), t.id]);
    }
    const list = [...records.values()];
    if (!bulk && (command === "catch" || command === "reverse")) {
      const done = command === "catch";
      const choices = list.filter((l) =>
        done ? outstanding.has(l.id) : l.caughtUpTopicIds.includes(rows[0].id),
      );
      if (choices.length === 1) {
        marks.enqueue(catchUpChange(rows, source, choices, done));
        return;
      }
    }
    setHistory({
      mode: command,
      rows,
      source,
      lessons: list,
      outstanding,
      anchor:
        !bulk && document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null,
      hidden: bulk ? selection - visible : 0,
      skipped: bulk ? skipped.length : 0,
    });
  }
  function mark(t: Topic, source: Source) {
    actOnLessons(
      [t],
      source,
      hasHistory(t, source)
        ? "history"
        : hasQuick(t, source)
          ? "remove"
          : "cover",
    );
  }
  function learn(list: Topic[], state: Learning, bulk = false) {
    const changed = list
      .map((t) => overlay.learning.get(t.id) ?? t)
      .filter((t) => learningOf(t) !== state);
    if (changed.length) marks.enqueue(learningChange(changed, state), bulk);
    else setNotice("Already " + state);
  }
  function flags(
    base: Exam,
    list: Topic[],
    add: boolean,
    bulk = false,
    certainty?: Exam["scopeStatus"],
  ) {
    const ids = new Set(base.topicIds);
    const changed = list.filter((t) => ids.has(t.id) !== add);
    if (changed.length)
      marks.enqueue(scopeChange(base, changed, add, topics, certainty), bulk);
    else setNotice("The exam already matches this selection.");
  }
  function flag(topic: Topic) {
    if (!exam) {
      if (visibleExams.length)
        document
          .querySelector<HTMLButtonElement>(".examLine [role=combobox]")
          ?.click();
      else openExam();
      return;
    }
    const include = !scope.has(topic.id);
    if (status === "unknown" || (!include && scope.size === 1))
      startPreview(include ? "Include in exam" : "Remove from exam", [topic]);
    else flags(exam, [topic], include);
  }
  const onRow = useRowAction((topic, action, shift) =>
    attempt(() => {
      if (typeof action === "object")
        return actOnLessons([topic], action.source, action.command);
      switch (action) {
        case "Learning":
        case "Practicing":
        case "Confident":
        case "Not started":
          return learn([topic], action);
        case "school":
        case "tuition":
          mark(topic, action);
          break;
        case "me":
          learn(
            [topic],
            learning(topic) === "Confident" ? "Practicing" : "Confident",
          );
          break;
        case "exam":
          flag(topic);
          break;
        case "open":
          show(current === topic ? undefined : topic);
          if (current !== topic) {
            const panel = root.querySelector<HTMLElement>(".inkDetail");
            panel?.focus({ preventScroll: true });
            if (panel && panel.getBoundingClientRect().top > innerHeight - 180)
              panel.scrollIntoView({ block: "start" });
          }
          break;
        case "review":
          revise(topic);
          break;
        case "select": {
          const ids = (filter ? shown : all).map((t) => t.id),
            a = ids.indexOf(anchor),
            b = ids.indexOf(topic.id);
          select(
            (shift || range) && a >= 0
              ? ids
                  .slice(Math.min(a, b), Math.max(a, b) + 1)
                  .filter((id) => id === topic.id || !skippedIds.has(id))
              : [topic.id],
            (range && a >= 0) || !selectedIds.has(topic.id),
          );
          setRange(false);
          setAnchor(topic.id);
          break;
        }
      }
    }),
  );

  function bulk(action: Action) {
    if (
      selection !== visible ||
      skipped.length ||
      action === "Add to plan" ||
      action === "Remove from exam" ||
      (action.includes("exam") && status === "unknown")
    )
      return startPreview(action, selectedRows, true);
    if (action === "School covered" || action === "Class covered")
      cover(
        selectedRows,
        action === "School covered" ? "school" : "tuition",
        true,
      );
    if (action === "Include in exam" && exam)
      flags(exam, selectedRows, true, true);
  }
  function bulkCoverage(source: Source, command: CoverageCommand) {
    if (command === "cover")
      return bulk(source === "school" ? "School covered" : "Class covered");
    if (command === "remove")
      return startPreview(
        source === "school"
          ? "Remove School quick marks"
          : "Remove Class quick marks",
        selectedRows,
        true,
      );
    actOnLessons(selectedRows, source, command, true);
  }
  function previewCount(p: Preview) {
    const source = p.action.includes("School") ? "school" : "tuition";
    return p.rows.filter((t) => {
      if (!coverage.has(t.id)) return false;
      if (p.action === "Set personal learning")
        return learning(t) !== bulkState;
      if (p.action.endsWith("quick marks")) return hasQuick(t, source);
      if (p.action.endsWith("covered"))
        return observation(t, source) === "Unknown";
      if (p.action.includes("exam"))
        return (
          p.exam?.topicIds.includes(t.id) !== (p.action === "Include in exam")
        );
      return true;
    }).length;
  }
  async function apply(p: Preview) {
    const list = p.rows;
    if (list.some((t) => !topics.leafIds.has(t.id)))
      throw Error("Check your topic selection again.");
    switch (p.action) {
      case "Remove School quick marks":
      case "Remove Class quick marks":
        actOnLessons(
          list,
          p.action.includes("School") ? "school" : "tuition",
          "remove",
          true,
        );
        break;
      case "School covered":
      case "Class covered":
        cover(list, p.action === "School covered" ? "school" : "tuition", true);
        break;
      case "Set personal learning":
        learn(list, bulkState, true);
        break;
      case "Include in exam":
      case "Remove from exam":
        if (!p.exam) throw Error("Select an exam first.");
        if (p.exam.scopeStatus === "unknown" && !certainty)
          throw Error("Choose scope certainty first.");
        flags(
          p.exam,
          list,
          p.action === "Include in exam",
          p.bulk,
          certainty as Exam["scopeStatus"],
        );
        break;
    }
    setPreview(undefined);
  }
  const details = current && (
    <TopicDetail
      key={current.id}
      topic={current}
      close={() => {
        show();
        document
          .getElementById("row-" + current.id)
          ?.querySelector<HTMLButtonElement>(".topicCell button")
          ?.focus();
      }}
      notebook={{
        state: learning(current),
        exam: exam
          ? status === "unknown"
            ? "Scope unknown"
            : scope.has(current.id)
              ? "Included"
              : "Outside scope"
          : "No exam selected",
        school: observation(current, "school"),
        tuition: observation(current, "tuition"),
        planTopic: overlay.learning.get(current.id) ?? current,
        revision: () => revise(current),
        coverage: coverage.get(current.id)!,
        catchUp: (source, lesson) =>
          attempt(() => {
            if (source === "tuition" && disabled) return setEnable(true);
            if (lesson)
              marks.enqueue(catchUpChange([current], source, [lesson], false));
            else actOnLessons([current], source, "catch");
          }),
        change: (state) => attempt(() => learn([current], state)),
        through: () =>
          select(
            scopeSelection(
              {
                subject: subject.id,
                throughId: current.id,
                selectedIds: filter ? shown.map((t) => t.id) : undefined,
                excludedIds: skipped.filter(
                  (id) => id !== current.id && topics.leafIds.has(id),
                ),
              },
              topics,
            ),
          ),
        lesson: (source) =>
          attempt(() => actOnLessons([current], source, "history")),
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
  ) : null;
  return (
    <div ref={page} className="studies" style={marker(subject.id)}>
      {!preview && !history && !enable && (
        <InkFeedback>
          {feedback ??
            (notice && (
              <div role="status" className="inkFeedback">
                {notice}
              </div>
            ))}
        </InkFeedback>
      )}
      <header className="studyTitle">
        <div>
          <h1>My Studies</h1>
          <em>A/L 2028 · {subject.title}</em>
        </div>
        <StudySketch />
      </header>
      <StudiesViews subject={subject.id} />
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
        onClick={() => {
          setContents(!contents);
          if (!contents)
            requestAnimationFrame(() =>
              page.current?.querySelector("input")?.focus(),
            );
        }}
      >
        <List size={18} />
        Contents & search
        <ChevronDown size={16} />
      </button>
      <div className={"studyPages" + (!wide || !current ? " noSide" : "")}>
        <aside
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              if (query) setQuery("");
              else {
                setContents(false);
                page.current
                  ?.querySelector<HTMLButtonElement>(".atlasToggle")
                  ?.focus();
              }
            }
          }}
          ref={atlasRef}
          onScroll={(e) => {
            if (!searching && e.currentTarget.clientHeight)
              atlasScroll.current = e.currentTarget.scrollTop;
          }}
          id="atlas"
          className={"atlas" + (contents ? " expanded" : "")}
        >
          <h2>
            <BookOpen size={20} />
            Curriculum Atlas
          </h2>
          <AtlasSearch
            query={query}
            change={setQuery}
            open={(result) => {
              if (result.topic) choose(result.topic);
              else if (result.subject === subject.id) pick(result.chapter);
              else
                navigate(
                  "/syllabus/" +
                    result.subject +
                    "?chapter=" +
                    result.chapter.id,
                );
              requestAnimationFrame(() => {
                if (result.topic)
                  document
                    .getElementById("row-" + result.topic.id)
                    ?.querySelector<HTMLButtonElement>(".topicCell button")
                    ?.focus({ preventScroll: true });
                else
                  document
                    .querySelector<HTMLElement>(".chapterTitle h2")
                    ?.focus();
              });
            }}
          />
          <div hidden={!!query.trim()}>
            <Atlas chapters={chapters} chapter={chapter} select={pick} />
          </div>
          {chapter && (
            <button
              className="addLine"
              onClick={() =>
                edit("topic", {
                  ...defaults,
                  parent:
                    chapter?.branch?.id ??
                    (chapter && chapter.id !== subject.id
                      ? chapter.id
                      : undefined),
                })
              }
            >
              <Plus size={16} />
              Add topic
            </button>
          )}
          <button className="addLine" onClick={() => openTools(true)}>
            <Settings2 size={16} /> Curriculum tools
          </button>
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
                  <h2 tabIndex={-1}>{chapter.title}</h2>
                </div>
                <InkMenu
                  label="Chapter tools"
                  commands={[
                    {
                      label: "Add topic",
                      run: () =>
                        edit("topic", {
                          ...defaults,
                          parent:
                            chapter.branch?.id ??
                            (chapter.id !== subject.id
                              ? chapter.id
                              : undefined),
                        }),
                    },
                    ...(chapter.branch
                      ? [
                          {
                            label: "Edit chapter",
                            run: () => manage(chapter.branch!.id),
                          },
                        ]
                      : []),
                    {
                      label: "Curriculum information",
                      run: () => setInfo(true),
                    },
                    ...(disabled
                      ? [
                          {
                            label: "Enable Class tracking",
                            run: () => setEnable(true),
                          },
                        ]
                      : []),
                    { label: "New exam", run: () => openExam() },
                    {
                      label: "History, curriculum & archives",
                      run: () => openTools(),
                    },
                    { label: "Import or export", run: () => openTools(true) },
                  ]}
                >
                  <Settings2 size={18} /> Tools
                </InkMenu>
              </div>
              <div
                className="chapterMeta"
                aria-busy={rows.some((t) => !!cues(t))}
              >
                <div
                  className="learningSquares"
                  aria-label={count + " of " + rows.length + " confident"}
                  role="img"
                >
                  {rows.length <= 18 ? (
                    rows.map((t) => (
                      <i
                        key={t.id}
                        data-level={learning(t)}
                        title={t.title + " · " + learning(t)}
                      />
                    ))
                  ) : (
                    <progress value={count} max={rows.length} />
                  )}
                </div>
                <div className="counts">
                  <span>
                    <School />
                    School{" "}
                    <b>
                      {
                        rows.filter((t) =>
                          observation(t, "school").startsWith("Covered"),
                        ).length
                      }{" "}
                      / {rows.length}
                    </b>
                  </span>
                  <span>
                    <Users />
                    Class{" "}
                    <b>
                      {disabled
                        ? "Off"
                        : rows.filter((t) =>
                            observation(t, "tuition").startsWith("Covered"),
                          ).length +
                          " / " +
                          rows.length}
                    </b>
                  </span>
                  <span>
                    <Check />
                    Confident{" "}
                    <b>
                      {count} / {rows.length}
                    </b>
                  </span>
                  <span>
                    <Flag className="flagged" />
                    Exam{" "}
                    <b>
                      {!exam || status === "unknown"
                        ? "Unknown"
                        : rows.filter((t) => scope.has(t.id)).length +
                          " / " +
                          rows.length}
                    </b>
                  </span>
                </div>
              </div>
              <div
                className="chapterActions"
                role="group"
                aria-label="Chapter filters"
              >
                {filters.map(({ id, label, Icon, rows }) => (
                  <button
                    key={id}
                    aria-pressed={filter?.id === id}
                    onClick={() => toggleFilter(id)}
                  >
                    <Icon size={15} />
                    {rows.length}{" "}
                    {id === "due" && rows.length === 1 ? "review due" : label}
                  </button>
                ))}
                {!!filter && (
                  <button onClick={() => toggleFilter()}>
                    <X size={15} /> All topics
                  </button>
                )}
                <button onClick={() => openLesson()}>
                  <BookOpen size={15} /> Update coverage
                </button>
              </div>
              <div className="examLine">
                {visibleExams.length ? (
                  <InkSelect
                    label="Selected exam"
                    value={exam?.id ?? ""}
                    onValue={chooseExam}
                    items={[
                      { value: "", label: "Next upcoming exam" },
                      ...visibleExams.map((e) => ({
                        value: e.id,
                        label:
                          e.title +
                          " · " +
                          e.scopeStatus +
                          " · " +
                          (e.date ?? "Date unknown"),
                      })),
                    ]}
                    display={
                      <>
                        <FileText size={18} />
                        <span className="examName" title={exam?.title}>
                          <b>{exam?.title ?? "Select an exam"}</b>
                          {examLabel && <small>{examLabel}</small>}
                        </span>
                      </>
                    }
                  />
                ) : (
                  <button className="secondary" onClick={() => openExam()}>
                    <FileText size={18} />
                    Exam scope
                  </button>
                )}
                {exam && (
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Edit exam scope"
                    title="Edit exam scope"
                    onClick={() => openExam(canonicalExam)}
                  >
                    <Pencil size={17} />
                  </button>
                )}
                <InkMenu
                  label="Examination actions"
                  commands={[
                    ...(exam
                      ? [
                          {
                            label:
                              "Show included topics (" +
                              exam.topicIds.length +
                              ")",
                            run: () => setExamPanel({ exam, mode: "scope" }),
                          },
                          {
                            label: "Edit exam details",
                            run: () => setExamPanel({ exam, mode: "details" }),
                          },
                        ]
                      : []),
                    { label: "Create examination", run: () => openExam() },
                    {
                      label: "Exam history",
                      run: () => {
                        openTools();
                        const history = document.getElementById("examHistory");
                        history?.scrollIntoView({ block: "start" });
                        history?.focus();
                      },
                    },
                    ...(exam
                      ? [
                          {
                            label: "Archive examination",
                            run: () => {
                              if (
                                confirm(
                                  "Archive " +
                                    exam.title +
                                    " and keep its scope in exam history?",
                                )
                              )
                                void run(async () => {
                                  await w.saveExam(
                                    { ...exam, archived: true },
                                    exam,
                                  );
                                  chooseExam("");
                                });
                            },
                          },
                        ]
                      : []),
                  ]}
                />
              </div>
              {selection > 0 && (
                <div
                  className="inkSelection"
                  role="group"
                  aria-label="Selected topics"
                >
                  <InkPopover
                    label={
                      selection +
                      " selected" +
                      (selection > visible
                        ? " · " + (selection - visible) + " hidden"
                        : "")
                    }
                  >
                    {(dismiss) => (
                      <>
                        <b>
                          {visible} visible · {selection - visible} hidden
                        </b>
                        <ol>
                          {selectedRows.map((t) => (
                            <li className="reviewSelection" key={t.id}>
                              <span>{breadcrumb(t.id, topics)}</span>
                              <button
                                type="button"
                                aria-label={"Exclude " + t.title}
                                onClick={() => {
                                  if (selection === 1) dismiss();
                                  select([t.id], false);
                                }}
                              >
                                <X size={16} />
                              </button>
                            </li>
                          ))}
                        </ol>
                        {skipped.length > 0 && (
                          <p>
                            Excluded ·{" "}
                            {skipped
                              .map((id) => breadcrumb(id, topics))
                              .join(", ")}
                          </p>
                        )}
                      </>
                    )}
                  </InkPopover>
                  {rangeAvailable && (
                    <button
                      aria-pressed={range}
                      onClick={() => setRange(!range)}
                    >
                      {range ? "Choose end checkbox" : "Select range"}
                    </button>
                  )}

                  {sources.map((source) => (
                    <InkMenu
                      key={source}
                      label={sourceLabels[source] + " actions"}
                      commands={
                        source === "tuition" && disabled
                          ? [
                              {
                                label: "Enable Class tracking",
                                run: () => setEnable(true),
                              },
                            ]
                          : coverageCommands(
                              (command) =>
                                attempt(() => bulkCoverage(source, command)),
                              {
                                bulk: true,
                                unknown: selectedRows.some(
                                  (t) => observation(t, source) === "Unknown",
                                ),
                                quick: selectedRows.some((t) =>
                                  hasQuick(t, source),
                                ),
                                missed: selectedRows.some(
                                  (t) =>
                                    coverage.get(t.id)![source].missed.length >
                                    0,
                                ),
                                caught: selectedRows.some((t) =>
                                  caught(t, source),
                                ),
                              },
                            )
                      }
                    >
                      {sourceLabels[source]} <ChevronDown size={15} />
                    </InkMenu>
                  ))}
                  <InkMenu
                    label="Set personal learning"
                    commands={learningCommands((state) =>
                      attempt(() => {
                        if (selection !== visible || skipped.length) {
                          startPreview(
                            "Set personal learning",
                            selectedRows,
                            true,
                          );
                          setBulkState(state);
                        } else learn(selectedRows, state, true);
                      }),
                    )}
                  >
                    Me <ChevronDown size={15} />
                  </InkMenu>
                  {exam ? (
                    <InkMenu
                      label="Exam actions"
                      commands={[
                        {
                          label: "Include in exam",
                          run: () => attempt(() => bulk("Include in exam")),
                        },
                        {
                          label: "Remove from exam",
                          run: () => attempt(() => bulk("Remove from exam")),
                        },
                      ]}
                    >
                      Exam <ChevronDown size={15} />
                    </InkMenu>
                  ) : (
                    <button disabled title="Choose an exam first">
                      Exam
                    </button>
                  )}
                  <button
                    aria-label="Add to plan"
                    onClick={() => bulk("Add to plan")}
                  >
                    Plan
                  </button>
                  <button aria-label="Clear selection" onClick={clear}>
                    <X size={18} />
                  </button>
                </div>
              )}

              <table className="inkTable">
                <thead>
                  <tr>
                    <th>
                      <label>
                        <input
                          type="checkbox"
                          disabled={!shown.length}
                          aria-label={
                            filter ? "Select visible topics" : "Select chapter"
                          }
                          ref={(el) => {
                            if (el)
                              el.indeterminate = !!visible && !selectedChapter;
                          }}
                          checked={selectedChapter}
                          onChange={() =>
                            select(
                              shown.map((t) => t.id),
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
                  {shown.map((topic) => {
                    const active = current === topic;
                    const section = topics.breadcrumb(topic.id).slice(0, -1);
                    const context = chapter.branch
                      ? section
                          .slice(
                            1 + section.findIndex((t) => t.id === chapter.id),
                          )
                          .map((t) => t.title)
                          .join(" / ")
                      : "";
                    return (
                      <Fragment key={topic.id}>
                        <StudyRow
                          topic={topic}
                          active={active}
                          checked={selectedIds.has(topic.id)}
                          context={context}
                          state={learning(topic)}
                          included={exam ? scope.has(topic.id) : undefined}
                          today={today}
                          school={observation(topic, "school")}
                          tuition={observation(topic, "tuition")}
                          quick={sources
                            .filter((s) => hasQuick(topic, s))
                            .join(" ")}
                          caught={sources
                            .filter((s) => caught(topic, s))
                            .join(" ")}
                          historical={sources
                            .filter((s) => hasHistory(topic, s))
                            .join(" ")}
                          pending={cues(topic)}
                          action={onRow}
                        />
                        {active && (
                          <tr className="inlineDetail" hidden={wide}>
                            <td colSpan={6}>
                              <div ref={inline} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
              {!shown.length && (
                <p role="status" className="emptyInk">
                  No topics match this filter.{" "}
                  <button onClick={() => toggleFilter()}>
                    Show all topics
                  </button>
                </p>
              )}
              <div className="inkKey">
                <span>
                  <HelpCircle />
                  Unknown coverage
                </span>
                <span>
                  <CheckCheck />
                  Caught up
                </span>
                <span>
                  <Check />
                  Covered / confident
                </span>
                <span>
                  <Circle />
                  Not started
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
        {current && <div hidden={!wide} className="sideDetail" ref={side} />}
        {details && createPortal(details, root)}
      </div>
      {info && chapter && (
        <StudyDialog title={chapter.title} close={() => setInfo(false)}>
          <div className="lessonInk">
            <strong>
              {[subject.title, chapter.grade, chapter.term]
                .filter(Boolean)
                .join(" · ")}
            </strong>
            <p>
              {count} of {rows.length} topics confident
            </p>
            {chapter.branch?.description && <p>{chapter.branch.description}</p>}
            {chapter.branch?.reference && (
              <a
                target="_blank"
                rel="noreferrer"
                href={chapter.branch.reference}
              >
                Chapter reference ↗
              </a>
            )}
            {rows
              .filter((t) => t.reference)
              .map((t) => (
                <a
                  key={t.id}
                  target="_blank"
                  rel="noreferrer"
                  href={t.reference}
                >
                  {t.title} ↗
                </a>
              ))}
            <button
              className="secondary"
              onClick={() => {
                setInfo(false);
                openTools(true);
              }}
            >
              Curriculum tools
            </button>
          </div>
        </StudyDialog>
      )}
      {revision && (
        <InkRevision
          {...revision}
          close={(message) => {
            setRevision(undefined);
            if (message) setNotice(message);
          }}
        />
      )}
      {examPanel &&
        (examPanel.mode === "details" ? (
          <ExamForm
            subject={subject}
            exam={examPanel.exam}
            metadataOnly
            saved={chooseExam}
            close={() => setExamPanel(undefined)}
          />
        ) : (
          <StudyDialog
            title={examPanel.exam.title}
            close={() => setExamPanel(undefined)}
          >
            <p>
              {examPanel.exam.topicIds.length} included topics ·{" "}
              {examPanel.exam.scopeStatus}
            </p>
            <ol className="sf-checklist">
              {examPanel.exam.topicIds.map((id) => {
                const t = topics.byId.get(id);
                return (
                  <li key={id}>
                    {t && topics.leafIds.has(id) ? (
                      <button
                        className="secondary"
                        onClick={() => {
                          setExamPanel(undefined);
                          choose(t);
                        }}
                      >
                        {breadcrumb(id, topics)}
                      </button>
                    ) : (
                      (t?.title ?? id) + " · unavailable"
                    )}
                  </li>
                );
              })}
            </ol>
          </StudyDialog>
        ))}
      {enable && (
        <StudyDialog
          title="Enable Class tracking?"
          busy={busy}
          close={() => setEnable(false)}
        >
          <p>
            Track Class coverage for {subject.title}. This won’t record
            attendance.
          </p>
          <footer>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => setEnable(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await w.savePreferences({
                    ...prefs,
                    tuitionEnabled: {
                      ...prefs.tuitionEnabled,
                      [subject.id]: true,
                    },
                  });
                  setEnable(false);
                })
              }
            >
              Enable Class tracking
            </button>
          </footer>
          {feedback}
        </StudyDialog>
      )}
      {history && (
        <InkLessons panel={history} close={() => setHistory(undefined)} />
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
          {preview.action === "Add to plan" ? (
            <div className="sf-stack">
              <details>
                <summary>
                  {preview.rows.length} selected · {selection - visible} hidden
                  · {skipped.length} skipped
                </summary>
                <ol className="sf-checklist">
                  {preview.rows.map((t) => (
                    <li key={t.id}>{breadcrumb(t.id, topics)}</li>
                  ))}
                </ol>
              </details>
              <StudyPlanForm
                bulk
                rows={preview.rows}
                initial={
                  preview.rows.every((t) =>
                    ["Practicing", "Confident"].includes(learningOf(t)),
                  )
                    ? "Practicing"
                    : "Learning"
                }
                completed={(task) => {
                  setNotice(
                    <>
                      {preview.rows.length} added · {task.date}{" "}
                      <Link to={"/planner?task=" + task.id}>View Planner</Link>
                    </>,
                  );
                  clear();
                  setPreview(undefined);
                }}
              />
              <footer>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setPreview(undefined);
                    setError("");
                  }}
                >
                  Cancel
                </button>
              </footer>
            </div>
          ) : (
            <form
              className="sf-form"
              onSubmit={(e) => {
                e.preventDefault();
                void run(() => apply(preview));
              }}
            >
              {preview.action === "Set personal learning" && (
                <label>
                  My learning
                  <InkSelect
                    label="My learning"
                    items={options(LEARNING)}
                    value={bulkState}
                    onValue={(v) => setBulkState(v as Learning)}
                  />
                </label>
              )}
              {preview.action.endsWith("covered") && (
                <p>
                  Record coverage as of {today} with unknown attendance.
                  Existing observations stay unchanged.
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
                      <InkSelect
                        label="Scope certainty"
                        required
                        value={certainty}
                        onValue={setCertainty}
                        items={[
                          {
                            value: "",
                            label: "Choose certainty",
                            disabled: true,
                          },
                          { value: "tentative", label: "Tentative" },
                          { value: "confirmed", label: "Confirmed" },
                        ]}
                      />
                    </label>
                  )}
                  {preview.action === "Remove from exam" &&
                    preview.exam.topicIds.every((id) =>
                      preview.rows.some((t) => t.id === id),
                    ) && (
                      <p>This clears the scope and returns it to Unknown.</p>
                    )}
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

              {preview.action.endsWith("quick marks") && (
                <p>
                  Remove quick observations only. Recorded lessons and
                  attendance stay unchanged.
                </p>
              )}
              {preview.bulk && (
                <p>
                  {previewCount(preview)} to change ·{" "}
                  {preview.rows.length - previewCount(preview)} already set or
                  ineligible · {selection - visible} hidden
                </p>
              )}
              <details>
                <summary>
                  {preview.rows.length} selected · Only these topics
                </summary>
                <ol className="sf-checklist">
                  {preview.rows.map((t) => (
                    <li key={t.id}>{breadcrumb(t.id, topics)}</li>
                  ))}
                </ol>
              </details>
              {feedback}
              <footer>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    setPreview(undefined);
                    setError("");
                  }}
                >
                  Cancel
                </button>
                <button className="primary" disabled={busy}>
                  Apply changes
                </button>
              </footer>
            </form>
          )}
        </StudyDialog>
      )}
    </div>
  );
}
