import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BookOpen, Compass, Flag, MapPin, Search } from "lucide-react";
import {
  academicGraph,
  readyForStudy,
  type Relationship,
} from "./academic-graph";
import { journeySubjects } from "./journey-catalog";
import { JourneyCanvas, journeyLanes } from "./journey-canvas";
import { JourneyDetail } from "./journey-detail";
import { journeyEvidence } from "./journey-evidence";
import { Masthead } from "./notebook-ui";
import { PageHeader } from "./dashboard";
import { palette, profileFor } from "./pilot";
import { useToday } from "./study-ui";
import { useWorkspace } from "./workspace";
import type { CSSProperties } from "react";
import "./journey.css";

export function StudiesViews({
  journey = false,
  subject,
}: {
  journey?: boolean;
  subject?: string;
}) {
  return (
    <nav className="journeyTabs studiesViews" aria-label="Studies views">
      <Link
        to={subject ? "/syllabus/" + subject : "/syllabus"}
        aria-current={journey ? undefined : "page"}
      >
        <BookOpen size={16} /> Syllabus
      </Link>
      <Link to="/syllabus/journey" aria-current={journey ? "page" : undefined}>
        <Compass size={16} /> Journey
      </Link>
    </nav>
  );
}

export function AcademicJourney() {
  const { topics, lessons, items, prefs, username } = useWorkspace();
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [mode, setMode] = useState<"map" | "history">("map");
  const [limit, setLimit] = useState(24);
  const [trail, setTrail] = useState<{ id: string; scope: string }[]>([]);
  const [edges, setEdges] = useState({
    direct: true,
    helpful: true,
    cross: true,
    missing: false,
  });
  const [direction, setDirection] = useState<"all" | "up" | "down">("all");
  const graph = useMemo(() => academicGraph(topics), [topics]);
  const evidence = useMemo(
    () => journeyEvidence(items, graph, lessons, prefs, today),
    [items, graph, lessons, prefs, today],
  );
  const topicId = params.get("topic");
  const linked = topicId ? graph.nodeByTopic.get(topicId) : undefined;
  const selected = graph.nodes.get(params.get("node") ?? linked ?? "");
  const requestedScope = params.get("route");
  const scope =
    requestedScope &&
    (graph.nodes.has(requestedScope) ||
      journeySubjects.some((row) => row.id === requestedScope))
      ? requestedScope
      : linked && !requestedScope
        ? (graph.nodes.get(linked)?.parent ?? "")
        : "";
  const currentSubject =
    selected?.subject ?? graph.nodes.get(scope)?.subject ?? scope;
  const lanes = useMemo(() => journeyLanes(graph, scope), [graph, scope]);
  const path = graph.path(scope);
  const matches = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return [];
    return [...graph.nodes.values()]
      .filter((node) => {
        const subject = journeySubjects.find((row) => row.id === node.subject);
        return [node.title, node.sinhala, node.reference, subject?.title].some(
          (value) => value?.toLocaleLowerCase().includes(term),
        );
      })
      .sort(
        (a, b) =>
          Number(b.title.toLocaleLowerCase().startsWith(term)) -
          Number(a.title.toLocaleLowerCase().startsWith(term)),
      )
      .slice(0, 12);
  }, [graph, query]);

  function open(id: string, route: string) {
    const next = new URLSearchParams();
    if (id) next.set("node", id);
    if (route) next.set("route", route);
    setParams(next, { preventScrollReset: true });
  }
  function choose(id: string, jump = true) {
    const node = graph.nodes.get(id);
    if (!node) return;
    if (selected && selected.id !== id)
      setTrail((past) => [...past.slice(-19), { id: selected.id, scope }]);
    open(id, jump ? node.parent : scope);
    setMode("map");
    setSearchOpen(false);
  }
  function expand(id: string) {
    if (graph.children.has(id)) open(id, id);
    else choose(id);
  }
  function back() {
    const last = trail.at(-1);
    if (!last) return;
    setTrail((past) => past.slice(0, -1));
    open(last.id, last.scope);
  }
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        document.querySelector("dialog[open]")
      )
        return;
      if (searchOpen) setSearchOpen(false);
      else if (selected) {
        const next = new URLSearchParams(params);
        next.delete("node");
        next.delete("topic");
        if (scope) next.set("route", scope);
        setParams(next, { preventScrollReset: true });
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [params, scope, searchOpen, selected, setParams]);

  const relevantEdges = useMemo(() => {
    if (!selected) return [];
    const types: Relationship["kind"][] = edges.helpful
      ? ["required", "helpful"]
      : ["required"];
    const paths = [
      ...(direction !== "down"
        ? graph
            .walk(selected.id, "up", types, edges.direct)
            .filter(
              (path) =>
                !edges.missing ||
                !readyForStudy(graph.topicByNode.get(path.id)),
            )
        : []),
      ...(direction !== "up"
        ? graph.walk(selected.id, "down", types, edges.direct)
        : []),
    ];
    const relevant = paths.filter(
      (path) =>
        edges.cross ||
        !path.edges.some(
          (edge) =>
            graph.nodes.get(edge.prerequisite)?.subject !==
            graph.nodes.get(edge.dependent)?.subject,
        ),
    );
    return [
      ...new Map(
        relevant.flatMap((path) => path.edges).map((edge) => [edge.id, edge]),
      ).values(),
    ];
  }, [graph, selected, edges, direction]);

  return (
    <div className="journey">
      {profileFor(username) ? (
        <Masthead
          title="Academic Journey"
          note="A/L 2028 · Your route through Physical Science"
        />
      ) : (
        <PageHeader
          title="Academic Journey"
          description="A/L 2028 · Physical Science"
        />
      )}
      <StudiesViews journey subject={currentSubject || undefined} />
      <div className="journeyHeader">
        <nav className="journeySubjects" aria-label="Subject routes">
          <button
            className="secondary"
            aria-pressed={!currentSubject}
            onClick={() => {
              setMode("map");
              open("", "");
            }}
          >
            All subjects
          </button>
          {journeySubjects.map((subject) => (
            <button
              className="secondary"
              key={subject.id}
              style={{ "--route": palette[subject.color] } as CSSProperties}
              aria-pressed={currentSubject === subject.id}
              onClick={() => {
                setMode("map");
                open("", subject.id);
              }}
            >
              {subject.title}
            </button>
          ))}
        </nav>
        <div className="journeySearch">
          <label>
            <Search size={16} />
            <input
              aria-label="Search the Academic Journey"
              value={query}
              placeholder="Find a topic…"
              onFocus={() => setSearchOpen(true)}
              onChange={(event) => {
                setQuery(event.target.value);
                setSearchOpen(true);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && matches[0]) {
                  event.preventDefault();
                  choose(matches[0].id);
                }
              }}
            />
          </label>
          {searchOpen && query.trim() && (
            <ul
              className="journeySearchResults"
              aria-label="Curriculum search results"
            >
              {matches.map((entry) => (
                <li key={entry.id}>
                  <button onClick={() => choose(entry.id)}>
                    <strong>{entry.title}</strong>
                    <small>
                      {
                        journeySubjects.find(
                          (subject) => subject.id === entry.subject,
                        )?.title
                      }{" "}
                      · {entry.kind}
                    </small>
                  </button>
                </li>
              ))}
              {!matches.length && <li>No matching topics</li>}
            </ul>
          )}
        </div>
      </div>
      <div className="journeyHeader">
        <nav className="journeyCrumbs" aria-label="Route breadcrumbs">
          <button className="journeyTextButton" onClick={() => open("", "")}>
            A/L 2028
          </button>
          {scope && (
            <>
              <span>/</span>
              <button
                className="journeyTextButton"
                onClick={() => open("", currentSubject)}
              >
                {
                  journeySubjects.find(
                    (subject) => subject.id === currentSubject,
                  )?.title
                }
              </button>
            </>
          )}
          {path.map((node) => (
            <span key={node.id}>
              /{" "}
              <button
                className="journeyTextButton"
                onClick={() => open(node.id, node.id)}
              >
                {node.title}
              </button>
            </span>
          ))}
          {trail.length > 0 && (
            <button className="secondary" onClick={back}>
              Previous selection
            </button>
          )}
        </nav>
        <div className="journeyTabs" aria-label="Map or dated history">
          <button aria-pressed={mode === "map"} onClick={() => setMode("map")}>
            Curriculum
          </button>
          <button
            aria-pressed={mode === "history"}
            onClick={() => setMode("history")}
          >
            Dated history
          </button>
        </div>
      </div>
      {topicId && !linked && (
        <p role="status">
          This Studies topic is unavailable in the active Journey. Search the
          syllabus to continue exploring.
        </p>
      )}
      {mode === "map" ? (
        <JourneyCanvas
          key={scope}
          {...{ lanes, scope, expand, evidence, graph }}
          selected={selected?.id ?? ""}
          select={(id) => choose(id, false)}
          fitSubject={() => open("", currentSubject)}
          up={() => open("", path.at(-1)?.parent ?? "")}
          edges={relevantEdges}
        />
      ) : (
        <section
          className="journeyHistory"
          aria-label="Dated study and class history"
        >
          {evidence.history.filter(
            (row) => !currentSubject || row.subject === currentSubject,
          ).length === 0 && <p>No dated records for this route.</p>}
          <ol className="journeyList">
            {evidence.history
              .filter(
                (row) => !currentSubject || row.subject === currentSubject,
              )
              .slice(0, limit)
              .map((row) => (
                <li key={row.id}>
                  <time dateTime={row.date}>{row.date}</time> · {row.title}
                  {row.nodes.flatMap((id) =>
                    id
                      ? [
                          <button
                            className="journeyTextButton"
                            key={id}
                            onClick={() => choose(id)}
                          >
                            {graph.nodes.get(id)?.title}
                          </button>,
                        ]
                      : [],
                  )}
                </li>
              ))}
          </ol>
          {evidence.history.filter(
            (row) => !currentSubject || row.subject === currentSubject,
          ).length > limit && (
            <button
              className="secondary"
              onClick={() => setLimit((value) => value + 24)}
            >
              Show older records
            </button>
          )}
        </section>
      )}
      <div className="journeyNotebook">
        <section className="journeyPositions" aria-label="Academic positions">
          <h2>
            <MapPin size={19} /> Your position
          </h2>
          {evidence.personal?.topic ? (
            <button
              className="journeyTextButton"
              onClick={() =>
                choose(graph.nodeByTopic.get(evidence.personal!.topic!) ?? "")
              }
            >
              Jump to last studied topic
            </button>
          ) : (
            <p>Personal · No linked study session yet</p>
          )}
          {evidence.positions.size > 0 ? (
            <ul className="journeyList">
              {[...evidence.positions]
                .filter(
                  ([key]) =>
                    !currentSubject || key.startsWith(currentSubject + "/"),
                )
                .map(([key, position]) => (
                  <li key={key}>
                    <strong>{position.name}</strong>
                    <small>
                      {
                        journeySubjects.find((row) =>
                          key.startsWith(row.id + "/"),
                        )?.title
                      }{" "}
                      · {position.date}
                    </small>
                    {[...position.nodes].map((id) => (
                      <button
                        key={id}
                        className="journeyTextButton"
                        onClick={() => choose(id)}
                      >
                        {graph.nodes.get(id)?.title}
                      </button>
                    ))}
                    {!position.nodes.size && <p>Topic linkage unavailable</p>}
                  </li>
                ))}
            </ul>
          ) : (
            <p>
              School and tuition positions are unknown. Record coverage in
              Studies to establish them.
            </p>
          )}
          {evidence.missedNodes.size > 0 && (
            <details>
              <summary>{evidence.missedNodes.size} topics to recover</summary>
              <ul className="journeyList">
                {[...evidence.missedNodes].map((id) => (
                  <li key={id}>
                    <button
                      className="journeyTextButton"
                      onClick={() => choose(id)}
                    >
                      {graph.nodes.get(id)?.title}
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {evidence.nextClasses.some(
            (row) =>
              !currentSubject ||
              row.subject === currentSubject ||
              (row.occurrence?.series.subjectGroup === "combined-maths" &&
                journeySubjects
                  .slice(0, 2)
                  .some((subject) => subject.id === currentSubject)),
          ) && (
            <details>
              <summary>Upcoming classes and recordings</summary>
              <ul className="journeyList">
                {evidence.nextClasses
                  .filter(
                    (row) =>
                      !currentSubject ||
                      row.subject === currentSubject ||
                      (row.occurrence?.series.subjectGroup ===
                        "combined-maths" &&
                        journeySubjects
                          .slice(0, 2)
                          .some((subject) => subject.id === currentSubject)),
                  )
                  .slice(0, 8)
                  .map((row) => (
                    <li key={row.id}>
                      <Link
                        to={`/planner?date=${row.date}&occurrence=${encodeURIComponent(row.id)}`}
                      >
                        {row.title}
                      </Link>
                      <small>{row.date}</small>
                    </li>
                  ))}
              </ul>
            </details>
          )}
          <h3>
            <Flag size={16} /> A/L examination
          </h3>
          {!evidence.exams.some((exam) => exam.date && exam.date >= today) && (
            <p>Exam date unknown</p>
          )}
          <ul className="journeyList">
            {evidence.exams
              .filter((exam) => !exam.date || exam.date >= today)
              .map((exam) => (
                <li key={exam.id}>
                  <Link
                    to={`/syllabus/${exam.subject}?exam=${encodeURIComponent(exam.id)}`}
                  >
                    {exam.title}
                  </Link>
                  <small>
                    {exam.date ?? "Date unknown"} · {exam.scopeStatus} scope
                  </small>
                </li>
              ))}
            {evidence.milestones
              .filter((item) => !item.completed && item.date >= today)
              .map((item) => (
                <li key={item.id}>
                  <Link to={`/planner?date=${item.date}`}>{item.title}</Link>
                  <small>{item.date}</small>
                </li>
              ))}
          </ul>
        </section>
        {selected ? (
          <div className="journeyContext">
            <details className="journeyLayers">
              <summary>Relationship layers</summary>
              {(
                [
                  ["direct", "Direct connections only"],
                  ["helpful", "Include helpful and related"],
                  ["cross", "Cross-subject connections"],
                  ["missing", "Unresolved prerequisites only"],
                ] as const
              ).map(([key, name]) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={edges[key]}
                    onChange={(event) =>
                      setEdges({ ...edges, [key]: event.target.checked })
                    }
                  />
                  {name}
                </label>
              ))}
              <div className="journeyTabs">
                {(
                  [
                    ["all", "Both directions"],
                    ["up", "Prerequisites"],
                    ["down", "Future impact"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    aria-pressed={direction === key}
                    onClick={() => setDirection(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </details>
            <JourneyDetail
              key={selected.id}
              node={selected}
              {...{ graph, evidence, choose, expand, edges, direction }}
              close={() => open("", scope)}
            />
          </div>
        ) : (
          <section className="journeyDetail journeyOverview">
            <h2>Explore your syllabus</h2>
            <p>
              Choose a subject or map node to see its curriculum and your
              academic evidence.
            </p>
            <ul className="journeyList">
              {journeySubjects.map((subject) => {
                const totals = evidence.stats.get(subject.id);
                return (
                  <li key={subject.id}>
                    <button
                      className="journeyTextButton"
                      onClick={() => open("", subject.id)}
                    >
                      {subject.title}
                    </button>
                    <small>
                      {totals
                        ? `${totals.ready}/${totals.tracked} tracked topics ready · ${totals.reviews} reviews due`
                        : "Progress unknown"}
                    </small>
                  </li>
                );
              })}
            </ul>
            <p>
              Pure and Applied routes share the Combined Mathematics reporting
              group.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
