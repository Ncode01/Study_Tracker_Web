import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { makeBase, type Track, type Item } from "./domain";

export type Mode = "Stopwatch" | "Countdown" | "Pomodoro";
export type TimerConfig = {
  track: Track;
  subject: string;
  topic?: string;
  task?: string;
  block?: string;
  goal: string;
  purpose?: Item<"session">["purpose"];
  planId?: string;
  revisionExpected?: number;
  reviewCycle?: number;
  work?: Item<"session">["work"];
  mode: Mode;
  focus: number;
  rest: number;
};
type Phase = "focus" | "break";
export type Active = TimerConfig & {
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
  spans?: [number, number][];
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
export const cap = (active: Active, ms: number) =>
  active.phase === "break"
    ? ms
    : active.mode === "Stopwatch"
      ? ms
      : Math.min(ms, active.roundStart + active.focus * 60000);
export function focusSpans(active: Active, additionalMs: number) {
  const spans = active.spans;
  if (!spans || active.runWall === null || active.phase !== "focus") return spans;
  const end = Math.round(active.runWall + cap(active, active.accumulated + additionalMs) - active.accumulated);
  if (end <= active.runWall) return spans;
  const previous = spans.at(-1);
  const start = Math.max(previous?.[1] ?? active.started, active.runWall);
  if (end <= start) return undefined;
  return previous && previous[1] === start
    ? [...spans.slice(0, -1), [previous[0], end] as [number, number]]
    : [...spans, [start, end] as [number, number]];
}
export const recover = (
  active: Active,
  wall: number,
  accept: boolean,
): Active => {
  const gap = active.runWall === null ? 0 : Math.max(0, wall - active.runWall);
  return {
    ...active,
    spans: focusSpans(active, accept ? gap : 0),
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
      (accept && active.phase === "focus" ? 0 : gap),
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
  partialReview?: boolean;
  recoveredTopicIds?: string[];
  practice?: boolean;
  saveStarted?: boolean;
  reviewDate?: string;
  approvedDue?: string;
  intervals?: Item<"preferences">["intervals"];
  studyIntervals?: Item<"session">["intervals"];
  commitBundle?: FinishCommitBundle;
};
export type FinishCommitBundle = {
  session: Item<"session">;
  changes: Item[];
  baselines: Item[];
  blockedOptional?: string;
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
  const paused = Math.floor(
    (active.paused +
      (active.pauseWall === null ? 0 : Math.max(0, wall - active.pauseWall)) +
      (active.phase === "break" && active.runMono !== null
        ? Math.max(0, mono - active.runMono)
        : 0)) /
      1000,
  );
  const spans = focusSpans(active, active.runMono === null ? 0 : Math.max(0, mono - active.runMono));
  const intervals = spans?.map(([start, end]) => ({
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
  }));
  const represented = intervals?.reduce((sum, span) => sum + Date.parse(span.end) - Date.parse(span.start), 0);
  return {
    studyIntervals: represented !== undefined && Math.floor(represented / 1000) === seconds ? intervals : undefined,
    sessionId: active.id,
    seconds,
    paused,
    ended: new Date(
      Math.max(wall, spans?.at(-1)?.[1] ?? 0, active.started + (seconds + paused) * 1000),
    ).toISOString(),
  };
}

type TimerState = {
  finish: FinishDraft | null;
  freeze: () => void;
  updateFinish: (patch: Partial<FinishDraft>) => void;
  config: TimerConfig;
  active: Active | null;
  recovered: boolean;
  timerWritable: boolean;
  timerLockSupported: boolean | null;
  claimOwnership: (generation: number, lockSupported: boolean) => Promise<boolean>;
  releaseOwnership: (generation: number) => void;
  setConfig: (v: Partial<TimerConfig>) => void;
  start: (workspace: string) => void;
  pause: () => void;
  resume: () => void;
  clear: () => void;
  resolve: (accept: boolean) => void;
  transition: () => void;
  checkpoint: () => void;
};
export const createTimer = (
  workspace: string,
  options: { requireOwnership?: boolean } = {},
) => {
  const requireOwnership = options.requireOwnership ?? true;
  let generation = -1;
  let canPersist = !requireOwnership;
  let rehydrate = async () => {};
  const storage: StateStorage = {
    getItem: (name) => typeof localStorage === "undefined" ? null : localStorage.getItem(name),
    setItem: (name, value) => {
      if (canPersist && typeof localStorage !== "undefined") localStorage.setItem(name, value);
    },
    removeItem: (name) => {
      if (canPersist && typeof localStorage !== "undefined") localStorage.removeItem(name);
    },
  };
  const store = create<TimerState>()(
    persist(
      (set, get) => ({
        config: initialTimer,
        active: null,
        recovered: false,
        timerWritable: !requireOwnership,
        timerLockSupported: null,
        finish: null,
        claimOwnership: async (nextGeneration, lockSupported) => {
          generation = nextGeneration;
          canPersist = false;
          await rehydrate();
          if (generation !== nextGeneration) return false;
          canPersist = true;
          set({ timerWritable: true, timerLockSupported: lockSupported });
          return true;
        },
        releaseOwnership: (ownerGeneration) => {
          if (generation !== ownerGeneration) return;
          generation = -1;
          canPersist = false;
          set({ timerWritable: false, timerLockSupported: null });
        },
        freeze: () => {
          if (requireOwnership && !canPersist) return;
          const { active, recovered, finish } = get();
          if (!active || recovered || finish) return;
          const draft = freezeSession(active, Date.now(), performance.now());
          get().pause();
          set({ finish: draft });
        },
        updateFinish: (patch) => {
          if (requireOwnership && !canPersist) return;
          set((state) => ({
            finish: state.finish ? { ...state.finish, ...patch } : null,
          }));
        },
        setConfig: (v) => {
          if (requireOwnership && !canPersist) return;
          set((s) => ({ config: { ...s.config, ...v } }));
        },
        start: (workspace) => {
          if (requireOwnership && !canPersist) return;
          const { config, active } = get();
          if (active || !config.subject) return;
          const { id } = makeBase();
          const now = Date.now();
          set({
            active: {
              ...config,
              id,
              workspace,
              started: now,
              accumulated: 0,
              spans: [],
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
          if (requireOwnership && !canPersist) return;
          const a = get().active;
          if (!a || a.runMono === null) return;
          const mono = performance.now();
          set({
            active: {
              ...a,
              spans: focusSpans(a, Math.max(0, mono - a.runMono)),
              accumulated:
                a.phase === "focus"
                  ? cap(a, elapsed(a, mono))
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
          if (requireOwnership && !canPersist) return;
          const a = get().active;
          if (!a || get().finish || a.runMono !== null) return;
          const now = Date.now();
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
        clear: () => {
          if (requireOwnership && !canPersist) return;
          set({ active: null, recovered: false, finish: null });
        },
        resolve: (accept) => {
          if (requireOwnership && !canPersist) return;
          const a = get().active;
          if (a)
            set({ active: recover(a, Date.now(), accept), recovered: false });
        },
        checkpoint: () => {
          if (requireOwnership && !canPersist) return;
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
                spans: focusSpans(a, Math.max(0, mono - a.runMono)),
                accumulated: cap(a, elapsed(a, mono)),
                runMono: mono,
                runWall: wall,
              },
            });
        },
        transition: () => {
          if (requireOwnership && !canPersist) return;
          const a = get().active;
          if (
            !a ||
            get().recovered ||
            a.runMono === null ||
            a.mode === "Stopwatch"
          )
            return;
          const now = Date.now(),
            mono = performance.now();
          if (
            a.phase === "focus" &&
            elapsed(a, mono) >= a.roundStart + a.focus * 60000
          ) {
            if (a.mode === "Countdown") {
              get().pause();
              return;
            }
            set({
              active: {
                ...a,
                spans: focusSpans(a, Math.max(0, mono - a.runMono)),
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
        storage: createJSONStorage(() => storage),
        skipHydration: requireOwnership,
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
          return {
            ...current,
            ...previous,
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
  rehydrate = () => store.persist.rehydrate();
  return store;
};
