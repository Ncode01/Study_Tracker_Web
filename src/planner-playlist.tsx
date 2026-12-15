import { ArrowDown, ArrowUp, Play } from "lucide-react";
import { useState } from "react";
import type { Item } from "./domain";
import type { ActivityLaunchContext } from "./rhythm-contracts";
import { movePlan } from "./al";
import { shiftDay } from "./calculations";

export function StudyPlaylist({ date, tasks, launch, save, reorder, linkedTaskIds = [], edit }: {
  date: string;
  tasks: Item<"task">[];
  launch: (context: ActivityLaunchContext) => void;
  save: (task: Item<"task">, baseline: Item<"task">) => Promise<void>;
  reorder: (tasks: Item<"task">[]) => Promise<void>;
  linkedTaskIds?: string[];
  edit: (task: Item<"task">) => void;
}) {
  const [error, setError] = useState("");
  const playlist = tasks.filter((task) => task.date === date && !task.completed).sort((a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER) || (a.startMinute ?? Number.MAX_SAFE_INTEGER) - (b.startMinute ?? Number.MAX_SAFE_INTEGER) || a.id.localeCompare(b.id));
  const all = tasks.filter((task) => task.date === date).sort((a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER) || a.id.localeCompare(b.id));
  const moveOrder = (index: number, offset: number) => {
    const changed = [...all];
    const id = playlist[index].id;
    const targetId = playlist[index + offset].id;
    const from = changed.findIndex((task) => task.id === id);
    const to = changed.findIndex((task) => task.id === targetId);
    [changed[from], changed[to]] = [changed[to], changed[from]];
    void reorder(changed).catch((failure) => setError(failure instanceof Error ? failure.message : String(failure)));
  };
  const carryForward = (task: Item<"task">) => {
    if (task.locked && !confirm("Carry this locked activity forward and clear its reserved time?")) return;
    void save(movePlan(task, shiftDay(date, 1)), task).catch((failure) => setError(failure instanceof Error ? failure.message : String(failure)));
  };
  return <section className="sf-stack" aria-label="Study playlist">
    <div className="sf-row"><h3>Study playlist</h3><span>{all.filter((task) => task.completed).length} completed · {playlist.length} remaining</span></div>
    {error && <p role="alert">{error}</p>}
    {!all.length && <p>No study activities planned for this day.</p>}
    {all.filter((task) => task.completed).map((task) => <div className="sf-row ruled" key={task.id}><span>✓ {task.title}</span><small>Completed</small><button className="secondary" onClick={() => edit(task)}>Edit</button></div>)}
    {playlist.map((task, index) => {
      const topicIds = task.topicIds ?? (task.topic ? [task.topic] : []);
      const context: ActivityLaunchContext = { track: task.track, subject: task.subject, topicIds, activityType: task.activityType, purpose: task.purpose, taskId: task.id, recordingId: task.recordingId, paperPracticeId: task.paperPracticeId, paperStage: task.paperStage };
      return <div className="sf-row ruled" key={task.id}>
        <span>{task.title}{task.locked ? " · locked" : ""}{task.startMinute !== undefined ? ` · ${String(Math.floor(task.startMinute / 60)).padStart(2, "0")}:${String(task.startMinute % 60).padStart(2, "0")}` : " · flexible"}</span>
        <button className="secondary" aria-label={`Complete ${task.title}`} onClick={() => void save({ ...task, completed: new Date().toISOString() }, task).catch((failure) => setError(failure instanceof Error ? failure.message : String(failure)))}>Complete</button>
        <button className="secondary" aria-label={`Start ${task.title}`} onClick={() => launch(context)}><Play size={15} /></button>
        <button className="secondary" onClick={() => edit(task)}>Edit</button>
        {!linkedTaskIds.includes(task.id) && <button className="secondary" onClick={() => carryForward(task)}>Carry forward</button>}
        <button className="secondary" aria-label="Move up" disabled={!index} onClick={() => moveOrder(index, -1)}><ArrowUp size={15} /></button>
        <button className="secondary" aria-label="Move down" disabled={index === playlist.length - 1} onClick={() => moveOrder(index, 1)}><ArrowDown size={15} /></button>
      </div>;
    })}
  </section>;
}
