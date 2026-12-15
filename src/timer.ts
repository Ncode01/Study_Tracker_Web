import { create } from "zustand";
import { persist } from "zustand/middleware";
import { makeBase, type Track, type Item } from "./domain";
import type { ActivityType } from "./domain";

export type Mode = "Stopwatch" | "Countdown" | "Pomodoro" | "Target" | "Exam";
export type TimerConfig = {
  track: Track;
  subject: string;
  topic?: string;
  topicIds?: string[];
  activityType?: ActivityType;
  recordingId?: string;
  paperPracticeId?: string;
  paperStage?: Item<"session">["paperStage"];
  task?: string;
  block?: string;
  goal: string;
  purpose?: Item<"session">["purpose"];
  planId?: string;
  revisionExpected?: number;
  revisionExpectedByTopic?: Record<string, number>;
  mode: Mode;
  focus: number;
  rest: number;
  targetSeconds?: number;
  examDeadline?: string;
  intervalsEnabled?: boolean;
};
type Phase = "focus" | "break";
type Active = TimerConfig & {
  id: string;
  workspace: string;
  started: number;
  accumulated: number;
  paused: number;
  phase: Phase;
  roundStart: number;
  runWall: number | null;
  runMono: number | null;
  pauseWall: number | null;
};
export const initialTimer: TimerConfig = {
  track: "al-2028",
  subject: "al-2028-subject-0",
  goal: "",
  mode: "Stopwatch",
  focus: 60,
  rest: 5,
};
export const elapsed = (active: Active, mono: number) =>
  active.accumulated +
  (active.runMono === null ? 0 : Math.max(0, mono - active.runMono));
export const cap = (active: Active, ms: number) => {
  if (active.phase === "break") return ms;
  if (active.mode === "Exam" && active.examDeadline)
    return Math.min(ms, Math.max(0, Date.parse(active.examDeadline) - active.started - active.paused));
  return active.mode === "Stopwatch" || active.mode === "Target"
    ? ms
    : Math.min(ms, active.roundStart + active.focus * 60000);
};
export const recover = (
  active: Active,
  wall: number,
  accept: boolean,
): Active => {
  const gap = active.runWall === null ? 0 : Math.max(0, wall - active.runWall);
  return {
    ...active,
    accumulated: cap(
      active,
      active.accumulated + (accept && active.phase === "focus" ? gap : 0),
    ),
    runWall: null,
    runMono: null,
    pauseWall: wall,
    paused:
      active.paused +
      (active.pauseWall === null ? 0 : Math.max(0, wall - active.pauseWall)) +
      (active.phase === "break" && accept ? gap : 0),
    roundStart: active.roundStart,
    ...(active.phase === "break"
      ? { phase: "focus", roundStart: active.accumulated }
      : {}),
  };
};

export type FinishDraft = {
  sessionId: string;
  ended: string;
  seconds: number;
  paused: number;
  notes?: string;
  outcome?: "Forgot" | "Struggled" | "Confident";
  learned?: boolean;
  learning?: Item<"topic">["learning"];
  completePlan?: boolean;
  practice?: boolean;
  saveStarted?: boolean;
  reviewDate?: string;
  intervals?: Item<"preferences">["intervals"];
};
export function freezeSession(
  active: Active,
  wall: number,
  mono: number,
): FinishDraft {
  const seconds = Math.floor(
    (active.phase === "focus"
      ? cap(active, elapsed(active, mono))
      : active.accumulated) / 1000,
  );
  if (seconds < 1)
    throw new Error("Focus for at least one second before finishing.");
  const rawPaused = Math.floor(
    (active.paused +
      (active.pauseWall === null ? 0 : Math.max(0, wall - active.pauseWall)) +
      (active.phase === "break" && active.runMono !== null
        ? Math.max(0, mono - active.runMono)
        : 0)) /
      1000,
  );
  const paused = active.mode === "Exam" && active.examDeadline
    ? Math.min(
        rawPaused,
        Math.floor(
          Math.max(0, Date.parse(active.examDeadline) - active.started - seconds * 1000) / 1000,
        ),
      )
    : rawPaused;
  const endedAt = active.mode === "Exam" && active.examDeadline
    ? Math.min(wall, Date.parse(active.examDeadline))
    : Math.max(wall, active.started + (seconds + paused) * 1000);
  return {
    sessionId: active.id,
    seconds,
    paused,
    ended: new Date(endedAt).toISOString(),
  };
}

type TimerState = {
  finish: FinishDraft | null;
  freeze: () => void;
  updateFinish: (patch: Partial<FinishDraft>) => void;
  config: TimerConfig;
  active: Active | null;
  recovered: boolean;
  setConfig: (v: Partial<TimerConfig>) => void;
  start: (workspace: string, sessionId?: string) => void;
  pause: () => void;
  resume: () => void;
  clear: () => void;
  resolve: (accept: boolean) => void;
  transition: () => void;
  checkpoint: () => void;
};
export const createTimer = (workspace: string) =>
  create<TimerState>()(
    persist(
      (set, get) => ({
        config: initialTimer,
        active: null,
        recovered: false,
        finish: null,
        freeze: () => {
          const { active, recovered, finish } = get();
          if (!active || recovered || finish) return;
          const draft = freezeSession(active, Date.now(), performance.now());
          get().pause();
          set({ finish: draft });
        },
        updateFinish: (patch) =>
          set((state) => ({
            finish: state.finish ? { ...state.finish, ...patch } : null,
          })),
        setConfig: (v) => set((s) => ({ config: { ...s.config, ...v } })),
        start: (workspace, sessionId) => {
          const { config, active } = get();
          if (active || !config.subject) return;
          const id = sessionId ?? makeBase().id;
          const now = Date.now();
          if (config.mode === "Exam" && (!config.examDeadline || Date.parse(config.examDeadline) <= now)) return;
          set({
            active: {
              ...config,
              examDeadline: config.mode === "Exam" ? config.examDeadline : undefined,
              id,
              workspace,
              started: now,
              accumulated: 0,
              paused: 0,
              phase: "focus",
              roundStart: 0,
              runWall: now,
              runMono: performance.now(),
              pauseWall: null,
            },
          });
        },
        pause: () => {
          const a = get().active;
          if (!a || a.runMono === null) return;
          set({
            active: {
              ...a,
              accumulated:
                a.phase === "focus"
                  ? cap(a, elapsed(a, performance.now()))
                  : a.accumulated,
              paused:
                a.paused +
                (a.phase === "break"
                  ? Math.max(0, performance.now() - a.runMono)
                  : 0),
              runWall: null,
              runMono: null,
              pauseWall: Date.now(),
            },
          });
        },
        resume: () => {
          const a = get().active;
          if (!a || get().finish || a.runMono !== null) return;
          const now = Date.now();
          if (a.mode === "Exam" && a.examDeadline && now >= Date.parse(a.examDeadline)) return;
          set({
            active: {
              ...a,
              paused:
                a.paused +
                (a.pauseWall === null ? 0 : Math.max(0, now - a.pauseWall)),
              pauseWall: null,
              runWall: now,
              runMono: performance.now(),
            },
          });
        },
        clear: () => set({ active: null, recovered: false, finish: null }),
        resolve: (accept) => {
          const a = get().active;
          if (a)
            set({ active: recover(a, Date.now(), accept), recovered: false });
        },
        checkpoint: () => {
          const { active: a, recovered } = get();
          if (!a || recovered || a.runMono === null || a.runWall === null)
            return;
          const wall = Date.now(),
            mono = performance.now();
          if (Math.abs(wall - a.runWall - (mono - a.runMono)) > 3000) {
            set({ recovered: true });
            return;
          }
          if (a.phase === "focus")
            set({
              active: {
                ...a,
                accumulated: cap(a, elapsed(a, mono)),
                runMono: mono,
                runWall: wall,
              },
            });
        },
        transition: () => {
          const a = get().active;
          if (
            !a ||
            get().recovered ||
            a.runMono === null
          )
            return;
          const now = Date.now(),
            mono = performance.now();
          if (a.mode === "Exam" && a.examDeadline && now >= Date.parse(a.examDeadline)) {
            get().pause();
            return;
          }
          if ((a.mode === "Stopwatch" || a.mode === "Target" || a.mode === "Exam") && !a.intervalsEnabled) return;
          if (
            a.phase === "focus" &&
            elapsed(a, mono) >= a.roundStart + a.focus * 60000
          ) {
            if (a.mode === "Countdown" || !a.intervalsEnabled) {
              get().pause();
              return;
            }
            set({
              active: {
                ...a,
                accumulated: a.roundStart + a.focus * 60000,
                phase: "break",
                runWall: now,
                runMono: mono,
              },
            });
          } else if (
            a.phase === "break" &&
            mono - a.runMono >= a.rest * 60000
          ) {
            set({
              active: {
                ...a,
                phase: "focus",
                roundStart: a.accumulated,
                paused: a.paused + a.rest * 60000,
                runWall: now,
                runMono: mono,
              },
            });
          }
        },
      }),
      {
        name: "studyforge-timer-" + workspace,
        partialize: (s) => ({
          config: s.config,
          active: s.active,
          finish: s.finish,
        }),
        merge: (stored, current) => {
          let previous = stored as
            Pick<TimerState, "config" | "active" | "finish"> | undefined;
          if (!previous && typeof localStorage !== "undefined") {
            try {
              const legacy = JSON.parse(
                localStorage.getItem("studyforge-timer") ?? "null",
              )?.state;
              if (legacy?.active?.workspace === workspace) previous = legacy;
            } catch {
              // A corrupt legacy timer should not block the workspace.
            }
          }
          const config = previous?.config ? { ...initialTimer, ...previous.config } : current.config;
          return {
            ...current,
            ...previous,
            config,
            active: previous?.active ? { ...previous.active, topicIds: previous.active.topicIds ?? (previous.active.topic ? [previous.active.topic] : []), intervalsEnabled: previous.active.intervalsEnabled ?? previous.active.mode === "Pomodoro" } : null,
            finish:
              previous?.finish?.sessionId === previous?.active?.id
                ? (previous?.finish ?? null)
                : null,
            recovered: !previous?.finish && previous?.active?.runWall != null,
          };
        },
      },
    ),
  );
