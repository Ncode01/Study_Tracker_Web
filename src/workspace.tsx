import { validatePlanChanges, checkCollision } from "./planning";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useMemo,
  useRef,
  useLayoutEffect,
  type FormEvent,
  type ReactNode,
} from "react";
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
  isUsername,
  validateSave,
  type Snapshot,
  type ReviewInput,
  type Correction,
} from "./store";
import { createTimer } from "./timer";
import {
  itemsOf,
  prepareImport,
  topicReferences,
  validateGraph,
  type Item,
  type EditorKind,
} from "./domain";
import {
  alItems,
  defaultPreferences,
  LessonIndex,
  TopicIndex,
  learningStatus,
} from "./al";

export type Draft = {
  kind: EditorKind;
  record?: Item;
  defaults?: Record<string, unknown>;
};
type Workspace = {
  items: Item[];
  allRecords: Item[];
  invalid: Snapshot["invalid"];
  sync: "Offline" | "Cached" | "Saving" | "Synced" | "Error";
  syncError: string;
  topics: TopicIndex;
  lessons: LessonIndex;
  prefs: Item<"preferences">;
  save: (item: Item, baseline?: Item | null) => Promise<void>;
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
  archiveTopics: (ids: string[]) => Promise<void>;
  saveMarks: (
    changes: Item<"lesson" | "topic" | "task">[],
    baselines: Item[],
  ) => Promise<void>;
  removeRecord: (record: Item<"lesson" | "assessment">) => Promise<void>;
  applyPlan: (changes: Item<"task">[], baselines: Item[]) => Promise<void>;
  orderPlan: (ordered: Item<"task">[]) => Promise<void>;
  remove: (ids: string[]) => Promise<void>;
  importItems: (items: Item[]) => Promise<void>;
  edit: (
    kind: EditorKind,
    defaults?: Record<string, unknown>,
    record?: Item,
  ) => void;
  user: User;
  useTimer: ReturnType<typeof createTimer>;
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

  if (checking) return <div className="gate">Restoring your workspace…</div>;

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
    <div className="gate">
      <div className="panel gate-card">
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
                required
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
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
  const [useTimer] = useState(() => createTimer(user.uid));
  const [repo] = useState(() => cloudRepository(user.uid));
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const online = useOnline();

  useEffect(() => {
    setError("");
    return repo.subscribe(setSnapshot, (failure) => setError(String(failure)));
  }, [repo, reload]);
  const allRecords = snapshot?.records;
  const items = useMemo(() => alItems(allRecords ?? []), [allRecords]);
  const topicRecords = useRecords(items, "topic");
  const lessonRecords = useRecords(items, "lesson");
  const preferences = useRecords(items, "preferences");
  const goals = useRecords(items, "goal");
  const topics = useMemo(() => new TopicIndex(topicRecords), [topicRecords]);
  const lessons = useMemo(
    () => new LessonIndex(lessonRecords),
    [lessonRecords],
  );
  const prefs = useMemo(
    () => preferences[0] ?? defaultPreferences(goals),
    [preferences, goals],
  );
  if (!snapshot || !allRecords)
    return (
      <div className="gate">
        {error ? (
          <div>
            <p role="alert">{error}</p>
            <div className="actions">
              <button
                className="primary"
                onClick={() => setReload((x) => x + 1)}
              >
                Retry
              </button>
              <button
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
        ) : (
          "Opening your study lab…"
        )}
      </div>
    );
  const sync = error
    ? "Error"
    : !online
      ? "Offline"
      : snapshot.pending
        ? "Saving"
        : snapshot.fromCache
          ? "Cached"
          : "Synced";
  const ensureWritable = () => {
    if (
      !navigator.onLine ||
      sync === "Offline" ||
      sync === "Cached" ||
      sync === "Error"
    )
      throw new Error("Connect to StudyForge to save changes.");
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
    items,
    allRecords,
    invalid: snapshot.invalid,
    sync,
    syncError: error,
    topics,
    lessons,
    prefs,
    user,
    username,
    useTimer,
    save,
    edit: (kind, defaults, record) => setDraft({ kind, defaults, record }),
    logout: async () => {
      if (auth) await signOut(auth);
    },
    saveLesson: save,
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
          (topic) => removedTopics.has(topic.id) && topic.schedule,
        )
      )
        throw new Error("This topic has study history. Archive it instead.");
      validateGraph(remaining, [], allRecords);
      await repo.remove(ids);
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
      await repo.commitChanges(changes, baselines);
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
      await repo.archiveTopics(ids);
    },
    importItems: async (fresh) => {
      ensureWritable();
      const { groups } = prepareImport(
        { version: 2, records: fresh },
        allRecords,
      );
      let committed = 0;
      try {
        for (const group of groups) {
          await repo.batch(group, true);
          committed += group.length;
        }
      } catch (error) {
        throw new Error(
          "Saved " +
            committed +
            " records. Refresh the import preview before retrying. " +
            String(error),
        );
      }
    },
  };
  return (
    <Context.Provider value={value}>
      {children}
      {draft && editor(draft, () => setDraft(null))}
    </Context.Provider>
  );
}
