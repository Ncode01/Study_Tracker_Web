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

function pausedAt(active: Active, wall: number, mono: number): Active {
  if (active.runMono === null) return active;
  const additional = Math.max(0, mono - active.runMono);
  return {
    ...active,
    spans: focusSpans(active, additional),
    accumulated: active.phase === "focus" ? cap(active, elapsed(active, mono)) : active.accumulated,
    paused: active.paused + (active.phase === "break" ? additional : 0),
    runWall: null,
    runMono: null,
    pauseWall: wall,
  };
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
  reviewSave?: {
    expected: number;
    outcome: Item<"topicReview">["outcome"];
    session: Item<"session">;
  };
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
  switchMode: (mode: Mode) => void;
  updateContext: (
    patch: Partial<
      Pick<
        TimerConfig,
        "subject" | "topic" | "purpose" | "goal" | "revisionExpected" | "reviewCycle"
      >
    >,
  ) => void;
  adjustFocus: (deltaMinutes: number) => void;
  adjustRest: (deltaMinutes: number) => void;
  switchPhase: (phase: Phase) => void;
  resumeFromFinish: () => void;
  applyRemote: (active: Active | null, finish: FinishDraft | null) => void;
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
  let hasHydrated = () => false;
  let hydrationFailure: unknown;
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
          hydrationFailure = undefined;
          set({
            config: initialTimer,
            active: null,
            finish: null,
            recovered: false,
            timerWritable: false,
            timerLockSupported: null,
          });
          await rehydrate();
          if (generation !== nextGeneration) return false;
          if (hydrationFailure !== undefined) {
            const detail =
              hydrationFailure instanceof Error
                ? hydrationFailure.message
                : String(hydrationFailure);
            throw new Error(
              `The saved timer draft could not be read safely: ${detail}. It was left unchanged.`,
              { cause: hydrationFailure },
            );
          }
          if (!hasHydrated())
            throw new Error("The saved timer draft could not be read safely. It was left unchanged.");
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
          const wall = Date.now();
          const mono = performance.now();
          const draft = freezeSession(active, wall, mono);
          set({ active: pausedAt(active, wall, mono), finish: draft });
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
          const { active, recovered, finish } = get();
          if (!active || recovered || finish || active.runMono === null) return;
          set({ active: pausedAt(active, Date.now(), performance.now()) });
        },
        resume: () => {
          if (requireOwnership && !canPersist) return;
          const a = get().active;
          if (!a || get().finish || get().recovered || a.runMono !== null) return;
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
        switchMode: (nextMode) => {
          if (requireOwnership && !canPersist) return;
          const a = get().active;
          if (!a || get().finish) {
            set((s) => ({
              config: {
                ...s.config,
                mode: nextMode,
                focus: nextMode === "Pomodoro" ? 25 : s.config.focus === 25 ? 60 : s.config.focus,
                rest: Math.max(1, Math.min(60, s.config.rest || 5)),
              },
            }));
            return;
          }
          const nextFocus = nextMode === "Pomodoro" ? 25 : a.focus === 25 ? 60 : a.focus;
          const nextRest = Math.max(1, Math.min(60, a.rest || 5));
          if (a.phase === "break" && nextMode !== "Pomodoro") {
            const now = Date.now();
            const mono = performance.now();
            const additional = a.runMono === null ? 0 : Math.max(0, mono - a.runMono);
            const pauseGap = a.pauseWall === null ? 0 : Math.max(0, now - a.pauseWall);
            set({
              active: {
                ...a,
                mode: nextMode,
                phase: "focus",
                focus: nextFocus,
                rest: nextRest,
                roundStart: a.accumulated,
                paused: a.paused + pauseGap + additional,
                runWall: a.runMono === null ? null : now,
                runMono: a.runMono === null ? null : mono,
                pauseWall: a.runMono === null ? now : null,
              },
            });
            return;
          }
          set({
            active: {
              ...a,
              mode: nextMode,
              phase: nextMode === "Pomodoro" ? a.phase : "focus",
              focus: nextFocus,
              rest: nextRest,
            },
          });
        },
        updateContext: (patch) => {
          if (requireOwnership && !canPersist) return;
          const a = get().active;
          if (!a || get().finish || get().recovered) return;
          const nextSubject = patch.subject ?? a.subject;
          const hasTopic = "topic" in patch;
          const nextTopic = hasTopic ? patch.topic : a.topic;
          const nextPurpose = "purpose" in patch ? patch.purpose : a.purpose;
          const contextChanged = nextSubject !== a.subject || nextTopic !== a.topic;
          set({
            active: {
              ...a,
              subject: nextSubject,
              topic: nextTopic,
              purpose: nextPurpose,
              goal: patch.goal ?? a.goal,
              ...(contextChanged
                ? {
                    task: undefined,
                    planId: undefined,
                    block: undefined,
                    work: undefined,
                    revisionExpected: patch.revisionExpected,
                    reviewCycle: patch.reviewCycle,
                  }
                : {
                    ...("revisionExpected" in patch
                      ? { revisionExpected: patch.revisionExpected }
                      : {}),
                    ...("reviewCycle" in patch
                      ? { reviewCycle: patch.reviewCycle }
                      : nextPurpose !== "Revising"
                        ? { reviewCycle: undefined }
                        : {}),
                  }),
            },
          });
        },
        adjustFocus: (deltaMinutes) => {
          if (requireOwnership && !canPersist) return;
          const a = get().active;
          if (!a || get().finish) {
            set((s) => ({
              config: {
                ...s.config,
                focus: Math.max(1, Math.min(360, s.config.focus + deltaMinutes)),
              },
            }));
            return;
          }
          const nextFocus = Math.max(1, Math.min(360, a.focus + deltaMinutes));
          set({
            active: {
              ...a,
              focus: nextFocus,
            },
          });
        },
        adjustRest: (deltaMinutes) => {
          if (requireOwnership && !canPersist) return;
          const a = get().active;
          if (!a || get().finish) {
            set((s) => ({
              config: {
                ...s.config,
                rest: Math.max(1, Math.min(60, s.config.rest + deltaMinutes)),
              },
            }));
            return;
          }
          const nextRest = Math.max(1, Math.min(60, a.rest + deltaMinutes));
          set({
            active: {
              ...a,
              rest: nextRest,
            },
          });
        },
        switchPhase: (nextPhase) => {
          if (requireOwnership && !canPersist) return;
          const a = get().active;
          if (!a || get().recovered) return;
          if (a.phase === nextPhase && !get().finish) {
            if (a.runMono === null) get().resume();
            return;
          }
          const now = Date.now();
          const mono = performance.now();
          const additional = a.runMono === null ? 0 : Math.max(0, mono - a.runMono);
          const pauseGap = a.pauseWall === null ? 0 : Math.max(0, now - a.pauseWall);
          const spans =
            a.phase === "focus" && a.runMono !== null
              ? focusSpans(a, additional)
              : a.spans;
          const nextAccumulated =
            a.phase === "focus" && a.runMono !== null
              ? cap(a, elapsed(a, mono))
              : a.accumulated;
          const nextPaused =
            a.paused +
            pauseGap +
            (a.phase === "break" && a.runMono !== null ? additional : 0);
          set({
            finish: null,
            active: {
              ...a,
              spans,
              accumulated: nextAccumulated,
              paused: nextPaused,
              phase: nextPhase,
              roundStart: nextPhase === "focus" ? nextAccumulated : a.roundStart,
              runWall: now,
              runMono: mono,
              pauseWall: null,
            },
          });
        },
        resumeFromFinish: () => {
          if (requireOwnership && !canPersist) return;
          const a = get().active;
          if (!a || get().recovered) return;
          const now = Date.now();
          const mono = performance.now();
          set({
            finish: null,
            active:
              a.runMono !== null
                ? a.phase === "break"
                  ? {
                      ...a,
                      phase: "focus",
                      roundStart: a.accumulated,
                      paused: a.paused + Math.max(0, mono - a.runMono),
                      runWall: now,
                      runMono: mono,
                    }
                  : a
                : {
                    ...a,
                    phase: "focus",
                    roundStart: a.phase === "break" ? a.accumulated : a.roundStart,
                    paused:
                      a.paused +
                      (a.pauseWall === null ? 0 : Math.max(0, now - a.pauseWall)),
                    pauseWall: null,
                    runWall: now,
                    runMono: mono,
                  },
          });
        },
        applyRemote: (active, finish) => {
          set({
            active,
            finish,
            recovered: false,
          });
        },
        clear: () => {
          if (requireOwnership && !canPersist) return;
          set({ active: null, recovered: false, finish: null });
        },
        resolve: (accept) => {
          if (requireOwnership && !canPersist) return;
          const a = get().active;
          if (a && get().recovered && !get().finish)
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
                runWall: a.runWall + Math.max(0, mono - a.runMono),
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
                paused: a.paused + Math.max(0, mono - a.runMono),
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
        onRehydrateStorage: () => {
          const hydrationGeneration = generation;
          return (_state, error) => {
            if (error && generation === hydrationGeneration)
              hydrationFailure = error;
          };
        },
        partialize: (s) => ({
          config: s.config,
          active: s.active,
          finish: s.finish,
        }),
        merge: (stored, current) => {
          const validateStored = (value: unknown, legacy = false) => {
            if (!value || typeof value !== "object")
              throw new Error("The saved timer draft is malformed.");
            const candidate = value as Partial<Pick<TimerState, "config" | "active" | "finish">>;
            if (
              !("active" in candidate) ||
              (!legacy && !("finish" in candidate)) ||
              !candidate.config ||
              typeof candidate.config !== "object" ||
              typeof candidate.config.track !== "string" ||
              typeof candidate.config.subject !== "string" ||
              typeof candidate.config.goal !== "string" ||
              !["Stopwatch", "Countdown", "Pomodoro"].includes(candidate.config.mode) ||
              !Number.isFinite(candidate.config.focus) ||
              candidate.config.focus < 1 ||
              !Number.isFinite(candidate.config.rest) ||
              candidate.config.rest < 1
            )
              throw new Error("The saved timer configuration is malformed.");
            if (candidate.active !== null && candidate.active !== undefined) {
              const active = candidate.active;
              if (
                typeof active.id !== "string" ||
                !active.id ||
                active.workspace !== workspace ||
                typeof active.subject !== "string" ||
                typeof active.track !== "string" ||
                !Number.isFinite(active.started) ||
                !Number.isFinite(active.accumulated) ||
                active.accumulated < 0 ||
                !Number.isFinite(active.paused) ||
                active.paused < 0 ||
                !Number.isFinite(active.roundStart) ||
                active.roundStart < 0 ||
                active.roundStart > active.accumulated ||
                !(active.phase === "focus" || active.phase === "break") ||
                !["Stopwatch", "Countdown", "Pomodoro"].includes(active.mode) ||
                !(active.runWall === null || Number.isFinite(active.runWall)) ||
                !(active.runMono === null || Number.isFinite(active.runMono)) ||
                !(active.pauseWall === null || Number.isFinite(active.pauseWall)) ||
                ((active.runWall === null) !== (active.runMono === null)) ||
                !Number.isFinite(active.focus) ||
                active.focus < 1 ||
                !Number.isFinite(active.rest) ||
                active.rest < 1 ||
                (active.spans !== undefined &&
                  (!Array.isArray(active.spans) ||
                    active.spans.some(
                      (span, index, spans) =>
                        !Array.isArray(span) ||
                        span.length !== 2 ||
                        !Number.isFinite(span[0]) ||
                        !Number.isFinite(span[1]) ||
                        span[1] < span[0] ||
                        span[0] < (spans[index - 1]?.[1] ?? active.started),
                    )))
              )
                throw new Error("The saved timer belongs to a different workspace or is malformed.");
            }
            if (candidate.finish !== null && candidate.finish !== undefined) {
              if (
                !candidate.active ||
                candidate.finish.sessionId !== candidate.active.id ||
                typeof candidate.finish.ended !== "string" ||
                !Number.isFinite(Date.parse(candidate.finish.ended)) ||
                !Number.isFinite(candidate.finish.seconds) ||
                candidate.finish.seconds < 1 ||
                !Number.isFinite(candidate.finish.paused) ||
                candidate.finish.paused < 0
              )
                throw new Error("The saved finish draft does not match its active timer.");
            }
            return {
              config: candidate.config,
              active: candidate.active ?? null,
              finish: candidate.finish ?? null,
            } as Pick<TimerState, "config" | "active" | "finish">;
          };
          let previous = stored === undefined ? undefined : validateStored(stored);
          if (stored === undefined && typeof localStorage !== "undefined") {
            let legacy: unknown;
            try {
              const rawLegacy = localStorage.getItem("studyforge-timer");
              if (rawLegacy !== null) legacy = JSON.parse(rawLegacy)?.state;
            } catch {
              // This shared legacy key cannot be attributed when unreadable.
            }
            if (
              legacy &&
              typeof legacy === "object" &&
              (legacy as { active?: { workspace?: unknown } }).active?.workspace === workspace
            ) {
              previous = validateStored(legacy, true);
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
  hasHydrated = () => store.persist.hasHydrated();
  const directSetState = store.setState;
  store.setState = (partial, replace) => {
    if (requireOwnership && !canPersist) return;
    if (replace === true) return directSetState(partial as TimerState, true);
    return directSetState(
      partial as
        | TimerState
        | Partial<TimerState>
        | ((state: TimerState) => TimerState | Partial<TimerState>),
      false,
    );
  };
  return store;
};
