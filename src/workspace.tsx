import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  auth,
  owner,
  cloudRepository,
  localRepository,
  validateSave,
  type Repository,
} from "./store";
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
  user: User | null;
  cloud: boolean;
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
export function WorkspaceProvider({
  children,
  editor,
}: {
  children: ReactNode;
  editor: (draft: Draft, close: () => void) => ReactNode;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(Boolean(auth));
  const [local, setLocal] = useState(!auth);
  const [repo, setRepo] = useState<Repository | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(
    () =>
      auth
        ? onAuthStateChanged(auth, (u) => {
            setUser(u);
            setChecking(false);
          })
        : undefined,
    [],
  );
  useEffect(() => {
    let current = true;
    const selected = local
      ? localRepository
      : user && owner === user.uid
        ? cloudRepository(user.uid)
        : null;
    setRepo(null);
    setItems([]);
    setDraft(null);
    setError("");
    selected
      ?.load()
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
  }, [local, user, reload]);
  if (checking) return <div className="gate">Restoring your workspace…</div>;
  if (!local && (!user || user.uid !== owner))
    return (
      <div className="gate">
        <div className="panel gate-card">
          <div className="eyebrow">STUDYFORGE</div>
          <h1>Your private study lab.</h1>
          <p>
            {user
              ? "This Google account is outside the configured workspace."
              : "Sign in to open your private cloud workspace."}
          </p>
          {error && <p role="alert">{error}</p>}
          {user ? (
            <button
              className="primary"
              onClick={() => auth && void signOut(auth)}
            >
              Sign out
            </button>
          ) : (
            <button
              className="primary"
              onClick={() =>
                auth &&
                void signInWithPopup(auth, new GoogleAuthProvider()).catch(
                  (e) => setError(String(e)),
                )
              }
            >
              Sign in with Google
            </button>
          )}{" "}
          <button className="secondary" onClick={() => setLocal(true)}>
            Open local demo
          </button>
        </div>
      </div>
    );
  if (!repo)
    return (
      <div className="gate">
        {error ? (
          <div>
            <p role="alert">{error}</p>
            <button onClick={() => setReload((x) => x + 1)}>Retry</button>
          </div>
        ) : (
          "Opening your study lab…"
        )}
      </div>
    );
  const value: Workspace = {
    items,
    user,
    cloud: !local,
    edit: (kind, defaults, record) => setDraft({ kind, defaults, record }),
    logout: async () => {
      if (auth) {
        await signOut(auth);
        setLocal(false);
      }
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
