import { TopicList } from "./topic-picker";
import { profileFor } from "./pilot";
import {
  useLayoutEffect,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router-dom";
import { dayKey } from "./calculations";
import { isTemporarySubjectId, revisionCycleOf } from "./domain";
import { focusWorkProblem } from "./focus-finish";
import {
  breadcrumb,
  orderedTopicIds,
  scopeSelection,
  type TopicIndex,
} from "./al";
import { initialTimer, type TimerConfig } from "./timer";
import { useWorkspace } from "./workspace";

export function useToday() {
  const [today, setToday] = useState(dayKey);
  useEffect(() => {
    const update = () => setToday(dayKey());
    const timer = window.setInterval(update, 60000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return today;
}
export function StudyDialog({
  title,
  children,
  close,
  busy = false,
  anchor,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  busy?: boolean;
  anchor?: HTMLElement | null;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    pointerDownBackdrop = useRef(false),
    heading = useId();
  const backdropHit = (
    clientX: number,
    clientY: number,
    dialog: HTMLDialogElement,
  ) => {
    const rect = dialog.getBoundingClientRect();
    return !(
      rect.top <= clientY &&
      clientY <= rect.top + rect.height &&
      rect.left <= clientX &&
      clientX <= rect.left + rect.width
    );
  };
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    if (!dialog || !anchor) return () => dialog?.close();
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const x =
        r.right + 8 + dialog.offsetWidth < innerWidth
          ? r.right + 8
          : r.left - dialog.offsetWidth - 8;
      dialog.style.left =
        Math.max(12, Math.min(x, innerWidth - dialog.offsetWidth - 12)) + "px";
      dialog.style.top =
        Math.max(10, Math.min(r.top, innerHeight - dialog.offsetHeight - 12)) +
        "px";
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(dialog);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={"dialog sf-dialog" + (anchor ? " inkLessonSheet" : "")}
      aria-labelledby={heading}
      {...({ closedby: busy ? "none" : "any" } as Record<string, string>)}
      onPointerDown={(event) => {
        if (busy || "closedBy" in HTMLDialogElement.prototype) {
          pointerDownBackdrop.current = false;
          return;
        }
        pointerDownBackdrop.current =
          event.target === event.currentTarget &&
          backdropHit(event.clientX, event.clientY, event.currentTarget);
      }}
      onClick={(event) => {
        if (busy || "closedBy" in HTMLDialogElement.prototype) return;
        const wasBackdrop = pointerDownBackdrop.current;
        pointerDownBackdrop.current = false;
        if (
          wasBackdrop &&
          event.target === event.currentTarget &&
          backdropHit(event.clientX, event.clientY, event.currentTarget)
        ) {
          close();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <h2 id={heading}>{title}</h2>
        <button
          type="button"
          className="secondary"
          onClick={close}
          disabled={busy}
        >
          Close
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function TopicPicker({
  subject,
  topics,
  selected,
  setSelected,
}: {
  subject: string;
  topics: TopicIndex;
  selected: string[];
  setSelected: (ids: string[]) => void;
}) {
  if (profileFor(useWorkspace().username))
    return (
      <TopicList
        subject={subject}
        topics={topics}
        selection={{ selected, setSelected }}
      />
    );
  return <LegacyPicker {...{ subject, topics, selected, setSelected }} />;
}
function LegacyPicker({
  subject,
  topics,
  selected,
  setSelected,
}: Parameters<typeof TopicPicker>[0]) {
  const [root, setRoot] = useState(""),
    [cutoff, setCutoff] = useState("");
  const leaves = topics.under(root || subject);
  const branches = [...topics.byId.values()].filter(
    (topic) =>
      topic.subject === subject &&
      !topic.archived &&
      topics.children.has(topic.id) &&
      topics.under(topic.id).length > 0,
  );
  const checked = new Set(selected);
  const apply = (ids: string[]) =>
    setSelected(orderedTopicIds(subject, topics, [...selected, ...ids]));
  return (
    <fieldset className="sf-picker">
      <legend>Topics</legend>
      <div className="actions">
        <label>
          Chapter
          <select
            value={root}
            onChange={(event) => {
              setRoot(event.target.value);
              setCutoff("");
            }}
          >
            <option value="">All chapters</option>
            {branches.map((topic) => (
              <option value={topic.id} key={topic.id}>
                {topic.title}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="secondary"
          onClick={() => apply(leaves.map((topic) => topic.id))}
          disabled={!leaves.length}
        >
          Select chapter
        </button>
        <label>
          Through topic
          <select
            value={cutoff}
            onChange={(event) => setCutoff(event.target.value)}
          >
            <option value="">Choose a topic</option>
            {leaves.map((topic) => (
              <option key={topic.id} value={topic.id}>
                {topic.title}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="secondary"
          disabled={!cutoff}
          onClick={() =>
            apply(
              scopeSelection(
                { subject, rootId: root || undefined, throughId: cutoff },
                topics,
              ),
            )
          }
        >
          Mark up to here
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => setSelected([])}
        >
          Clear selection
        </button>
      </div>
      <div className="sf-checklist">
        {leaves.map((topic) => (
          <label key={topic.id}>
            <input
              type="checkbox"
              checked={checked.has(topic.id)}
              onChange={(event) =>
                event.target.checked
                  ? apply([topic.id])
                  : setSelected(selected.filter((id) => id !== topic.id))
              }
            />
            {breadcrumb(topic.id, topics)}
          </label>
        ))}
        {selected
          .filter((id) => !topics.leafIds.has(id))
          .map((id) => (
            <label key={id}>
              <input
                type="checkbox"
                checked
                onChange={() =>
                  setSelected(selected.filter((value) => value !== id))
                }
              />
              {topics.byId.get(id)?.title ?? id} (archived or unavailable)
            </label>
          ))}
        {!leaves.length && !selected.length && (
          <p>No selectable topics. Add a topic to the syllabus first.</p>
        )}
      </div>
      <details>
        <summary>{selected.length} selected · Preview</summary>
        <ul>
          {selected.map((id) => (
            <li key={id}>{breadcrumb(id, topics) || id}</li>
          ))}
        </ul>
      </details>
    </fieldset>
  );
}
export function useStartFocus() {
  const { useTimer, topics, user, items, username, pushLiveTimer } = useWorkspace();
  return (config: TimerConfig) => {
    const timer = useTimer.getState();
    if (!timer.timerWritable)
      return "Timer is controlled in another tab. Close or sign out of that tab, then retry timer control.";
    if (timer.active || timer.finish || timer.recovered)
      return "Resolve your current session first.";
    const leaf = config.topic ? topics.byId.get(config.topic) : undefined;
    const workProblem = focusWorkProblem(config, items);
    if (workProblem) return workProblem;
    if (!items.some((i) => i.kind === "subject" && i.id === config.subject))
      return "Choose a subject.";
    if (
      config.topic &&
      (!leaf ||
        leaf.subject !== config.subject ||
        !topics.leafIds.has(config.topic))
    )
      return "Topic unavailable. Choose another topic or general study.";
    if (
      config.purpose === "Revising" &&
      (!leaf?.schedule ||
        (config.reviewCycle !== undefined && config.reviewCycle !== revisionCycleOf(leaf)) ||
        dayKey() <= (leaf.schedule.lastReviewed ?? leaf.schedule.enrolled))
    )
      return "Choose an enrolled topic that has not been reviewed or enrolled today.";
    timer.setConfig({
      ...config,
      track: "al-2028",
      mode: config.mode ?? "Stopwatch",
      revisionExpected: leaf?.revisionSeq ?? 0,
      reviewCycle: config.purpose === "Revising" && leaf ? revisionCycleOf(leaf) : undefined,
      goal: profileFor(username) ? config.goal : "",
    });
    timer.start(user.uid);
    pushLiveTimer();
    return "";
  };
}
export function useFocusLink() {
  const { useTimer, items, username } = useWorkspace();
  const start = useStartFocus();
  const navigate = useNavigate();
  return (selection?: Partial<TimerConfig>) => {
    if (!useTimer.getState().timerWritable) {
      void navigate("/timer");
      return;
    }
    if (
      selection &&
      !useTimer.getState().active &&
      !useTimer.getState().finish
    ) {
      const subject =
        selection.subject ??
        items.find(
          (item) => item.kind === "subject" && item.id === initialTimer.subject,
        )?.id ??
        initialTimer.subject;
      useTimer.getState().setConfig({
        ...initialTimer,
        topic: undefined,
        task: undefined,
        block: undefined,
        planId: undefined,
        work: undefined,
        reviewCycle: undefined,
        purpose:
          selection.subject && isTemporarySubjectId(selection.subject)
            ? undefined
            : "Learning",
        ...selection,
        subject,
      });
      if (profileFor(username)) {
        if (!selection.subject) {
          void navigate("/timer", { state: { openSubjectPicker: true } });
          return;
        }
        const error = start(useTimer.getState().config);
        void navigate("/timer", { state: { error } });
        return;
      }
    }
    void navigate("/timer");
  };
}
