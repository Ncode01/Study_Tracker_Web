import { Maximize, Minus, Plus, RotateCcw } from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { palette } from "./pilot";
import type { AcademicGraph, Relationship } from "./academic-graph";
import { journeySubjects, type JourneyNode } from "./journey-catalog";
import type { JourneyEvidence } from "./journey-evidence";

type Lane = {
  id: string;
  subject: string;
  title: string;
  nodes: JourneyNode[];
};
const width = 167,
  step = 184,
  height = 130;
const color = (subject: string) =>
  palette[journeySubjects.find((row) => row.id === subject)?.color ?? "Other"];

export function journeyLanes(graph: AcademicGraph, scope: string): Lane[] {
  if (!scope)
    return journeySubjects.map((subject) => ({
      id: subject.id,
      subject: subject.id,
      title: subject.title,
      nodes: graph.children.get(subject.id) ?? [],
    }));
  const node = graph.nodes.get(scope);
  const children = graph.children.get(scope) ?? [];
  if (
    node?.kind === "subtopic" ||
    !children.some((child) => graph.children.has(child.id))
  ) {
    const subject = node?.subject ?? scope;
    return [
      {
        id: scope,
        subject,
        title:
          node?.title ??
          journeySubjects.find((row) => row.id === scope)?.title ??
          "",
        nodes: children,
      },
    ];
  }
  return children.flatMap((child) => {
    const nodes = graph.children.get(child.id);
    return nodes?.length
      ? [{ id: child.id, subject: child.subject, title: child.title, nodes }]
      : [{ id: child.id, subject: child.subject, title: "", nodes: [child] }];
  });
}

export function JourneyCanvas({
  lanes,
  scope,
  selected,
  select,
  expand,
  up,
  fitSubject,
  edges,
  evidence,
  graph,
}: {
  lanes: Lane[];
  scope: string;
  selected: string;
  select: (id: string) => void;
  expand: (id: string) => void;
  up: () => void;
  fitSubject: () => void;
  edges: Relationship[];
  evidence: JourneyEvidence;
  graph: AcademicGraph;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [view, setView] = useState({
    left: 0,
    top: 0,
    width: 900,
    height: 440,
  });
  const [dragging, setDragging] = useState(false);
  const suppressClick = useRef(false);
  const points = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef(0);
  const zoomScale = useRef(scale);
  const semantic = useRef({ expand, up, selected, scope, graph });
  useEffect(() => {
    semantic.current = { expand, up, selected, scope, graph };
  }, [expand, up, selected, scope, graph]);
  useEffect(() => {
    zoomScale.current = scale;
  }, [scale]);

  const sceneWidth = Math.max(
    330,
    ...lanes.map((lane) => lane.nodes.length * step + 36),
  );
  const sceneHeight = Math.max(150, lanes.length * height + 14);
  const layout = useMemo(
    () =>
      lanes.flatMap((lane, row) =>
        lane.nodes.map((node, column) => ({
          node,
          row,
          column,
          x: 22 + column * step,
          y: row * height + 41 + (column % 2) * 7,
        })),
      ),
    [lanes],
  );
  const positions = useMemo(
    () => new Map(layout.map((entry) => [entry.node.id, entry])),
    [layout],
  );

  useEffect(() => {
    const canvas = viewport.current;
    if (!canvas) return;
    function update() {
      if (canvas)
        setView({
          left: canvas.scrollLeft,
          top: canvas.scrollTop,
          width: canvas.clientWidth,
          height: canvas.clientHeight,
        });
    }
    const resize = new ResizeObserver(update);
    resize.observe(canvas);
    canvas.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      resize.disconnect();
      canvas.removeEventListener("scroll", update);
    };
  }, []);

  useEffect(() => {
    const canvas = viewport.current;
    if (!canvas) return;
    const position = positions.get(selected);
    if (!position) {
      canvas.scrollTo(0, 0);
      return;
    }
    const scale = zoomScale.current;
    const x = position.x * scale,
      y = position.y * scale;
    if (
      x < canvas.scrollLeft ||
      x + width * scale > canvas.scrollLeft + canvas.clientWidth ||
      y < canvas.scrollTop ||
      y + 85 * scale > canvas.scrollTop + canvas.clientHeight
    ) {
      canvas.scrollTo({
        left: Math.max(0, x - 20),
        top: Math.max(0, y - 44),
        behavior: "instant",
      });
    }
    // Selecting or changing a route reveals the node. Zoom keeps its own pointer anchor.
  }, [selected, scope, positions]);

  useEffect(() => {
    const canvas = viewport.current;
    if (!canvas) return;
    const wheel = (event: WheelEvent) => {
      if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY))
        return;
      event.preventDefault();
      const route = semantic.current;
      if (
        event.deltaY < 0 &&
        scale >= 1.6 &&
        route.graph.children.has(route.selected)
      ) {
        route.expand(route.selected);
        return;
      }
      if (event.deltaY > 0 && scale <= 0.18 && route.scope) {
        route.up();
        return;
      }
      const rect = canvas.getBoundingClientRect();
      zoom(
        Math.exp(-event.deltaY * 0.005),
        event.clientX - rect.left,
        event.clientY - rect.top,
      );
    };
    function zoom(ratio: number, x: number, y: number) {
      if (!canvas) return;
      const next = Math.max(0.18, Math.min(1.6, scale * ratio));
      if (next === scale) return;
      const left = ((canvas.scrollLeft + x) * next) / scale - x;
      const top = ((canvas.scrollTop + y) * next) / scale - y;
      setScale(next);
      requestAnimationFrame(() =>
        canvas.scrollTo({ left, top, behavior: "instant" }),
      );
    }
    canvas.addEventListener("wheel", wheel, { passive: false });
    return () => canvas.removeEventListener("wheel", wheel);
  }, [scale]);

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    if (!points.current.size) suppressClick.current = false;
    points.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (points.current.size === 2) {
      const [a, b] = [...points.current.values()];
      pinch.current = Math.hypot(a.x - b.x, a.y - b.y);
    }
  }
  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const canvas = viewport.current;
    const prev = points.current.get(event.pointerId);
    if (!prev || !canvas) return;
    if (event.pointerType === "mouse" && event.buttons === 0) {
      points.current.delete(event.pointerId);
      setDragging(false);
      return;
    }
    const dx = event.clientX - prev.x,
      dy = event.clientY - prev.y;
    if (
      points.current.size < 2 &&
      !suppressClick.current &&
      Math.hypot(dx, dy) < 5
    )
      return;
    points.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    suppressClick.current = true;
    setDragging(true);
    if (points.current.size === 2) {
      const [a, b] = [...points.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current > 0) {
        const next = Math.max(
          0.18,
          Math.min(1.6, (scale * distance) / pinch.current),
        );
        const rect = canvas.getBoundingClientRect();
        const x = (a.x + b.x) / 2 - rect.left,
          y = (a.y + b.y) / 2 - rect.top;
        const left = ((canvas.scrollLeft + x) * next) / scale - x;
        const top = ((canvas.scrollTop + y) * next) / scale - y;
        setScale(next);
        requestAnimationFrame(() =>
          canvas.scrollTo({ left, top, behavior: "instant" }),
        );
      }
      pinch.current = distance;
    } else {
      canvas.scrollBy({ left: -dx, top: -dy, behavior: "instant" });
    }
  }
  function endPointer(event: PointerEvent<HTMLDivElement>) {
    points.current.delete(event.pointerId);
    if (!points.current.size) setDragging(false);
  }
  const project = (id: string) =>
    positions.get(id) ??
    graph
      .path(id)
      .reverse()
      .map((entry) => positions.get(entry.id))
      .find(Boolean);
  const mapEdges = edges.flatMap((edge) => {
    const a = project(edge.prerequisite),
      b = project(edge.dependent);
    return a && b && a !== b ? [{ a, b, edge }] : [];
  });

  const show = layout.filter(
    ({ x, y, node }) =>
      node.id === selected ||
      (x * scale + width * scale >= view.left - step &&
        x * scale <= view.left + view.width + step &&
        y * scale + height * scale >= view.top - height &&
        y * scale <= view.top + view.height + height),
  );
  const reset = () => {
    setScale(1);
    viewport.current?.scrollTo({ left: 0, top: 0, behavior: "instant" });
  };
  function focusNode(id: string) {
    select(id);
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        viewport.current
          ?.querySelector<HTMLButtonElement>(`[data-node="${CSS.escape(id)}"]`)
          ?.focus({ preventScroll: true }),
      ),
    );
  }

  return (
    <section className="journeyCanvas" aria-label="Curriculum map">
      <div className="journeyTools">
        <button
          type="button"
          className="secondary"
          title="Zoom in or open selected route"
          aria-label="Zoom in or open selected route"
          onClick={() => {
            if (graph.children.has(selected)) expand(selected);
            else setScale(Math.min(1.6, scale + 0.2));
          }}
        >
          <Plus size={17} />
        </button>
        <button
          type="button"
          className="secondary"
          title="Zoom out or return to parent route"
          aria-label="Zoom out or return to parent route"
          onClick={() => {
            if (scale > 1 || !scope) setScale(Math.max(0.18, scale - 0.2));
            else up();
          }}
        >
          <Minus size={17} />
        </button>
        <span
          className="mono journeyZoomPill"
          aria-live="polite"
          aria-label={`Zoom ${Math.round(scale * 100)} percent`}
        >
          {Math.round(scale * 100)}%
        </span>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setScale(
              Math.max(
                0.18,
                Math.min(
                  1.4,
                  view.width / sceneWidth,
                  view.height / sceneHeight,
                ),
              ),
            );
            viewport.current?.scrollTo(0, 0);
          }}
        >
          <Maximize size={15} /> Fit route
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            reset();
            fitSubject();
          }}
        >
          Fit subject
        </button>
        <button
          type="button"
          className="secondary"
          title="Reset viewport"
          aria-label="Reset viewport"
          onClick={reset}
        >
          <RotateCcw size={15} />
        </button>
      </div>
      <div
        className="journeyViewport"
        ref={viewport}
        data-dragging={dragging}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onLostPointerCapture={endPointer}
        onPointerLeave={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId))
            endPointer(event);
        }}
      >
        <div
          style={{
            width: sceneWidth * scale,
            height: sceneHeight * scale,
            position: "relative",
          }}
        >
          <div
            className="journeyScene"
            data-compact={scale < 0.5}
            style={{
              width: sceneWidth,
              height: sceneHeight,
              transform: `scale(${scale})`,
            }}
          >
            <svg
              className="journeyRoutes"
              width={sceneWidth}
              height={sceneHeight}
              aria-hidden="true"
            >
              <defs>
                <marker
                  id="journeyArrow"
                  viewBox="0 0 8 8"
                  refX="7"
                  refY="4"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto"
                >
                  <path d="M0 0 L8 4 L0 8 Z" fill="currentColor" />
                </marker>
              </defs>
              {lanes.map((lane, row) => {
                const y = row * height + 83;
                const length = Math.max(step, lane.nodes.length * step);
                return (
                  <g key={lane.id} style={{ color: color(lane.subject) }}>
                    {!scope && (
                      <path
                        className="journeyTerrain"
                        d={`M0 ${y + 29} q60 -50 120 -34 t115 -11 t110 21 t120 -15 t145 20 t120 -14 t145 15`}
                      />
                    )}
                    <path
                      className="journeyTrail"
                      d={
                        `M8 ${y} ` +
                        Array.from(
                          { length: Math.ceil(length / 92) },
                          (_, i) => `q46 ${i % 2 ? 14 : -14} 92 0`,
                        ).join(" ")
                      }
                    />
                  </g>
                );
              })}
              {mapEdges.map(({ a, b, edge }) => {
                const from = a.x + width / 2,
                  to = b.x + width / 2;
                const endY = b.y + (b.y < a.y ? 72 : 0);
                const startY = a.y + (b.y < a.y ? 0 : 72);
                const bend =
                  startY === endY ? startY + 25 : (startY + endY) / 2;
                return (
                  <path
                    key={edge.id}
                    className="journeyEdge"
                    data-kind={edge.kind}
                    data-cross={a.node.subject !== b.node.subject}
                    markerEnd="url(#journeyArrow)"
                    d={`M${from} ${startY} C${from} ${bend}, ${to} ${bend}, ${to} ${endY}`}
                  />
                );
              })}
            </svg>
            {lanes.map(
              (lane, row) =>
                lane.title && (
                  <strong
                    className="journeyLane"
                    key={lane.id}
                    style={{
                      top: row * height + 9,
                      left: Math.max(22, view.left / scale + 14),
                    }}
                  >
                    {lane.title}
                  </strong>
                ),
            )}
            {show.map(({ node, row, column, x, y }) => {
              const stats = evidence.stats.get(node.id);
              return (
                <button
                  type="button"
                  key={node.id}
                  data-node={node.id}
                  className="journeyNode"
                  aria-pressed={node.id === selected}
                  aria-label={node.title}
                  style={
                    {
                      left: x,
                      top: y,
                      width,
                      "--route": color(node.subject),
                    } as CSSProperties
                  }
                  onClick={() => {
                    if (!suppressClick.current) select(node.id);
                    suppressClick.current = false;
                  }}
                  onDoubleClick={() => expand(node.id)}
                  onKeyDown={(event) => {
                    const offset: Record<string, [number, number]> = {
                      ArrowLeft: [0, -1],
                      ArrowRight: [0, 1],
                      ArrowUp: [-1, 0],
                      ArrowDown: [1, 0],
                    };
                    if (event.key === "Enter" && graph.children.has(node.id)) {
                      event.preventDefault();
                      expand(node.id);
                    }
                    const move = offset[event.key];
                    if (!move) return;
                    const next = lanes[row + move[0]]?.nodes;
                    const target =
                      next?.[Math.min(column + move[1], next.length - 1)];
                    if (target && target.id !== node.id) {
                      event.preventDefault();
                      focusNode(target.id);
                    }
                  }}
                >
                  <span>{node.title}</span>
                  {stats ? (
                    <small>
                      {stats.missed
                        ? `${stats.missed} to recover`
                        : stats.reviews
                          ? `${stats.reviews} reviews due`
                          : `${stats.ready}/${stats.tracked} tracked ready`}
                    </small>
                  ) : (
                    <small>
                      {node.reference
                        ? (node.kind === "unit" ? "Unit " : "") + node.reference
                        : "No learning evidence"}
                    </small>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="journeyMapFoot">
        <span>
          {edges.length
            ? "Solid arrow: required · Dashed arrow: helpful"
            : "Scroll to zoom · Drag to move · Enter to expand"}
        </span>
        <button
          type="button"
          className="journeyMini"
          aria-label="Mini-map. Click to jump, or use arrow keys"
          onKeyDown={(event) => {
            const offset: Record<string, [number, number]> = {
              ArrowLeft: [-step, 0],
              ArrowRight: [step, 0],
              ArrowUp: [0, -height],
              ArrowDown: [0, height],
            };
            const move = offset[event.key];
            if (move) {
              event.preventDefault();
              viewport.current?.scrollBy(move[0], move[1]);
            }
          }}
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            viewport.current?.scrollTo({
              left:
                ((event.clientX - rect.left) / rect.width) *
                  sceneWidth *
                  scale -
                view.width / 2,
              top:
                ((event.clientY - rect.top) / rect.height) *
                  sceneHeight *
                  scale -
                view.height / 2,
            });
          }}
        >
          <svg
            viewBox={`0 0 ${sceneWidth} ${sceneHeight}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {layout.map(({ node, x, y }) => (
              <rect
                key={node.id}
                x={x}
                y={y}
                width={width}
                height={48}
                rx={16}
                fill={color(node.subject)}
              />
            ))}
            <rect
              x={view.left / scale}
              y={view.top / scale}
              width={Math.min(sceneWidth, view.width / scale)}
              height={Math.min(sceneHeight, view.height / scale)}
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </button>
      </div>
    </section>
  );
}
