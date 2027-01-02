import { InkSelect, options } from "./ink";
import { useRef, useEffect, useMemo, useState, type ReactNode } from "react";
import { orderedTopicIds, type TopicIndex } from "./al";
import { projectTopics, visibleTopics, type Leaf } from "./syllabus-view";
type Props = { subject: string; topics: TopicIndex };
export type Selection = {
  selected: string[];
  setSelected: (v: string[]) => void;
};
export function TopicList({
  subject,
  topics,
  selection,
  render,
  tools,
  filter,
  reset,
  chapterTools,
  heading,
  onPick,
}: Props & {
  selection?: Selection;
  render?: (r: Leaf) => ReactNode;
  tools?: ReactNode;
  filter?: (r: Leaf) => boolean;
  reset?: () => void;
  chapterTools?: (id: string) => ReactNode;
  heading?: ReactNode;
  onPick?: (id: string) => void;
}) {
  const rows = useMemo(() => projectTopics(topics, subject), [topics, subject]);
  const [grade, setGrade] = useState(""),
    [term, setTerm] = useState(""),
    [query, setQuery] = useState(""),
    [only, setOnly] = useState(false),
    [expanded, setExpanded] = useState<string[]>([]),
    [range, setRange] = useState(false),
    [anchor, setAnchor] = useState("");
  const checked = useMemo(
    () => new Set(selection?.selected),
    [selection?.selected],
  );
  const selecting = !!selection;
  useEffect(() => {
    if (!selecting) {
      setOnly(false);
      setAnchor("");
      setRange(false);
    }
  }, [selecting]);
  const preview = selecting && only;
  const searching = !!query.trim() && !preview;
  const { groups, ids, total } = useMemo(
    () =>
      visibleTopics(
        rows,
        preview ? "" : grade,
        preview ? "" : term,
        preview ? "" : query,
        (r) => (preview ? checked.has(r.topic.id) : !filter || filter(r)),
      ),
    [rows, grade, term, query, preview, checked, filter],
  );
  function change(values: string[], add: boolean) {
    const next = new Set(checked);
    for (const id of values)
      if (add) next.add(id);
      else next.delete(id);
    selection?.setSelected(orderedTopicIds(subject, topics, [...next]));
  }
  function clear() {
    setGrade("");
    setTerm("");
    setQuery("");
    setOnly(false);
    setAnchor("");
    setRange(false);
    reset?.();
  }
  return (
    <div className="topicBook">
      <div className="bookFilters">
        <input
          type="search"
          aria-label="Search topics"
          placeholder="Search topics & chapters…"
          value={query}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (searching && ids.length === 1 && !selection) onPick?.(ids[0]);
            }
            if (e.key === "Escape" && query) {
              e.preventDefault();
              e.stopPropagation();
              setQuery("");
            }
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOnly(false);
            setAnchor("");
            setRange(false);
          }}
        />
        {searching ? (
          <small>Searching entire subject</small>
        ) : (
          !preview && (
            <>
              {(["grade", "term"] as const).map((k) => (
                <InkSelect
                  key={k}
                  label={k}
                  value={k === "grade" ? grade : term}
                  items={[
                    { value: "", label: "All " + k + "s" },
                    ...options([...new Set(rows.map((r) => r[k]))]),
                  ]}
                  onValue={(v) => {
                    (k === "grade" ? setGrade : setTerm)(v);
                    setAnchor("");
                    setRange(false);
                  }}
                />
              ))}
              {tools}
            </>
          )
        )}
        <small aria-live="polite">
          {ids.length} / {total}
        </small>
        <button type="button" className="bare" onClick={clear}>
          Reset filters
        </button>
      </div>
      {selection && (
        <div className="actions pickTools">
          <button
            type="button"
            className="secondary"
            aria-pressed={preview}
            onClick={() => {
              setOnly(!preview);
              setAnchor("");
              setRange(false);
            }}
          >
            {preview ? "Show all" : "Selected only"} · {checked.size}
          </button>
          <button
            type="button"
            className="bare"
            onClick={() => {
              selection.setSelected([]);
              setOnly(false);
              setAnchor("");
              setRange(false);
            }}
          >
            Clear selection
          </button>
          {!preview && !anchor && (
            <button
              type="button"
              className="secondary"
              aria-pressed={range}
              onClick={() => setRange(!range)}
            >
              {range ? "Choose first topic · Cancel" : "Select range"}
            </button>
          )}
          {anchor && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setAnchor("");
                setRange(false);
              }}
            >
              From {topics.byId.get(anchor)?.title} · Cancel range
            </button>
          )}
          {selection.selected
            .filter((id) => !topics.leafIds.has(id))
            .map((id) => (
              <label key={id}>
                <input
                  type="checkbox"
                  checked
                  onChange={() => change([id], false)}
                />
                {topics.byId.get(id)?.title ?? id} (archived or unavailable)
              </label>
            ))}
        </div>
      )}
      {!ids.length && (
        <p>
          No matching topics.{" "}
          <button className="bare" type="button" onClick={clear}>
            Show all
          </button>
        </p>
      )}
      {heading}
      {[...groups].map(([id, list]) => {
        const { chapter, label } = list[0],
          groupIds = list.map((r) => r.topic.id),
          n = groupIds.filter((v) => checked.has(v)).length;
        const forced =
          searching || preview || !!filter || (!chapter && list.length < 8);
        const open = forced || expanded.includes(id);
        const start = ids.indexOf(anchor);
        return (
          <section key={id}>
            <div className="bookChapter">
              {selection && (
                <input
                  type="checkbox"
                  aria-label={"Select visible topics in " + label}
                  ref={(el) => {
                    if (el) el.indeterminate = n > 0 && n < list.length;
                  }}
                  checked={n === list.length}
                  onChange={(e) => change(groupIds, e.target.checked)}
                />
              )}
              {forced ? (
                <strong>{label}</strong>
              ) : (
                <button
                  className="bare"
                  type="button"
                  aria-expanded={open}
                  onClick={() =>
                    setExpanded(
                      open
                        ? expanded.filter((i) => i !== id)
                        : [...expanded, id],
                    )
                  }
                >
                  {open ? "▾" : "▸"} {label}
                </button>
              )}
              <small>
                {selection ? n + "/" : ""}
                {list.length}
                {selection ? " visible" : ""}
              </small>
              {chapter && chapterTools?.(chapter.id)}
            </div>
            {open &&
              list.map((r) => (
                <div key={r.topic.id} className="bookLine">
                  {selection && (
                    <label className="pickLine">
                      <input
                        type="checkbox"
                        checked={checked.has(r.topic.id)}
                        onChange={(e) => {
                          const id = r.topic.id;
                          if (!range) return change([id], e.target.checked);
                          if (start < 0) return setAnchor(id);
                          const end = ids.indexOf(id);
                          change(
                            ids.slice(
                              Math.min(start, end),
                              Math.max(start, end) + 1,
                            ),
                            true,
                          );
                          setAnchor("");
                          setRange(false);
                        }}
                      />
                      <span>
                        {r.topic.title}
                        <small>{r.context}</small>
                      </span>
                    </label>
                  )}
                  {!selection && render?.(r)}
                </div>
              ))}
          </section>
        );
      })}
    </div>
  );
}
export function SingleTopic({
  value,
  onChange,
  ...props
}: Props & { value?: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open)
      trigger.current?.parentElement
        ?.querySelector<HTMLInputElement>('input[type="search"]')
        ?.focus();
  }, [open]);
  const choose = (id: string) => {
    onChange(id);
    setOpen(false);
    trigger.current?.focus();
  };
  return (
    <div
      className="singleTopic"
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        className="secondary"
        type="button"
        ref={trigger}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Topic ·{" "}
        {value
          ? props.topics.leafIds.has(value)
            ? props.topics
                .breadcrumb(value)
                .map((t) => t.title)
                .join(" › ")
            : "Unavailable · " + value
          : "General subject study"}
      </button>
      {open && (
        <div className="singleTopicMenu">
          <button
            type="button"
            className="singleTopicClear"
            aria-pressed={!value}
            onClick={() => choose("")}
          >
            General subject study
          </button>
          <TopicList
            {...props}
            onPick={choose}
            render={(r) => (
              <button
                type="button"
                className="bare topicPickRow"
                aria-pressed={value === r.topic.id}
                onClick={() => choose(r.topic.id)}
              >
                <span>{r.topic.title}</span>
                <small>{r.context}</small>
              </button>
            )}
          />
        </div>
      )}
    </div>
  );
}
