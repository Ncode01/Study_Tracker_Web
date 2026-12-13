import {
  createContext,
  useContext,
  useEffect,
  useState,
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
  type Repository,
} from "./store";
import { createTimer } from "./timer";
import { prepareImport, type Item, type Kind, type Track } from "./domain";

export type Draft = {
  kind: Kind;
  record?: Item;
  defaults?: Record<string, unknown>;
};
type Workspace = {
  items: Item[];
  save: (item: Item) => Promise<void>;
  remove: (ids: string[]) => Promise<void>;
  importItems: (items: Item[]) => Promise<void>;
  edit: (kind: Kind, defaults?: Record<string, unknown>, record?: Item) => void;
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

function SignedInWorkspace({
  children,
  editor,
  user,
  username,
}: WorkspaceProps & { user: User; username: keyof typeof accounts }) {
  const [useTimer] = useState(() => createTimer(user.uid));
  const [repo, setRepo] = useState<Repository | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let current = true;
    const selected = cloudRepository(user.uid);
    setError("");
    selected
      .load()
      .then((data) => {
        if (current) {
          setItems(data);
          setRepo(selected);
        }
      })
      .catch((e) => {
        if (current) setError(String(e));
      });
    return () => {
      current = false;
    };
  }, [user.uid, reload]);
  if (!repo)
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
  const value: Workspace = {
    items,
    user,
    username,
    useTimer,
    edit: (kind, defaults, record) => setDraft({ kind, defaults, record }),
    logout: async () => {
      if (auth) await signOut(auth);
    },
    save: async (item) => {
      validateSave(item, items);
      await repo.put(item);
      setItems((old) => [...old.filter((x) => x.id !== item.id), item]);
    },
    remove: async (ids) => {
      await repo.remove(ids);
      setItems((old) => old.filter((x) => !ids.includes(x.id)));
    },
    importItems: async (fresh) => {
      const checked = prepareImport(
        { version: 1, records: fresh },
        items,
      ).fresh;
      await repo.batch(checked);
      setItems((old) => [...old, ...checked]);
    },
  };
  return (
    <Context.Provider value={value}>
      {children}
      {draft && editor(draft, () => setDraft(null))}
    </Context.Provider>
  );
}
export const trackFor = (candidate: string | undefined): Track =>
  candidate === "ai-olympiads" ? "ai-olympiads" : "al-2028";
