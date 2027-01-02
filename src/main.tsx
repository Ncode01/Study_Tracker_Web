import { Masthead } from "./notebook-ui";
import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useState,
  type ErrorInfo,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from "react-router-dom";
import {
  Activity,
  BookOpen,
  ChartNoAxesColumnIncreasing,
  ChevronDown,
  Clock3,
  FlaskConical,
  Gem,
  LayoutGrid,
  Menu,
  PanelLeftClose,
  Settings2,
  X,
} from "lucide-react";
import { Analytics } from "./dashboard";
import { Today } from "./today";
import { Academic } from "./academic";
import { Focus, TimerDriver } from "./focus";
import { Planner } from "./planner";
import { AcademicJourney } from "./academic-journey";
import { Records } from "./records";
import { type Theme } from "./settings";
import { WorkspaceProvider, useWorkspace } from "./workspace";
import { Editor } from "./editor";
import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/fraunces/full-italic.css";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/space-mono/400.css";
import "@fontsource/space-mono/700.css";
import "@fontsource-variable/caveat";
import "./styles.css";
import "./notebook.css";
import "./planner.css";
import "./studies.css";
import "./notebook-intelligence.css";
import "./journey.css";
import "./tactile.css";
import "./focus-studio.css";
import { Binding } from "./notebook-ui";
import { profileFor, recall, remember } from "./pilot";

const NotebookIntelligence = lazy(async () => ({
  default: (await import("./notebook-intelligence")).NotebookIntelligence,
}));
const Settings = lazy(async () => ({
  default: (await import("./settings")).Settings,
}));

const navigation = [
  ["/", "Today", LayoutGrid],
  ["/syllabus", "Syllabus", BookOpen],
  ["/timer", "Focus", Clock3],
  ["/progress", "Progress", ChartNoAxesColumnIncreasing],
] as const;
function OldSyllabus() {
  const { subject } = useParams();
  return (
    <Navigate
      to={
        (subject ? "/syllabus/" + encodeURIComponent(subject) : "/syllabus") +
        useLocation().search
      }
      replace
    />
  );
}
function Progress() {
  const pilot = profileFor(useWorkspace().username);
  const tab = new URLSearchParams(useLocation().search).get("tab");
  if (pilot && tab !== "history")
    return (
      <>
        <Masthead
          title="My Notebook"
          note="Study, progress and the road ahead."
        />
        <Suspense fallback={<div className="route-loading" role="status">Opening Notebook…</div>}>
          <NotebookIntelligence />
        </Suspense>
      </>
    );
  const activeTab =
    tab === "history"
      ? "history"
      : tab === "assessments"
        ? "assessments"
        : "overview";
  return (
    <>
      {pilot && (
        <Masthead
          title="My Notebook"
          note="Study, progress and the road ahead."
        />
      )}
      <nav className="sf-tabs" aria-label="Progress views">
        <Link
          to="/progress"
          aria-current={activeTab === "overview" ? "page" : undefined}
        >
          {pilot ? "Back to Notebook" : "Overview"}
        </Link>
        <Link
          to="/progress?tab=history"
          aria-current={activeTab === "history" ? "page" : undefined}
        >
          Study history
        </Link>
        <Link
          to="/progress?tab=assessments"
          aria-current={activeTab === "assessments" ? "page" : undefined}
        >
          Assessments
        </Link>
      </nav>
      {tab === "history" ? (
        <Records kind="session" />
      ) : tab === "assessments" ? (
        <Records kind="assessment" />
      ) : (
        <Analytics />
      )}
    </>
  );
}

function Shell() {
  const { username } = useWorkspace();
  const [choice, setChoice] = useState<Theme | null>(() => {
    const value = recall("studyforge-theme");
    return value === "system" || value === "light" || value === "dark"
      ? value
      : null;
  });
  const theme = choice ?? (profileFor(username) ? "light" : "dark");
  const setTheme = (v: Theme) => {
    remember("studyforge-theme", v);
    setChoice(v);
  };
  useEffect(() => {
    const match = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      document.documentElement.dataset.theme =
        theme === "system" ? (match.matches ? "dark" : "light") : theme;
    };
    update();
    match.addEventListener("change", update);
    return () => {
      match.removeEventListener("change", update);
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);
  const { useTimer, sync, invalid } = useWorkspace();
  const pilot = profileFor(username);
  const running = useTimer((s) => s.active?.track === "al-2028");
  const [collapsed, setCollapsed] = useState(false),
    [menu, setMenu] = useState(false);
  const location = useLocation();
  useEffect(() => {
    if (!pilot) return;
    const old = document.title;
    const path = location.pathname.split("/")[1];
    document.title =
      "Trululu · " +
      ({
        syllabus: "Studies",
        planner: "Planner",
        progress: "Notebook",
        timer: "Focus",
        settings: "Settings",
      }[path] ?? "Today");
    return () => {
      document.title = old;
    };
  }, [location.pathname, username]);
  useEffect(() => {
    if (!menu) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [menu]);
  function redirect(path: string) {
    const url = new URL(path, window.location.origin);
    for (const [key, value] of new URLSearchParams(location.search))
      if (!url.searchParams.has(key)) url.searchParams.append(key, value);
    return url.pathname + url.search + url.hash;
  }
  const page =
    navigation.find(
      ([path]) =>
        path === location.pathname ||
        (path !== "/" && location.pathname.startsWith(path + "/")),
    )?.[1] ?? "Settings";
  return (
    <div
      data-workspace={pilot ? username : undefined}
      className={"app " + (collapsed ? "collapsed" : "")}
    >
      <TimerDriver />
      {pilot ? (
        <>
          <Binding profile={pilot} />
          <div id="ink-notices" />
        </>
      ) : (
        <>
          {menu && (
            <button
              className="mobile-backdrop"
              aria-label="Close navigation"
              onClick={() => setMenu(false)}
            />
          )}
          <aside className={"sidebar " + (menu ? "open" : "")}>
            <div className="brand-row">
              <Link to="/" className="brand" onClick={() => setMenu(false)}>
                <span className="brand-mark">
                  <Gem size={23} />
                </span>
                <span className="brand-text">
                  <strong>StudyForge</strong>
                </span>
              </Link>
              <button
                className="icon-button collapse-button"
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                onClick={() => setCollapsed(!collapsed)}
              >
                <PanelLeftClose size={16} />
              </button>
              <button
                className="icon-button mobile-close"
                aria-label="Close navigation"
                onClick={() => setMenu(false)}
              >
                <X size={17} />
              </button>
            </div>
            <nav aria-label="Main navigation">
              <div className="nav-group">
                {navigation.map(([path, label, Icon]) => (
                  <NavLink
                    key={path}
                    to={path}
                    end={path === "/"}
                    title={label}
                    onClick={() => setMenu(false)}
                  >
                    <Icon size={16} />
                    <span>{label}</span>
                    {path === "/timer" && running && <i />}
                  </NavLink>
                ))}
              </div>
            </nav>
            <div className="sidebar-footer">
              <NavLink
                to="/settings"
                title="Settings"
                onClick={() => setMenu(false)}
              >
                <Settings2 size={17} />
                <span>Settings</span>
              </NavLink>
              <Link
                to="/settings"
                className="profile"
                onClick={() => setMenu(false)}
              >
                <span className="profile-icon">
                  <FlaskConical size={17} />
                </span>
                <span className="profile-text">
                  <strong>{username}</strong>
                  <small>Private cloud</small>
                </span>
                <ChevronDown size={14} />
              </Link>
            </div>
          </aside>
        </>
      )}
      <div className="main-shell">
        {!pilot && (
          <div className="topbar">
            <div className="breadcrumbs">
              <button
                className="icon-button mobile-menu"
                aria-label="Open navigation"
                onClick={() => setMenu(true)}
              >
                <Menu size={20} />
              </button>
              {collapsed && (
                <button
                  className="icon-button desktop-expand"
                  aria-label="Expand sidebar"
                  onClick={() => setCollapsed(false)}
                >
                  <PanelLeftClose size={17} />
                </button>
              )}
              <span className="crumb-root">Workspace</span>
              <span className="crumb-root">/</span>
              <strong>{page}</strong>
            </div>
            <Link className="connection" to="/settings">
              <i />
              {sync}
            </Link>
          </div>
        )}
        <main key={location.pathname} className="content">
          {invalid.length > 0 && location.pathname !== "/settings" && (
            <p role="status">
              <Link to="/settings">
                {invalid.length} unreadable records · Recovery in Settings
              </Link>
            </p>
          )}
          <Routes>
            <Route path="/" element={<Today />} />
            <Route
              path="/syllabus/journey"
              element={
                <Suspense fallback={<p role="status">Opening Journey…</p>}>
                  <AcademicJourney />
                </Suspense>
              }
            />
            <Route path="/syllabus/:subject?" element={<Academic />} />
            <Route path="/track/al-2028/:subject?" element={<OldSyllabus />} />
            <Route
              path="/timer"
              element={
                <Suspense fallback={<p role="status">Opening Focus…</p>}>
                  <Focus />
                </Suspense>
              }
            />
            <Route path="/progress" element={<Progress />} />
            {["/track/ai-olympiads/*", "/problems", "/flashcards/*"].map(
              (path) => (
                <Route
                  key={path}
                  path={path}
                  element={
                    <Navigate to={redirect("/settings#legacy")} replace />
                  }
                />
              ),
            )}
            {pilot && (
              <Route
                path="/planner"
                element={
                  <Suspense fallback={<p role="status">Opening Planner…</p>}>
                    <Planner />
                  </Suspense>
                }
              />
            )}
            {(pilot
              ? ["/tasks", "/events"]
              : ["/planner", "/tasks", "/events"]
            ).map((path) => (
              <Route
                key={path}
                path={path}
                element={
                  <Navigate
                    to={redirect(
                      path === "/events"
                        ? "/#deadlines"
                        : pilot
                          ? "/planner"
                          : "/#plan",
                    )}
                    replace
                  />
                }
              />
            ))}
            <Route
              path="/history"
              element={
                <Navigate to={redirect("/progress?tab=history")} replace />
              }
            />
            <Route
              path="/analytics"
              element={
                <Navigate
                  to={redirect(pilot ? "/progress?tab=insights" : "/progress")}
                  replace
                />
              }
            />
            <Route
              path="/assessments"
              element={
                <Navigate to={redirect("/progress?tab=assessments")} replace />
              }
            />
            <Route
              path="/mistakes"
              element={
                <Navigate to={redirect("/syllabus?context=mistakes")} replace />
              }
            />
            <Route
              path="/notes"
              element={
                <Navigate to={redirect("/syllabus?context=notes")} replace />
              }
            />
            <Route
              path="/goals"
              element={
                <Navigate
                  to={redirect(pilot ? "/planner?view=goals" : "/settings")}
                  replace
                />
              }
            />
            <Route
              path="/settings"
              element={
                <Suspense fallback={<p role="status">Opening Settings…</p>}>
                  <Settings theme={theme} setTheme={setTheme} />
                </Suspense>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          {!pilot && (
            <footer className="main-footer">
              <Activity size={14} /> StudyForge{" "}
              <span>Asia/Colombo · 24-hour time</span>
            </footer>
          )}
        </main>
      </div>
    </div>
  );
}
class AppErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("StudyForge render error:", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="gate">
          <div className="panel gate-card sf-stack">
            <div className="eyebrow">STUDYFORGE</div>
            <h1>Something went wrong</h1>
            <p>
              {this.state.error.message ||
                "An unexpected display error occurred."}
            </p>
            <p>Your saved study records remain intact in the cloud.</p>
            <div className="actions">
              <button
                type="button"
                className="primary"
                onClick={() => window.location.reload()}
              >
                Reload StudyForge
              </button>
              <a className="secondary" href="/">
                Go to Today
              </a>
            </div>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

function App() {
  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <WorkspaceProvider
          editor={(draft, close) => <Editor draft={draft} close={close} />}
        >
          <Shell />
        </WorkspaceProvider>
      </BrowserRouter>
    </AppErrorBoundary>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
