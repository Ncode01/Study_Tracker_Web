import { MarkFeedback } from "./mark-feedback";
import { useEffect, useState } from "react";
import { NavLink, Link, useLocation } from "react-router-dom";
import {
  Sun,
  BookOpen,
  CalendarDays,
  NotebookPen,
  Settings,
  Play,
  ChartNoAxesColumnIncreasing,
} from "lucide-react";
import { useWorkspace } from "./workspace";
import { cap, elapsed } from "./timer";
import type { WorkspaceProfile } from "./pilot";
const tabs = [
  ["/", "Today", Sun],
  ["/syllabus", "Studies", BookOpen],
  ["/planner", "Planner", CalendarDays],
  ["/progress", "Notebook", NotebookPen],
] as const;
function TimerLink({ planner }: { planner: boolean }) {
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
      ) : planner ? (
        "Start Focus"
      ) : (
        "Start studying"
      )}
    </Link>
  );
}
export function Binding({ profile }: { profile: WorkspaceProfile }) {
  const here = useLocation().pathname;
  const planner = here === "/planner";
  return (
    <aside className="binding">
      <Link to="/" className="scriptBrand">
        Trululu ♡
        <small>
          {profile.qualification}
          {planner ? (
            <>
              <br />
              Physical Science
            </>
          ) : (
            " notebook"
          )}
        </small>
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
            {title}
          </NavLink>
        ))}
        {planner && (
          <NavLink to="/progress?tab=insights">
            <ChartNoAxesColumnIncreasing strokeWidth={1.5} />
            Progress
          </NavLink>
        )}
      </nav>
      {here !== "/timer" && <TimerLink planner={planner} />}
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
        viewBox={art === "study-together" ? "0 -6 270 112" : "0 0 270 106"}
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
          <g>
            <path d="M5 96q29-3 52-4m63-4 34 1m62 3 49 3" />
            <path d="M29 93q7-18 18-31c-16-6-11-25 3-34 14-11 35-11 47-2 17 13-1 32-33 32m23-4 5 35m0-12q14-6 27-23m-1 1 9-9m-6 5 5-2m0-6 4-3" />
            <path d="M96 102q-19-5-44 2l9-16q17-6 29 2 12-8 27-3l10 16q-18-3-31-1Zm-44 2q32-2 44 0 14-4 31-1m-37-13 6 12m-29-10 12-1m-17 6q11-3 22-1m16-4 12 1m-11 4 16 1" />
            <path d="M187 89q5-12 7-26c-10-3-17-14-11-26 8-17 33-21 47-10 16 12 14 30-1 35q8 13 13 31m-47-32q13 10 27 0m-17 7-3 18m-16-43q6-9 12 0m12 0q6-9 12 0" />
            <path d="M189 102q-16-5-33 1l8-15q15-4 26 3 14-8 29-4l8 17q-19-5-38-2Zm-33 1q20-2 33 1 18-3 38 0m-37-13-1 11m-20-10h10m-14 6 17-2m17-4 13-1m-15 6 17 1" />
            <path d="M155 14c-14-10-7-20 0-11 6-10 16-2 0 11Zm-15 15 2 6 6 1-5 4 1 6-5-4-5 3 1-6-4-4 6-1Zm11 12 4 3m-15-21v-3m-8 7-3-2" />
            <path d="M72 41h.2m19-4h.2" strokeWidth="2.8" />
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
