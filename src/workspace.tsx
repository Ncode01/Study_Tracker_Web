import { memoryOnly, unsavedNotes } from "./note-drafts";
import { MarkQueue } from "./marks";
import { dayKey } from "./calculations";
import { prepareImport, writeImport, type ImportMode, type ImportPlan } from "./backup";
import { validatePlanChanges, checkCollision, recoveryRemaining } from "./planning";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useState,
  useMemo,
  useRef,
  useLayoutEffect,
  type FormEvent,
  type ReactNode,
} from "react";
import { Eye, EyeOff } from "lucide-react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import {
  accounts,
  auth,
  cloudRepository,
  firestore,
  isUsername,
  validateSave,
  type Snapshot,
  type ReviewInput,
  type Correction,
} from "./store";
import {
  decodeLiveActive,
  getWebDeviceId,
  pushLiveTimerTransition,
  subscribeLiveTimer,
  type LiveFinishMeta,
  type LiveTimerDoc,
  type LiveTimerStatus,
} from "./live-timer-sync";
import { createTimer, type Active } from "./timer";
import { TimerTabOwnership, type TimerOwnershipResult } from "./timer-ownership";
import {
  hasTopicHistory,
  isTemporarySubjectId,
  itemsOf,
  topicReferences,
  validateGraph,
  type Item,
  type EditorKind,
} from "./domain";
import {
  workspaceItems,
  defaultPreferences,
  LessonIndex,
  TopicIndex,
  learningStatus,
} from "./al";
import { validateJourneyPlan, type JourneyWorkIntent } from "./journey-planning";

export type Draft = {
  kind: EditorKind;
  record?: Item;
  defaults?: Record<string, unknown>;
};
type Workspace = {
  marks: MarkQueue;
  items: Item[];
  allRecords: Item[];
  invalid: Snapshot["invalid"];
  sync: "Offline" | "Cached" | "Saving" | "Synced" | "Error";
  syncError: string;
  subjects: Item<"subject">[];
  topics: TopicIndex;
  lessons: LessonIndex;
  prefs: Item<"preferences">;
  save: (item: Item, baseline?: Item | null) => Promise<void>;
  saveAcademic: (items: Item[], baselines: Item[]) => Promise<void>;
  saveLesson: (
    lesson: Item<"lesson">,
    baseline?: Item<"lesson">,
  ) => Promise<void>;
  saveExam: (exam: Item<"exam">, baseline?: Item<"exam">) => Promise<void>;
  savePreferences: (
    preferences: Item<"preferences">,
    baseline?: Item<"preferences"> | null,
  ) => Promise<void>;
  saveTopicLearning: (
    topic: Item<"topic">,
    learning: NonNullable<Item<"topic">["learning"]>,
  ) => Promise<void>;
  markCatchUp: (ids: string[], topicId: string, done: boolean) => Promise<void>;
  enrollTopic: (input: Omit<ReviewInput, "outcome">) => Promise<void>;
  submitTopicReview: (input: ReviewInput) => Promise<void>;
  correctTopicReview: (input: Correction) => Promise<void>;
  undoEnrollment: (topic: Item<"topic">) => Promise<void>;
  changeReviewDate: (topic: Item<"topic">, date: string) => Promise<void>;
  archiveTopics: (ids: string[]) => Promise<void>;
  saveMarks: (
    changes: Item<"lesson" | "topic" | "task">[],
    baselines: Item[],
  ) => Promise<void>;
  saveJourneyPlan: (changes: Item[], baselines: Item[], intent: JourneyWorkIntent) => Promise<void>;
  removeRecord: (
    record: Item<"lesson" | "assessment" | "note">,
  ) => Promise<void>;
  applyPlan: (changes: Item<"task">[], baselines: Item[]) => Promise<void>;
  orderPlan: (ordered: Item<"task">[]) => Promise<void>;
  remove: (ids: string[]) => Promise<void>;
  importItems: (input: unknown, mode?: ImportMode) => Promise<{
    saved: number;
    plan: ImportPlan;
  }>;
  populate: (input: unknown, approved: Item[]) => Promise<number>;
  edit: (
    kind: EditorKind,
    defaults?: Record<string, unknown>,
    record?: Item,
  ) => void;
  user: User;
  useTimer: ReturnType<typeof createTimer>;
  timerOwnership: TimerOwnershipResult["status"];
  retryTimerOwnership: () => void;
  webDeviceId: string;
  liveTimerSync: "off" | "synced" | "syncing" | "offline" | "error";
  remoteTimerMeta: {
    updatedBy: string;
    updatedByLabel: "Web" | "Android";
    status: LiveTimerStatus;
    finishMeta: LiveFinishMeta | null;
  } | null;
  pushLiveTimer: (options?: {
    status?: LiveTimerStatus;
    active?: Active | null;
    finishMeta?: LiveFinishMeta | null;
    skipIf?: (current: LiveTimerDoc | null) => boolean;
  }) => void;
  takeOverRemoteFinish: () => void;
  username: keyof typeof accounts;
  logout: () => Promise<void>;
};
const Context = createContext<Workspace | null>(null);
export function useWorkspace() {
  const value = useContext(Context);
  if (!value) throw new Error("Missing workspace");
  return value;
}
export function useOnline() {
  const [online, set] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => set(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}
type WorkspaceProps = {
  children: ReactNode;
  editor: (draft: Draft, close: () => void) => ReactNode;
};

export function WorkspaceProvider(props: WorkspaceProps) {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(Boolean(auth));

  useEffect(
    () =>
      auth
        ? onAuthStateChanged(auth, (currentUser) => {
            setUser(currentUser);
            setChecking(false);
          })
        : undefined,
    [],
  );

  if (checking)
    return <div className="gate signin-shell">Restoring your workspace…</div>;

  const username = user?.email?.split("@")[0] ?? "";
  if (
    user &&
    isUsername(username) &&
    accounts[username].uid === user.uid &&
    accounts[username].email === user.email
  ) {
    return (
      <SignedInWorkspace
        key={user.uid}
        user={user}
        username={username}
        {...props}
      />
    );
  }

  return (
    <SignIn key={user?.uid ?? "signed-out"} unauthorized={Boolean(user)} />
  );
}

function SignIn({ unauthorized }: { unauthorized: boolean }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const passwordId = useId();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth || busy) return;
    const form = new FormData(event.currentTarget);
    const username = String(form.get("username") ?? "")
      .trim()
      .toLowerCase();
    if (!isUsername(username) || !accounts[username].uid) {
      setError("Incorrect username or password.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await signInWithEmailAndPassword(
        auth,
        accounts[username].email,
        String(form.get("password") ?? ""),
      );
    } catch (error) {
      const code = (error as { code?: string }).code;
      setError(
        code === "auth/network-request-failed"
          ? "Unable to reach Firebase. Check your connection and try again."
          : "Unable to sign in. Check your username and password.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="gate signin-shell">
      <div className="panel gate-card signin-card">
        <div className="eyebrow">STUDYFORGE</div>
        <h1>Sign in</h1>
        {error && <p role="alert">{error}</p>}
        {!auth || !accounts.nadula.uid || !accounts.hesara.uid ? (
          <p role="alert">
            Firebase sign-in is unavailable. Check the workspace configuration.
          </p>
        ) : unauthorized ? (
          <>
            <p role="alert">
              This account does not have a StudyForge workspace.
            </p>
            <button
              type="button"
              className="primary"
              onClick={() =>
                auth &&
                void signOut(auth).catch(() =>
                  setError("Unable to sign out. Please try again."),
                )
              }
            >
              Sign out
            </button>
          </>
        ) : (
          <form className="sign-in-form" onSubmit={submit}>
            <label>
              Username
              <input
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="next"
                required
              />
            </label>
            <div className="sf-field">
              <label htmlFor={passwordId}>Password</label>
              <div className="password-field">
                <input
                  id={passwordId}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>
            <button className="primary" type="submit" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function useRecords<K extends Item["kind"]>(items: Item[], kind: K) {
  const last = useRef<Item<K>[]>([]);
  const subset = useMemo(() => {
    const next = itemsOf(items, kind);
    return next.length === last.current.length &&
      next.every((item, i) => item === last.current[i])
      ? last.current
      : next;
  }, [items, kind]);
  useLayoutEffect(() => {
    last.current = subset;
  }, [subset]);
  return subset;
}

function SignedInWorkspace({
  children,
  editor,
  user,
  username,
}: WorkspaceProps & { user: User; username: keyof typeof accounts }) {
  const [useTimer] = useState(() => createTimer(user.uid, { requireOwnership: true }));
  const ownership = useRef<TimerTabOwnership | null>(null);
  if (!ownership.current) ownership.current = new TimerTabOwnership();
  const [timerOwnership, setTimerOwnership] = useState<TimerOwnershipResult["status"]>("checking");
  const [ownershipAttempt, setOwnershipAttempt] = useState(0);
  const [repo] = useState(() => cloudRepository(user.uid));
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const online = useOnline();
  const [webDeviceId] = useState(() => getWebDeviceId());
  const [liveTimerSync, setLiveTimerSync] = useState<
    "off" | "synced" | "syncing" | "offline" | "error"
  >(firestore ? "syncing" : "off");
  const [remoteTimerMeta, setRemoteTimerMeta] = useState<Workspace["remoteTimerMeta"]>(null);
  const lastRemoteVersionRef = useRef(0);
  const serverClockOffsetRef = useRef(0);
  const topicsRef = useRef<TopicIndex | null>(null);
  const allRecordsRef = useRef<Item[]>([]);

  useEffect(() => {
    let mounted = true;
    let claimGeneration: number | undefined;
    const manager = ownership.current!;
    void (async () => {
      try {
        const result = await manager.acquire(user.uid);
        claimGeneration = result.generation;
        if (!mounted || !manager.isCurrent(result.generation)) return;
        if (result.status === "owner" || result.status === "unsupported") {
          const claimed = await useTimer.getState().claimOwnership(
            result.generation,
            result.status === "owner",
          );
          if (!mounted || !manager.isCurrent(result.generation)) {
            useTimer.getState().releaseOwnership(result.generation);
            return;
          }
          if (!claimed) {
            manager.release(result.generation);
            setTimerOwnership("error");
            return;
          }
        }
        setTimerOwnership(result.status);
      } catch {
        if (claimGeneration !== undefined) {
          useTimer.getState().releaseOwnership(claimGeneration);
          manager.release(claimGeneration);
        }
        if (mounted) setTimerOwnership("error");
      }
    })();
    return () => {
      mounted = false;
      if (claimGeneration !== undefined)
        useTimer.getState().releaseOwnership(claimGeneration);
      manager.release();
    };
  }, [useTimer, user.uid, ownershipAttempt]);

  useEffect(() => {
    setError("");
    return repo.subscribe(setSnapshot, (failure) => setError(String(failure)));
  }, [repo, reload]);

  // Keep refs fresh for live timer listener & push helper (zero re-subscriptions)
  useEffect(() => {
    if (!firestore) return;
    setLiveTimerSync(online ? "syncing" : "offline");
    return subscribeLiveTimer(
      firestore,
      user.uid,
      (remote, meta) => {
        serverClockOffsetRef.current = meta.serverClockOffsetMs;
        if (meta.hasPendingWrites) {
          setLiveTimerSync("syncing");
          return;
        }
        setLiveTimerSync(meta.fromCache ? "offline" : "synced");
        if (!remote) return;
        if (remote.version <= lastRemoteVersionRef.current) return;
        // Skip our own echoed writes (already applied locally before push).
        if (remote.updatedBy === webDeviceId) {
          lastRemoteVersionRef.current = remote.version;
          setRemoteTimerMeta({
            updatedBy: remote.updatedBy,
            updatedByLabel: remote.updatedByLabel,
            status: remote.status,
            finishMeta: remote.finishMeta,
          });
          return;
        }
        lastRemoteVersionRef.current = remote.version;
        setRemoteTimerMeta({
          updatedBy: remote.updatedBy,
          updatedByLabel: remote.updatedByLabel,
          status: remote.status,
          finishMeta: remote.finishMeta,
        });

        const timer = useTimer.getState();
        // If remote says idle, clear local timer only when server-confirmed and not mid-save
        if (remote.status === "idle") {
          if (!meta.fromCache && !timer.finish?.saveStarted) {
            timer.applyRemote(null, null);
          }
          return;
        }
        if (!remote.active) return;

        // Belt-and-suspenders: if this session ID is already saved in records, ignore stale active state
        if (
          allRecordsRef.current.some(
            (r) => r.kind === "session" && r.id === remote.active!.id,
          )
        ) {
          return;
        }

        const decoded = decodeLiveActive(
          remote.active,
          user.uid,
          meta.serverClockOffsetMs,
        );
        if (remote.status === "finished" && remote.finishMeta) {
          const isMe = remote.finishMeta.controller === webDeviceId;
          const nextFinish = isMe
            ? timer.finish && timer.finish.sessionId === decoded.id
              ? timer.finish
              : {
                  sessionId: decoded.id,
                  ended: remote.finishMeta.ended,
                  seconds: remote.finishMeta.seconds,
                  paused: remote.finishMeta.paused,
                }
            : null;
          timer.applyRemote(decoded, nextFinish);
        } else {
          timer.applyRemote(decoded, null);
        }
      },
      () => {
        setLiveTimerSync("error");
      },
    );
  }, [user.uid, webDeviceId, useTimer, online]);

  const pushLiveTimer: Workspace["pushLiveTimer"] = (options) => {
    if (!firestore) return;
    const state = useTimer.getState();
    // Only the timer-owning tab writes to Firestore (prevents multi-tab echo/write waste).
    if (!state.timerWritable) return;
    const active = options && "active" in options ? options.active ?? null : state.active;
    const finish = state.finish;
    const status: LiveTimerStatus =
      options?.status ??
      (!active
        ? "idle"
        : finish
          ? "finished"
          : active.runMono !== null
            ? "running"
            : "paused");
    const finishMeta: LiveFinishMeta | null =
      options && "finishMeta" in options
        ? options.finishMeta ?? null
        : status === "finished" && active && finish
          ? {
              sessionId: active.id,
              ended: finish.ended,
              seconds: finish.seconds,
              paused: finish.paused,
              controller: webDeviceId,
            }
          : null;
    const topicTitle = active?.topic
      ? topicsRef.current?.byId.get(active.topic)?.title
      : undefined;
    setLiveTimerSync(navigator.onLine ? "syncing" : "offline");
    void pushLiveTimerTransition({
      db: firestore,
      uid: user.uid,
      deviceId: webDeviceId,
      status,
      active,
      topicTitle,
      finishMeta,
      skipIf: options?.skipIf,
    })
      .then((version) => {
        if (version !== null) {
          lastRemoteVersionRef.current = Math.max(
            lastRemoteVersionRef.current,
            version,
          );
          setRemoteTimerMeta({
            updatedBy: webDeviceId,
            updatedByLabel: "Web",
            status,
            finishMeta,
          });
        }
        setLiveTimerSync(navigator.onLine ? "synced" : "offline");
      })
      .catch(() => {
        setLiveTimerSync(navigator.onLine ? "error" : "offline");
      });
  };

  const takeOverRemoteFinish = () => {
    const meta = remoteTimerMeta?.finishMeta;
    const state = useTimer.getState();
    if (!meta || !state.active || state.active.id !== meta.sessionId) return;
    const spans = state.active.spans;
    const intervals = spans?.map(([start, end]) => ({
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
    }));
    const represented = intervals?.reduce(
      (sum, s) => sum + Date.parse(s.end) - Date.parse(s.start),
      0,
    );
    const takenFinish = {
      sessionId: meta.sessionId,
      ended: meta.ended,
      seconds: meta.seconds,
      paused: meta.paused,
      studyIntervals:
        represented !== undefined && Math.floor(represented / 1000) === meta.seconds
          ? intervals
          : undefined,
    };
    state.applyRemote(state.active, takenFinish);
    pushLiveTimer({
      status: "finished",
      active: state.active,
      finishMeta: { ...meta, controller: webDeviceId },
    });
  };
  const allRecords = snapshot?.records;
  const items = useMemo(() => workspaceItems(allRecords ?? []), [allRecords]);
  const subjectRecords = useRecords(items, "subject");
  const subjects = useMemo(
    () =>
      subjectRecords
        .filter((item) => !isTemporarySubjectId(item.id))
        .sort((a, b) => a.id.localeCompare(b.id)),
    [subjectRecords],
  );
  const topicRecords = useRecords(items, "topic");
  const lessonRecords = useRecords(items, "lesson");
  const occurrences = useRecords(items, "occurrence");
  const preferences = useRecords(items, "preferences");
  const goals = useRecords(items, "goal");
  const topics = useMemo(() => new TopicIndex(topicRecords), [topicRecords]);
  const lessons = useMemo(
    () => {
      const outcomes = new Map(occurrences.map((entry) => [entry.id, entry.outcome]));
      return new LessonIndex(lessonRecords.map((lesson) => {
        const remaining = recoveryRemaining(lesson, items, true);
        const caughtUpTopicIds = remaining.length || lesson.attendance === "missed" ||
          (lesson.occurrence && outcomes.get(lesson.occurrence) === "missed")
          ? lesson.topicIds.filter((id) => !remaining.includes(id)) : lesson.caughtUpTopicIds;
        if (!lesson.occurrence) return { ...lesson, caughtUpTopicIds };
        const outcome = outcomes.get(lesson.occurrence);
        return {
          ...lesson,
          caughtUpTopicIds,
          attendance: outcome === "attended" || outcome === "missed" ? outcome : "unknown",
        };
      }));
    },
    [lessonRecords, occurrences, items],
  );
  const prefs = useMemo(
    () => preferences[0] ?? defaultPreferences(goals),
    [preferences, goals],
  );
  const [planning, setPlanning] = useState(0);
  const latest = useRef({ topics, allRecords });
  const [marks] = useState(
    () =>
      new MarkQueue(user.uid, async (write) => {
        if (!navigator.onLine || auth?.currentUser?.uid !== user.uid)
          throw Error("Reconnect to this account and retry.");
        const { topics, allRecords } = latest.current;
        if (!allRecords || write.topics.some((t) => !topics.leafIds.has(t.id)))
          throw Error("Check the active topics in your selection.");
        const ids = new Set([...write.before, ...write.after].map((i) => i.id));
        const changes = write.after.map((i) => {
          const active = topics.byId.get(i.id);
          return i.kind === "topic" && active
            ? { ...active, learning: i.learning, status: i.status }
            : i;
        });
        validateGraph(
          [...allRecords.filter((i) => !ids.has(i.id)), ...changes],
          changes,
          allRecords,
        );
        await repo.commitMark(write);
      }),
  );
  useLayoutEffect(() => {
    latest.current = { topics, allRecords };
    topicsRef.current = topics;
    allRecordsRef.current = allRecords ?? [];
    marks.update(
      allRecords ?? [],
      Boolean(online && !error && snapshot && !snapshot.fromCache),
      !snapshot?.pending,
    );
    return () => marks.pause();
  }, [marks, allRecords, topics, snapshot, online, error]);
  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => {
      if (!planning && !marks.snapshot().length && !memoryOnly(user.uid))
        return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [marks, planning]);
  if (!snapshot || !allRecords)
    return (
      <div className="gate signin-shell">
        {error ? (
          <div className="panel gate-card signin-card sf-stack">
            <div className="eyebrow">STUDYFORGE</div>
            <h1>Unable to open workspace</h1>
            <p role="alert">{error}</p>
            <div className="actions">
              <button
                type="button"
                className="primary"
                onClick={() => setReload((x) => x + 1)}
              >
                Retry
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  auth &&
                  void signOut(auth).catch(() =>
                    setError("Unable to sign out. Please try again."),
                  )
                }
              >
                Sign out
              </button>
            </div>
          </div>
        ) : username === "nadula" ? (
          "Opening Trululu…"
        ) : (
          "Opening your study lab…"
        )}
      </div>
    );
  const sync = error
    ? "Error"
    : !online
      ? "Offline"
      : snapshot.fromCache
        ? "Cached"
        : snapshot.pending || planning
          ? "Saving"
          : "Synced";
  const ensureWritable = () => {
    if (
      !navigator.onLine ||
      sync === "Offline" ||
      sync === "Cached" ||
      sync === "Error"
    )
      throw new Error(
        "Connect to " +
          (username === "nadula" ? "Trululu" : "StudyForge") +
          " to save changes.",
      );
  };
  const save: Workspace["save"] = async (
    item,
    baseline = allRecords.find((entry) => entry.id === item.id),
  ) => {
    ensureWritable();
    const current =
      baseline && allRecords.find((entry) => entry.id === item.id);
    const candidate =
      item.kind === "topic" && current?.kind === "topic"
        ? {
            ...item,
            schedule: current.schedule,
            revisionSeq: current.revisionSeq,
          }
        : item;
    validateSave(candidate, allRecords);
    if (
      username === "nadula" &&
      ((item.kind === "task" &&
        item.startMinute !== undefined &&
        (baseline?.kind !== "task" ||
          baseline.startMinute !== item.startMinute ||
          baseline.slotMinutes !== item.slotMinutes ||
          baseline.date !== item.date)) ||
        (item.kind === "block" && item.category))
    )
      checkCollision(items, item);
    await repo.put(item, baseline ?? undefined);
  };
  const submitTopicReview: Workspace["submitTopicReview"] = async (input) => {
    ensureWritable();
    const topic = topics.byId.get(input.topicId);
    if (!topic || topic.archived || topics.children.has(topic.id))
      throw new Error("Choose an active topic without subtopics.");
    if (input.session) {
      const existing = allRecords.find((item) => item.id === input.session?.id);
      validateSave(
        existing?.kind === "session" && existing.reviewId === input.eventId
          ? existing
          : input.session,
        allRecords,
      );
    }
    await repo.commitReview(input);
  };
  const value: Workspace = {
    marks,
    items,
    allRecords,
    invalid: snapshot.invalid,
    sync,
    syncError: error,
    subjects,
    topics,
    lessons,
    prefs,
    user,
    username,
    useTimer,
    timerOwnership,
    retryTimerOwnership: () => {
      setTimerOwnership("checking");
      setOwnershipAttempt((attempt) => attempt + 1);
    },
    webDeviceId,
    liveTimerSync,
    remoteTimerMeta,
    pushLiveTimer,
    takeOverRemoteFinish,
    save,
    saveAcademic: async (changes, baselines) => {
      ensureWritable();
      const byId = new Map(allRecords.map((item) => [item.id, item]));
      for (const item of changes) byId.set(item.id, item);
      validateGraph([...byId.values()], changes, allRecords);
      await repo.commitChanges(changes, baselines);
    },
    edit: (kind, defaults, record) => setDraft({ kind, defaults, record }),
    logout: async () => {
      if (planning)
        throw Error("Wait for the plan to sync before signing out.");
      if (marks.snapshot().some((o) => o.state !== "failed"))
        throw Error(
          "Wait for marks to finish syncing or resolve failed changes before signing out.",
        );
      if (
        marks.snapshot().length &&
        !confirm("Discard unsaved marks and sign out?")
      )
        return;
      if (
        unsavedNotes(user.uid) &&
        !confirm(
          memoryOnly(user.uid)
            ? "Some notes only exist in memory. Sign out without saving them?"
            : "Unsaved notes will remain in this tab for this account only. Sign out?",
        )
      )
        return;
      marks.pause();
      try {
        if (auth) await signOut(auth);
      } catch (e) {
        marks.update(allRecords, sync === "Synced");
        throw e;
      }
    },
    saveLesson: async (lesson, baseline) => {
      if (lesson.date > dayKey())
        throw Error("Use today or an earlier Colombo date for a lesson.");
      await save(lesson, baseline);
    },
    saveExam: save,
    savePreferences: save,
    saveTopicLearning: (topic, learning) =>
      save({ ...topic, learning, status: learningStatus(learning) }, topic),
    enrollTopic: (input) => submitTopicReview({ ...input, outcome: "Learned" }),
    submitTopicReview,
    correctTopicReview: async (input) => {
      ensureWritable();
      await repo.correctReview(input);
    },
    changeReviewDate: async (topic, date) => {
      ensureWritable();
      await repo.changeReviewDate(topic, date);
    },
    undoEnrollment: async (topic) => {
      ensureWritable();
      await repo.undoEnrollment(topic);
    },
    markCatchUp: async (ids, topicId, done) => {
      ensureWritable();
      await repo.catchUp(ids, topicId, done);
    },
    remove: async (ids) => {
      ensureWritable();
      const removed = new Set(ids);
      const remaining = allRecords.filter((item) => !removed.has(item.id));
      const removedTopics = new Set(
        itemsOf(allRecords, "topic")
          .filter((topic) => removed.has(topic.id))
          .map((topic) => topic.id),
      );
      if (
        remaining.some((item) =>
          topicReferences(item).some((id) => removedTopics.has(id)),
        ) ||
        itemsOf(allRecords, "topic").some(
          (topic) => removedTopics.has(topic.id) && hasTopicHistory(topic),
        )
      )
        throw new Error("This topic has study history. Archive it instead.");
      validateGraph(remaining, [], allRecords);
      const baseline = allRecords.filter((item) => removed.has(item.id));
      if (baseline.length !== removed.size)
        throw Error("The selection changed. Refresh the records and try again.");
      await repo.commitChanges([], baseline, ids);
    },
    saveMarks: async (changes, baselines) => {
      ensureWritable();
      const ids = new Set(changes.map((item) => item.id));
      if (ids.size !== changes.length) throw Error("Duplicate changes.");
      const next = [
        ...allRecords.filter((item) => !ids.has(item.id)),
        ...changes,
      ];
      validateGraph(next, changes, allRecords);
      setPlanning((n) => n + 1);
      try {
        await repo.commitChanges(changes, baselines);
        if (changes.every((i) => i.kind === "task"))
          await marks.waitForTasks(ids);
      } finally {
        setPlanning((n) => n - 1);
      }
    },
    saveJourneyPlan: async (changes, baselines, intent) => {
      ensureWritable();
      const ids = new Set(changes.map((item) => item.id));
      if (ids.size !== changes.length) throw Error("Duplicate changes.");
      validateJourneyPlan(changes, baselines, allRecords, intent);
      const next = [...allRecords.filter((item) => !ids.has(item.id)), ...changes];
      validateGraph(next, changes, allRecords);
      setPlanning((n) => n + 1);
      try {
        await repo.commitChanges(changes, baselines, [], false, intent);
        if (changes.every((item) => item.kind === "task"))
          await marks.waitForTasks(ids);
      } finally {
        setPlanning((n) => n - 1);
      }
    },
    removeRecord: async (record) => {
      ensureWritable();
      validateGraph(
        allRecords.filter((item) => item.id !== record.id),
        [],
        allRecords,
      );
      await repo.commitChanges([], [record], [record.id]);
    },
    applyPlan: async (changes, baselines) => {
      ensureWritable();
      if (useTimer.getState().active)
        throw Error("Finish your timer before applying a plan.");
      validatePlanChanges(items, changes, baselines, new Date());
      await repo.applyPlan(changes, baselines);
    },
    orderPlan: async (ordered) => {
      ensureWritable();
      await repo.orderPlan(ordered);
    },
    archiveTopics: async (ids) => {
      ensureWritable();
      const archived = new Set(ids);
      const records = allRecords.map((item): Item =>
        item.kind === "topic" && archived.has(item.id)
          ? { ...item, archived: true }
          : item,
      );
      const changes = records.filter((item) => archived.has(item.id));
      validateGraph(records, changes, allRecords);
      await repo.commitChanges(changes, allRecords.filter((item) => archived.has(item.id)));
    },
    importItems: async (input, mode) => {
      ensureWritable();
      const current = await repo.readForImport();
      if (mode === "restore" && current.invalid.length)
        throw Error("This workspace contains unreadable records. Save their raw recovery file before merging.");
      const plan = prepareImport(input, current.records, mode);
      const unreadable = new Set(current.invalid.map(({ id }) => id));
      if (plan.fresh.some((item) => unreadable.has(item.id)))
        throw Error("An unreadable workspace record shares an ID with the backup. Export its original data before resolving the conflict.");
      const preflight = {
        expected: new Map([...current.records, ...plan.fresh].map((item) => [item.id, item])),
        historicalAssessmentLinks: plan.historicalAssessmentLinks,
      };
      const saved = await writeImport(plan, (group) =>
        repo.batch(group, preflight),
      );
      return { plan, saved };
    },
    populate: async (input, approved) => {
      ensureWritable();
      return repo.populate(input, username, approved);
    },
  };
  return (
    <Context.Provider value={value}>
      {timerOwnership === "other" && (
        <div role="alert" className="error">
          Timer is controlled in another tab. Close or sign out of that tab, then retry here.
          <button className="secondary" onClick={() => {
            setTimerOwnership("checking");
            setOwnershipAttempt((attempt) => attempt + 1);
          }}>
            Retry timer control
          </button>
        </div>
      )}
      {timerOwnership === "unsupported" && (
        <div role="status" className="error">
          This browser cannot protect timer drafts across tabs. Use one tab for Focus to avoid draft conflicts.
        </div>
      )}
      {timerOwnership === "error" && (
        <div role="alert" className="error">
          Timer ownership could not be checked. Retry before using Focus.
          <button className="secondary" onClick={() => {
            setTimerOwnership("checking");
            setOwnershipAttempt((attempt) => attempt + 1);
          }}>
            Retry timer control
          </button>
        </div>
      )}
      {children}
      {draft && editor(draft, () => setDraft(null))}
    </Context.Provider>
  );
}
