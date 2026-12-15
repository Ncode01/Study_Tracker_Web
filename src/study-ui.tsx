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
import {
  breadcrumb,
  orderedTopicIds,
  scopeSelection,
  type TopicIndex,
} from "./al";
import { initialTimer, type TimerConfig } from "./timer";
import { applyActivityLaunchContext } from "./focus-session";
import type { ActivityLaunchContext } from "./rhythm-contracts";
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
    heading = useId();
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
  const { useTimer, topics, user, items, username } = useWorkspace();
  return (config: TimerConfig) => {
    const timer = useTimer.getState();
    if (timer.active || timer.finish || timer.recovered)
      return "Resolve your current session first.";
    const selectedIds = [...new Set(config.topicIds ?? (config.topic ? [config.topic] : []))];
    const leaves = selectedIds.map((id) => topics.byId.get(id));
    const leaf = selectedIds.length === 1 ? leaves[0] : undefined;
    if (!items.some((i) => i.kind === "subject" && i.id === config.subject))
      return "Choose a subject.";
    if (
      selectedIds.some((id, index) => !leaves[index] || leaves[index]!.subject !== config.subject || !topics.leafIds.has(id))
    )
      return "Topic unavailable. Choose another topic or general study.";
    if (
      config.purpose === "Revising" &&
      selectedIds.some((id) => {
        const topic = topics.byId.get(id);
        return !topic?.schedule || dayKey() <= (topic.schedule.lastReviewed ?? topic.schedule.enrolled);
      })
    )
      return "Choose an enrolled topic that has not been reviewed or enrolled today.";
    timer.setConfig({
      ...config,
      topic: selectedIds.length === 1 ? selectedIds[0] : undefined,
      topicIds: selectedIds,
      revisionExpected: leaf?.revisionSeq ?? 0,
      revisionExpectedByTopic: Object.fromEntries(selectedIds.map((id) => [id, topics.byId.get(id)?.revisionSeq ?? 0])),
      goal: profileFor(username) ? config.goal : "",
    });
    timer.start(user.uid);
    return "";
  };
}
export function useFocusLink() {
  const { useTimer, items, username } = useWorkspace();
  const start = useStartFocus();
  const navigate = useNavigate();
  return (selection?: Partial<TimerConfig>) => {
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
      const current = useTimer.getState().config;
      const context: ActivityLaunchContext = {
        track: selection.track ?? current.track,
        subject,
        topicIds: selection.topicIds ?? (selection.topic ? [selection.topic] : []),
        activityType: selection.activityType,
        purpose: selection.purpose,
        taskId: selection.task ?? selection.planId,
        blockId: selection.block,
        recordingId: selection.recordingId,
        paperPracticeId: selection.paperPracticeId,
        paperStage: selection.paperStage,
      };
      useTimer.getState().setConfig({
        ...applyActivityLaunchContext(current, context),
        ...selection,
        subject,
      });
      if (profileFor(username)) {
        const error = selection.subject
          ? start(useTimer.getState().config)
          : "Choose a subject for this study task.";
        void navigate("/timer", { state: { error } });
        return;
      }
    }
    void navigate("/timer");
  };
}
