import { useMemo, useRef, useState, useLayoutEffect } from "react";
import { Search, X } from "lucide-react";
import { chaptersFor, type Chapter, type Topic } from "./syllabus-view";
import { useWorkspace } from "./workspace";

export type AtlasResult = {
  subject: string;
  title: string;
  context: string;
  chapter: Chapter;
  topic?: Topic;
};

function rank(result: AtlasResult, query: string, terms: string[]) {
  const name = result.title.toLowerCase();
  if (name === query) return 0;
  if (name.startsWith(query)) return 1;
  if (terms.every((word) => name.includes(word))) return 2;
  const path = (result.context + " " + name).toLowerCase();
  return terms.every((word) => path.includes(word)) ? 3 : 4;
}
export function AtlasSearch({
  query,
  change,
  open,
}: {
  query: string;
  change: (q: string) => void;
  open: (item: AtlasResult) => void;
}) {
  const { subjects, topics } = useWorkspace();
  const input = useRef<HTMLInputElement>(null);
  const [index, setIndex] = useState(0);
  const catalog = useMemo(() => {
    const results: AtlasResult[] = [];
    for (const s of subjects) {
      for (const chapter of chaptersFor(s, topics)) {
        const context = [s.title, chapter.grade, chapter.term]
          .filter(Boolean)
          .join(" · ");
        results.push({ chapter, subject: s.id, title: chapter.title, context });
        for (const topic of chapter.leaves)
          results.push({
            chapter,
            subject: s.id,
            topic,
            title: topic.title,
            context: [
              s.title,
              ...topics
                .breadcrumb(topic.id)
                .slice(0, -1)
                .map((t) => t.title),
            ].join(" / "),
          });
      }
    }
    return results;
  }, [subjects, topics]);
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/\s+/g, " ");
    if (!q) return [];
    const terms = q.split(" ");
    const ranked = catalog
      .map((result) => ({ result, score: rank(result, q, terms) }))
      .filter((r) => r.score < 4)
      .sort((a, b) => a.score - b.score);
    return [false, true]
      .map((leaf) => ({
        label: leaf ? "Topics" : "Chapters",
        items: ranked.filter((x) => !!x.result.topic === leaf),
      }))
      .filter((g) => g.items.length)
      .sort((a, b) => a.items[0].score - b.items[0].score);
  }, [query, catalog]);
  const matches = groups.flatMap((g) => g.items);
  const active = Math.min(index, matches.length - 1);
  const id = (i: number) => "atlas-match-" + i;
  useLayoutEffect(() => {
    if (active >= 0 && document.activeElement === input.current)
      document.getElementById(id(active))?.scrollIntoView({ block: "nearest" });
  }, [active]);
  function search(q: string) {
    change(q);
    setIndex(0);
  }
  let position = 0;
  return (
    <>
      <div className="atlasSearch">
        <Search size={17} />
        <input
          ref={input}
          type="search"
          role="combobox"
          placeholder="Find a chapter or topic…"
          aria-label="Search topics"
          aria-expanded={!!query.trim()}
          aria-controls="atlas-results"
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? id(active) : undefined}
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && query) {
              e.preventDefault();
              e.stopPropagation();
              search("");
              return;
            }
            if (!matches.length) return;
            if (e.key === "Enter") {
              e.preventDefault();
              open(matches[active].result);
              setIndex(0);
            }
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              setIndex(
                (active + (e.key === "ArrowUp" ? -1 : 1) + matches.length) %
                  matches.length,
              );
            }
          }}
        />
        {query && (
          <button
            aria-label="Clear search"
            onClick={() => {
              search("");
              input.current?.focus();
            }}
          >
            <X size={16} />
          </button>
        )}
      </div>
      <div
        id="atlas-results"
        role="listbox"
        aria-label="Curriculum matches"
        hidden={!query.trim()}
        className="findResults"
      >
        {!!matches.length && (
          <span role="status" className="visuallyHidden">
            {matches.length} {matches.length === 1 ? "result" : "results"}
          </span>
        )}
        {!matches.length && (
          <p role="status">No matches. Try another topic or subject.</p>
        )}
        {groups.map((g) => (
          <div role="group" key={g.label} aria-label={g.label}>
            <h3>
              {g.label} · {g.items.length}
            </h3>
            {g.items.map(({ result }) => {
              const n = position++;
              return (
                <button
                  type="button"
                  tabIndex={-1}
                  role="option"
                  aria-selected={n === active}
                  id={id(n)}
                  key={
                    result.subject +
                    ":" +
                    (result.topic?.id ?? result.chapter.id)
                  }
                  onClick={() => {
                    open(result);
                    setIndex(0);
                  }}
                >
                  <b>{result.title}</b>
                  <small>{result.context}</small>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </>
  );
}
