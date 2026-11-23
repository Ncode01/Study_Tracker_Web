import { useEffect, useRef, useState } from "react";
import {
  Check,
  Maximize,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Trash2,
} from "lucide-react";
import { PageHeader } from "./dashboard";
import { itemsOf, tracks, type Track } from "./domain";
import { cap, elapsed, initialTimer, useTimer, type Mode } from "./timer";
import { useWorkspace } from "./workspace";

export function TimerDriver() {
  useEffect(() => {
    const update = () => useTimer.getState().transition();
    const checkpoint = () => {
      update();
      useTimer.getState().checkpoint();
    };
    const timer = window.setInterval(update, 250);
    document.addEventListener("visibilitychange", checkpoint);
    window.addEventListener("pagehide", checkpoint);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", checkpoint);
      window.removeEventListener("pagehide", checkpoint);
    };
  }, []);
  return null;
}
export function Focus() {
  const { items, save, cloud, user } = useWorkspace(),
    timer = useTimer();
  const { active, config, recovered } = timer;
  const [clock, setClock] = useState(0),
    [wall, setWall] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notes, setNotes] = useState(""),
    [rating, setRating] = useState("");
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const update = () => {
      setClock(performance.now());
      setWall(Date.now());
    };
    update();
    const handle = setInterval(update, 200);
    return () => clearInterval(handle);
  }, []);
  const subjects = itemsOf(items, "subject").filter(
    (s) => s.track === config.track,
  );
  const tasks = itemsOf(items, "task").filter(
    (s) =>
      s.track === config.track &&
      !s.completed &&
      (!s.subject || s.subject === config.subject),
  );
  const focus = active
    ? active.phase === "focus" && !recovered
      ? cap(active, elapsed(active, clock))
      : active.accumulated
    : 0;
  const display =
    active?.phase === "break"
      ? Math.max(
          0,
          active.rest * 60000 -
            (active.runMono === null ? 0 : Math.max(0, clock - active.runMono)),
        )
      : (active?.mode ?? config.mode) === "Stopwatch"
        ? focus
        : Math.max(
            0,
            (active?.focus ?? config.focus) * 60000 -
              (focus - (active?.roundStart ?? 0)),
          );
  const t = Math.floor(display / 1000);
  const time = [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
  async function finish() {
    const current = useTimer.getState().active;
    if (!current || busy) return;
    if (current.workspace !== (cloud ? user?.uid : "local")) {
      setError(
        "This timer belongs to another workspace. Switch back to save it.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const mono = performance.now();
      const seconds = Math.floor(
        (current.phase === "focus"
          ? cap(current, elapsed(current, mono))
          : current.accumulated) / 1000,
      );
      if (seconds < 1)
        throw new Error("Focus for at least one second before saving.");
      const pauseMs =
        current.paused +
        (current.pauseWall === null
          ? 0
          : Math.max(0, Date.now() - current.pauseWall)) +
        (current.phase === "break" && current.runMono !== null
          ? Math.max(0, mono - current.runMono)
          : 0);
      const paused = Math.floor(pauseMs / 1000);
      const started = new Date(current.started).toISOString();
      const ended = new Date(
        Math.max(Date.now(), current.started + (seconds + paused) * 1000),
      ).toISOString();
      await save({
        kind: "session",
        id: current.id,
        created: started,
        track: current.track,
        subject: current.subject,
        topic: current.topic,
        task: current.task,
        block: current.block,
        started,
        ended,
        seconds,
        paused,
        mode: current.mode,
        notes: [current.goal, notes].filter(Boolean).join("\n") || undefined,
        rating: rating ? Number(rating) : undefined,
      });
      timer.clear();
      setNotes("");
      setRating("");
      setError("Session saved.");
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeader
        eyebrow="THE FOCUS LAB"
        title="Focus timer"
        description="Choose what to work on, then give it your full attention."
      />
      <section ref={ref} className="panel timer-card">
        <div className="section-head">
          <div className="eyebrow">
            <Timer size={16} />{" "}
            {active?.phase === "break"
              ? "SHORT BREAK"
              : active
                ? "FOCUS SESSION"
                : "SESSION SETUP"}
          </div>
          <button
            className="icon-button"
            aria-label="Fullscreen"
            onClick={() =>
              void (
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : ref.current?.requestFullscreen()
              )?.catch((e) => setError(String(e)))
            }
          >
            <Maximize size={17} />
          </button>
        </div>
        <div className="segmented">
          {(["Stopwatch", "Countdown", "Pomodoro"] as Mode[]).map((mode) => (
            <button
              key={mode}
              disabled={!!active}
              className={config.mode === mode ? "selected" : ""}
              onClick={() => timer.setConfig({ mode })}
            >
              {mode}
            </button>
          ))}
        </div>
        <div className="timer-display">{time}</div>
        <p className="timer-caption">
          {active
            ? active.runMono === null
              ? "Paused"
              : active.phase === "break"
                ? "Rest your attention"
                : "Stay with the work"
            : "Ready when you are"}
        </p>
        {recovered && active ? (
          <div className="recovery">
            <p>
              Include {formatDurationSafe(wall - (active.runWall ?? wall))}{" "}
              since the last recorded start or resume? Confirm only time you
              spent focused.
            </p>
            <button className="primary" onClick={() => timer.resolve(true)}>
              Include time
            </button>{" "}
            <button className="secondary" onClick={() => timer.resolve(false)}>
              Keep confirmed time
            </button>
          </div>
        ) : active ? (
          <>
            <div className="actions centered">
              <button
                className="secondary"
                disabled={busy}
                onClick={active.runMono === null ? timer.resume : timer.pause}
              >
                {active.runMono === null ? (
                  <Play size={16} />
                ) : (
                  <Pause size={16} />
                )}{" "}
                {active.runMono === null ? "Resume" : "Pause"}
              </button>
              <button
                className="primary"
                disabled={busy}
                onClick={() => void finish()}
              >
                <Check size={16} /> {busy ? "Saving…" : "Finish & save"}
              </button>
              <button
                className="icon-button"
                aria-label="Discard session"
                disabled={busy}
                onClick={() => {
                  if (confirm("Discard this unsaved session?")) timer.clear();
                }}
              >
                <Trash2 size={17} />
              </button>
            </div>
            <div className="form-grid timer-form">
              <label>
                Session notes
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>
              <label>
                Focus rating
                <select
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                >
                  <option value="">Optional</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            </div>
          </>
        ) : (
          <>
            <div className="form-grid timer-form">
              <label>
                Academic track
                <select
                  value={config.track}
                  onChange={(e) => {
                    const track = e.target.value as Track;
                    timer.setConfig({
                      track,
                      subject:
                        itemsOf(items, "subject").find((s) => s.track === track)
                          ?.id ?? "",
                      topic: undefined,
                      task: undefined,
                      block: undefined,
                    });
                  }}
                >
                  {Object.entries(tracks).map(([id, title]) => (
                    <option value={id} key={id}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Subject or category
                <select
                  value={config.subject}
                  onChange={(e) =>
                    timer.setConfig({
                      subject: e.target.value,
                      topic: undefined,
                      task: undefined,
                      block: undefined,
                    })
                  }
                >
                  <option value="">Select a subject…</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Topic
                <select
                  value={config.topic ?? ""}
                  onChange={(e) =>
                    timer.setConfig({ topic: e.target.value || undefined })
                  }
                >
                  <option value="">Optional</option>
                  {itemsOf(items, "topic")
                    .filter((s) => s.subject === config.subject)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Task
                <select
                  value={config.task ?? ""}
                  onChange={(e) =>
                    timer.setConfig({ task: e.target.value || undefined })
                  }
                >
                  <option value="">Optional</option>
                  {tasks.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="wide">
                Session goal
                <input
                  placeholder="What will you work on?"
                  value={config.goal}
                  onChange={(e) => timer.setConfig({ goal: e.target.value })}
                />
              </label>
              {config.mode !== "Stopwatch" && (
                <label>
                  Focus minutes
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={config.focus}
                    onChange={(e) =>
                      timer.setConfig({ focus: Number(e.target.value) })
                    }
                  />
                </label>
              )}
              {config.mode === "Pomodoro" && (
                <label>
                  Break minutes
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={config.rest}
                    onChange={(e) =>
                      timer.setConfig({ rest: Number(e.target.value) })
                    }
                  />
                </label>
              )}
            </div>
            <div className="actions centered">
              <button
                className="secondary"
                onClick={() =>
                  timer.setConfig({
                    ...initialTimer,
                    topic: undefined,
                    task: undefined,
                    block: undefined,
                  })
                }
              >
                <RotateCcw size={15} /> Reset
              </button>
              <button
                className="primary"
                disabled={
                  !subjects.some((s) => s.id === config.subject) ||
                  config.focus < 1 ||
                  config.focus > 1440 ||
                  config.rest < 1 ||
                  config.rest > 120
                }
                onClick={() => {
                  setError("");
                  timer.start(cloud ? (user?.uid ?? "") : "local");
                }}
              >
                <Play size={16} /> Start timer
              </button>
            </div>
          </>
        )}
        {error && (
          <p role="status" className="timer-caption">
            {error}
          </p>
        )}
      </section>
    </>
  );
}
function formatDurationSafe(ms: number) {
  return (
    Math.floor(Math.max(0, ms) / 60000) +
    "m " +
    (Math.floor(Math.max(0, ms) / 1000) % 60) +
    "s"
  );
}
