import { useEffect, useState } from "react";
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
import { Records } from "./records";
import { Settings, type Theme } from "./settings";
import { WorkspaceProvider, useWorkspace } from "./workspace";
import { Editor } from "./editor";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/space-grotesk";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./styles.css";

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
      to={subject ? "/syllabus/" + encodeURIComponent(subject) : "/syllabus"}
      replace
    />
  );
}
function Progress() {
  const tab = new URLSearchParams(useLocation().search).get("tab");
  return (
    <>
      <nav className="sf-tabs" aria-label="Progress views">
        <Link to="/progress">Overview</Link>
        <Link to="/progress?tab=history">Study history</Link>
        <Link to="/progress?tab=assessments">Assessments</Link>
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
function Shell({
  theme,
  setTheme,
}: {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}) {
  const { username, useTimer, sync, invalid } = useWorkspace();
  const running = useTimer((s) => s.active?.track === "al-2028");
  const [collapsed, setCollapsed] = useState(false),
    [menu, setMenu] = useState(false);
  const location = useLocation();
  useEffect(() => {
    if (!menu) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [menu]);
  const page =
    navigation.find(
      ([path]) =>
        path === location.pathname ||
        (path !== "/" && location.pathname.startsWith(path + "/")),
    )?.[1] ?? "Settings";
  return (
    <div className={"app " + (collapsed ? "collapsed" : "")}>
      <TimerDriver />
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
      <div className="main-shell">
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
            <Route path="/syllabus/:subject?" element={<Academic />} />
            <Route path="/track/al-2028/:subject?" element={<OldSyllabus />} />
            <Route path="/timer" element={<Focus />} />
            <Route path="/progress" element={<Progress />} />
            {["/track/ai-olympiads/*", "/problems", "/flashcards/*"].map(
              (path) => (
                <Route
                  key={path}
                  path={path}
                  element={<Navigate to="/settings#legacy" replace />}
                />
              ),
            )}
            {["/planner", "/tasks", "/events"].map((path) => (
              <Route
                key={path}
                path={path}
                element={
                  <Navigate
                    to={path === "/events" ? "/#deadlines" : "/#plan"}
                    replace
                  />
                }
              />
            ))}
            <Route
              path="/history"
              element={<Navigate to="/progress?tab=history" replace />}
            />
            <Route
              path="/analytics"
              element={<Navigate to="/progress" replace />}
            />
            <Route
              path="/assessments"
              element={<Navigate to="/progress?tab=assessments" replace />}
            />
            <Route
              path="/mistakes"
              element={<Navigate to="/syllabus?context=mistakes" replace />}
            />
            <Route
              path="/notes"
              element={<Navigate to="/syllabus?context=notes" replace />}
            />
            <Route
              path="/goals"
              element={<Navigate to="/settings" replace />}
            />
            <Route
              path="/settings"
              element={<Settings theme={theme} setTheme={setTheme} />}
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <footer className="main-footer">
            <Activity size={14} /> StudyForge{" "}
            <span>Asia/Colombo · 24-hour time</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    const value = localStorage.getItem("studyforge-theme");
    return value === "light" || value === "system" ? value : "dark";
  });
  useEffect(() => {
    localStorage.setItem("studyforge-theme", theme);
    const match = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      document.documentElement.dataset.theme =
        theme === "system" ? (match.matches ? "dark" : "light") : theme;
    };
    update();
    match.addEventListener("change", update);
    return () => match.removeEventListener("change", update);
  }, [theme]);
  return (
    <BrowserRouter>
      <WorkspaceProvider
        editor={(draft, close) => <Editor draft={draft} close={close} />}
      >
        <Shell theme={theme} setTheme={setTheme} />
      </WorkspaceProvider>
    </BrowserRouter>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
