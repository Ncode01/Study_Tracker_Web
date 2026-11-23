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
  Atom,
  BookOpen,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  CheckSquare,
  ChevronDown,
  Clock3,
  Code2,
  FileText,
  FlaskConical,
  Gem,
  History,
  Layers3,
  LayoutGrid,
  Menu,
  PanelLeftClose,
  Settings2,
  Target,
  Trophy,
  TriangleAlert,
  X,
} from "lucide-react";
import { Dashboard, Analytics } from "./dashboard";
import { Academic } from "./academic";
import { Focus, TimerDriver } from "./focus";
import { Deck, Records } from "./records";
import { Settings, type Theme } from "./settings";
import { WorkspaceProvider, useOnline, useWorkspace } from "./workspace";
import { Editor } from "./editor";
import { useTimer } from "./timer";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/space-grotesk";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./styles.css";

const navigation = [
  [
    "WORKSPACE",
    [
      ["/", "Overview", LayoutGrid],
      ["/timer", "Focus timer", Clock3],
      ["/planner", "Planner", CalendarDays],
      ["/tasks", "Tasks", CheckSquare],
      ["/history", "Study history", History],
      ["/analytics", "Analytics", ChartNoAxesColumnIncreasing],
    ],
  ],
  [
    "ACADEMIC TRACKS",
    [
      ["/track/al-2028", "A/L 2028", BookOpen],
      ["/track/ai-olympiads", "AI Olympiads", Atom],
    ],
  ],
  [
    "LEARNING TOOLS",
    [
      ["/problems", "Problem tracker", Code2],
      ["/assessments", "Assessments", Trophy],
      ["/mistakes", "Mistake bank", TriangleAlert],
      ["/notes", "Notes", FileText],
      ["/flashcards", "Flashcards", Layers3],
      ["/events", "Exams & events", CalendarDays],
      ["/goals", "Goals", Target],
    ],
  ],
] as const;
function DeckRoute() {
  const { id } = useParams();
  return <Deck key={id} id={id ?? ""} />;
}
function Shell({
  theme,
  setTheme,
}: {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}) {
  const { cloud, user } = useWorkspace();
  const online = useOnline(),
    running = useTimer((s) => !!s.active);
  const [collapsed, setCollapsed] = useState(false),
    [menu, setMenu] = useState(false);
  const location = useLocation();
  const page = location.pathname.startsWith("/track/")
    ? "Academic tracks"
    : (navigation
        .flatMap(([, links]) => [...links])
        .find(([path]) => path === location.pathname)?.[1] ??
      (location.pathname.startsWith("/flashcards/")
        ? "Flashcards"
        : "Settings"));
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
              <small>PERSONAL STUDY LAB</small>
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
          {navigation.map(([group, links]) => (
            <div className="nav-group" key={group}>
              <div className="nav-heading">{group}</div>
              {links.map(([path, label, Icon]) => (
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
          ))}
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
              <strong>
                {cloud ? (user?.displayName ?? "Owner") : "My workspace"}
              </strong>
              <small>{cloud ? "Private cloud" : "Local storage"}</small>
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
            {cloud
              ? online
                ? "Cloud · Browser online"
                : "Cloud · Offline"
              : "Local demo"}
          </Link>
        </div>
        <main key={location.pathname} className="content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/track/:track/:subject?" element={<Academic />} />
            <Route path="/timer" element={<Focus />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/planner" element={<Records kind="block" />} />
            <Route path="/tasks" element={<Records kind="task" />} />
            <Route path="/history" element={<Records kind="session" />} />
            <Route path="/events" element={<Records kind="event" />} />
            <Route
              path="/assessments"
              element={<Records kind="assessment" />}
            />
            <Route path="/problems" element={<Records kind="problem" />} />
            <Route path="/mistakes" element={<Records kind="mistake" />} />
            <Route path="/notes" element={<Records kind="note" />} />
            <Route path="/flashcards" element={<Records kind="deck" />} />
            <Route path="/flashcards/:id" element={<DeckRoute />} />
            <Route path="/goals" element={<Records kind="goal" />} />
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
