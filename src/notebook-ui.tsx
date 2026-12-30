import { MarkFeedback } from "./mark-feedback";
import { useEffect, useState } from "react";
import { NavLink, Link, useLocation } from "react-router-dom";
import {
  Sun,
  BookOpen,
  CalendarDays,
  Clock3,
  NotebookPen,
  Settings,
  Play,
} from "lucide-react";
import { useWorkspace } from "./workspace";
import { cap, elapsed } from "./timer";
import type { WorkspaceProfile } from "./pilot";
const tabs = [
  ["/", "Today", Sun],
  ["/syllabus", "Studies", BookOpen],
  ["/timer", "Focus", Clock3],
  ["/planner", "Planner", CalendarDays],
  ["/progress", "Notebook", NotebookPen],
] as const;
function TimerLink() {
  const { useTimer } = useWorkspace();
  const { active, finish, recovered } = useTimer();
  const [, tick] = useState(0);
  const running = active?.runMono != null && !finish && !recovered;
  useEffect(() => {
    if (running) {
      const id = setInterval(() => tick((n) => n + 1), 1000);
      return () => clearInterval(id);
    }
  }, [running]);
  const s =
    finish?.seconds ??
    (active
      ? Math.floor(
          (recovered || active.phase === "break"
            ? active.accumulated
            : cap(active, elapsed(active, performance.now()))) / 1000,
        )
      : 0);
  return (
    <Link className="inkButton" to="/timer">
      <Play size={17} />
      {active ? (
        <span>
          {finish
            ? "Finish"
            : recovered
              ? "Recover"
              : running
                ? "Resume"
                : "Paused"}{" "}
          ·{" "}
          {[Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
            .map((n) => String(n).padStart(2, "0"))
            .join(":")}
        </span>
      ) : (
        "Start studying"
      )}
    </Link>
  );
}
export function Binding({ profile }: { profile: WorkspaceProfile }) {
  const here = useLocation().pathname;
  const { useTimer } = useWorkspace();
  const hasActiveTimer = useTimer((s) => s.active?.track === "al-2028");
  return (
    <aside className="binding">
      <Link to="/" className="scriptBrand">
        Trululu ♡<small>{profile.qualification} notebook</small>
        <svg aria-hidden viewBox="0 0 180 18">
          <path
            d="M3 12 Q116 -4 87 8 T175 10"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      </Link>
      <nav aria-label="Main navigation">
        {tabs.map(([to, title, Icon]) => (
          <NavLink key={to} to={to} end={to === "/"}>
            <Icon strokeWidth={1.5} />
            <span>{title}</span>
            {to === "/timer" && hasActiveTimer && (
              <i className="navTimerDot" aria-label="Timer active" />
            )}
          </NavLink>
        ))}
      </nav>
      {here !== "/timer" && <TimerLink />}
      <Link className="signature" to="/settings" aria-label="Settings">
        <b>{profile.name[0]}</b>
        <span>
          {profile.name}
          <small>{profile.qualification}</small>
        </span>
        <Settings size={20} />
      </Link>
      <MarkFeedback />
      <em>
        One square
        <br /> at a time. ♡
      </em>
    </aside>
  );
}
export function Masthead({
  title,
  note,
  kicker,
  art = "books",
}: {
  title: string;
  note: string;
  kicker?: string;
  art?: "books" | "cake" | "laptop" | "pen" | "study-together";
}) {
  return (
    <header className="mast">
      <div>
        {kicker && <small>{kicker}</small>}
        <h1>{title}</h1>
        <em>{note}</em>
      </div>
      <svg
        viewBox="0 0 270 106"
        aria-hidden="true"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        {art !== "study-together" && (
          <>
            <path d="M28 101 Q34 29 56 21 C76 12 102 16 102 28 C103 42 51 47 51 35 M87 38 Q91 71 97 101 M48 61 Q48 80 55 88 M21 24 l-10 -5 M30 15 l-5 -10 M13 36 l-9 -1" />
            <path d="M72 31h.2 M91 27h.2 M55 88h.2" strokeWidth="3.4" />
          </>
        )}
        {art === "study-together" ? (
          <g strokeWidth="1.45">
            <path d="M46 91h180M67 90v11m140-11v11M80 75h111v8H80zM88 74l5-19h36l5 19m21 0 5-19h30l5 19" />
            <path d="M100 54q-7-8 0-13q8-4 12 3q3 8-4 12m-9 0q-13 4-13 19m23-18q10 4 13 14m-24 0v17m14-17 8 17m-35-15 13-7" />
            <path d="M171 54q-7-8 0-13q8-4 12 3q3 8-4 12m-9 0q-13 4-13 19m23-18q10 4 13 14m-24-15-5 18m16-17 9 17m-20-1-10 17m24-17 10 17" />
            <path d="M92 71l-19 5 18 7m51-12 18 5-17 8M133 72l18 7-18 8m-1-15-18 7 18 8" />
            <path d="M137 17q-8-8-13 0q-2 6 13 16q15-10 13-16q-5-8-13 0zM214 39l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" />
            <path d="M105 50h.2m70 0h.2" strokeWidth="3" />
          </g>
        ) : art === "cake" ? (
          <path d="M92 61 q14 22 25 -5 M104 56h42 M108 54v-14q15 -4 34 -1v15 M109 44q4 -4 9 1t9 0t9 0l6 -2 M123 37v-8h4v8 M124 28q-4 -3 1 -10q6 11 -1 10 M176 101q2 -44 9 -60 C156 40 162 16 194 18 Q234 15 239 101 M186 41q20 3 24 -5 M180 31h.2 M199 32h.2 M182 67q-15 17 -25 -9 M214 57q-9 31 -19 19l-6 -12 M233 22q-13 -10 -7 -13q4 -3 7 3q7 -12 10 -4q1 5 -10 14" />
        ) : (
          <>
            <path d="M90 58q13 6 20 23 M56 86l17 10q17 -8 39 0l39 -5 M17 101h222 M178 99q-6 -5 0 -11h53v11z M181 88v-9h44q5 4 0 9 M188 82h34 M183 95h44 M178 78q-4 -5 0 -9h42v9z M168 25l3 7l7 2l-7 2l-3 7l-2 -7l-7 -2l7 -2z M198 44v10 M193 49h10" />
            {art === "laptop" ? (
              <path d="M104 95l9 -35h49l-9 35z M135 76h1" />
            ) : (
              <path d="M76 95q15 -11 37 -4q20 -11 42 -5l8 10l-49 4z M112 92l-2 -6 M109 81l17 -22l-13 25z" />
            )}
          </>
        )}
      </svg>
    </header>
  );
}
