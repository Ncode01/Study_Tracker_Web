import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { itemsOf, type Item } from "./domain";
import { dayKey, secondsForDay, shiftDay, formatDuration } from "./calculations";
import { projectDay } from "./planner-projections";
import { dayAvailability, minuteOfDayColombo, clock } from "./planning";
import { useWorkspace } from "./workspace";
import { buildBacklog } from "./backlog";
import { Masthead } from "./notebook-ui";
import { remainingMinutes } from "./scheduling";
import { profileFor } from "./pilot";
import type { DailyAvailability } from "./rhythm-contracts";

const dateInput = (date: string, label: string, set: (v: string) => void) => <label>{label}<input type="date" value={date} onChange={e => set(e.target.value)} /></label>;
function mins(n: number) { return `${Math.floor(n / 60)}h ${n % 60}m`; }

export function Labs() {
  const { items, username, useTimer } = useWorkspace();
  const today = dayKey();
  const pilot = profileFor(username);
  const timer = useTimer(s => s.active);
  const [planDate, setPlanDate] = useState(today);
  const [evidenceDate, setEvidenceDate] = useState(today);
  const [compareDate, setCompareDate] = useState(shiftDay(today, -1));
  const [delay, setDelay] = useState(30);
  const [compareDelayA, setCompareDelayA] = useState(15);
  const [compareDelayB, setCompareDelayB] = useState(60);
  const [lostStart, setLostStart] = useState(720);
  const [lostDuration, setLostDuration] = useState(60);
  const [budget, setBudget] = useState(180);
  const [block, setBlock] = useState(50);
  const [breakMinutes, setBreak] = useState(10);
  const [finishEarly, setFinishEarly] = useState(30);
  const [fitWindow, setFitWindow] = useState(30);
  const [copied, setCopied] = useState(false);
  function resetScenario() { setDelay(30); setCompareDelayA(15); setCompareDelayB(60); setLostStart(720); setLostDuration(60); setBudget(180); setBlock(50); setBreak(10); setFinishEarly(30); setFitWindow(30); }

  const availabilityRecord = dayAvailability(items, planDate);
  const availability: DailyAvailability = availabilityRecord
    ? { date: planDate, available: [{ startMinute: availabilityRecord.startMinute, endMinute: availabilityRecord.endMinute }], fixedIntervals: [] }
    : { date: planDate, available: [], fixedIntervals: [] };
  const activeTimer = timer && timer.track === "al-2028" ? timer : undefined;
  const activeMinutes = activeTimer && activeTimer.activityType !== "school" && activeTimer.activityType !== "live-class"
    ? Math.floor((activeTimer.accumulated + (activeTimer.phase === "focus" && activeTimer.runWall !== null ? Math.max(0, Date.now() - activeTimer.runWall) : 0)) / 60000) : 0;
  const activeStart = activeTimer && dayKey(new Date(activeTimer.started)) === today ? minuteOfDayColombo(new Date(activeTimer.started)) : undefined;
  const input = { date: planDate, records: items, availability, now: new Date(), activeTaskIds: activeTimer?.task ? [activeTimer.task] : [], activeStudyMinutes: activeMinutes, activeSessionRunning: !!activeTimer, activeSessionId: activeTimer?.id, activeSessionStartMinute: activeStart };
  const baseline = useMemo(() => projectDay(input), [items, planDate, activeTimer?.id, activeMinutes]);
  const scenarios = useMemo(() => {
    const make = (changes: (copy: Item[]) => Item[], available = availability) => projectDay({ ...input, records: changes([...items]), availability: available });
    const shiftEnd = (m: number) => availabilityRecord ? [{ ...availabilityRecord, endMinute: Math.max(0, availabilityRecord.endMinute - m) }] : [];
    const modifyDay = (fn: (p: Item<"plannerDay">) => Item<"plannerDay">) => items.map(x => x.kind === "plannerDay" && x.date === planDate ? fn(x) : x);
    const todayMinute = planDate === today ? minuteOfDayColombo(new Date()) : availabilityRecord?.startMinute ?? 0;
    const delayAvailability = (m: number): DailyAvailability => availabilityRecord ? { ...availability, available: [{ startMinute: Math.min(1439, Math.max(availabilityRecord.startMinute, todayMinute) + m), endMinute: availabilityRecord.endMinute }] } : availability;
    const delayedAvail = delayAvailability(delay);
    const earlyAvail = availabilityRecord ? { ...availability, available: [{ startMinute: availabilityRecord.startMinute, endMinute: shiftEnd(finishEarly)[0].endMinute }] } : availability;
    const lostWindow: Item<"block"> = { kind: "block", id: "labs-lost-time", created: new Date().toISOString(), track: "al-2028", title: "Simulated lost time", date: planDate, time: clock(lostStart), minutes: Math.max(1, Math.min(lostDuration, 1440 - lostStart)), category: "personal" };
    return [
      ["Start late", make(x => x, delayedAvail)],
      ["Lost-time window", make(x => [...x, lostWindow])],
      ["Lower focus budget", make(() => modifyDay(p => ({ ...p, focusBudgetMinutes: budget })))],
      ["Different break cadence", make(() => modifyDay(p => ({ ...p, blockMinutes: block, breakMinutes })))],
      ["Finish earlier", make(x => x, earlyAvail)],
      ["Custom scenario A", make(x => x, delayAvailability(compareDelayA))],
      ["Custom scenario B", make(x => x, delayAvailability(compareDelayB))],
    ] as const;
  }, [items, planDate, today, delay, compareDelayA, compareDelayB, lostStart, lostDuration, budget, block, breakMinutes, finishEarly, availabilityRecord]);

  const sessions = itemsOf(items, "session").filter(s => s.track === "al-2028").sort((a,b) => a.started.localeCompare(b.started));
  const dateSessions = sessions.filter(s => dayKey(new Date(s.started)) === evidenceDate);
  const dateSeconds = secondsForDay(sessions, evidenceDate);
  const earlierSeconds = secondsForDay(sessions, compareDate);
  const subjectMix = new Map<string, number>();
  for (const s of dateSessions) subjectMix.set(s.subject, (subjectMix.get(s.subject) ?? 0) + s.seconds);
  const allTopicReviews = itemsOf(items, "topicReview").filter(r => r.track === "al-2028").sort((a,b) => a.date.localeCompare(b.date) || a.sequence - b.sequence);
  const topicReviews = allTopicReviews.filter(r => r.date <= evidenceDate);
  const papers = itemsOf(items,"paperPractice").filter(p => p.track === "al-2028");
  const retests = itemsOf(items,"retest");
  const backlog = buildBacklog(items, today);
  const missed = backlog.filter(b => b.reason === "missed-lesson");
  const due = backlog.filter(b => b.reason === "revision-due");
  const exams = itemsOf(items,"exam").filter(e => e.track === "al-2028" && e.date !== undefined && e.date >= today).sort((a,b) => (a.date ?? "").localeCompare(b.date ?? ""));
  const earliest = exams[0];
  const actions = backlog.slice().sort((a,b) => a.priorityTier - b.priorityTier || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999")).slice(0,3);
  const tasks = itemsOf(items,"task").filter(t => t.date === planDate && !t.completed);
  const reservedBudget = (baseline.actualStudyMinutes ?? 0) + (baseline.activeStudyMinutes ?? 0) + (baseline.scheduledStudyMinutes ?? 0) + (baseline.projectedStudyMinutes ?? 0);
  const plannerFocusBudget = availabilityRecord?.focusBudgetMinutes ?? baseline.initialCapacityMinutes ?? 0;
  const remainingFocusBudget = Math.max(0, plannerFocusBudget - reservedBudget);
  const projectedTaskIds = new Set(baseline.flexibleProjections.map(row=>row.task.id));
  const fitCandidates = itemsOf(items,"task").filter(t => !t.completed && t.startMinute === undefined && !t.locked && (!t.date || t.date === planDate) && !projectedTaskIds.has(t.id) && (remainingMinutes(t, sessions) ?? 0) > 0 && (remainingMinutes(t,sessions) ?? 0) <= fitWindow && (remainingMinutes(t,sessions) ?? Infinity) <= remainingFocusBudget);
  const corrections = papers.flatMap(p => {
    const assessment = p.assessmentId ? itemsOf(items,"assessment").find(a => a.id === p.assessmentId) : undefined;
    if (!assessment) return [];
    return itemsOf(items,"mistake").filter(m => m.assessment === assessment.id).flatMap(m => retests.filter(r => r.mistake === m.id).map(r => ({ p,m,r })));
  }).sort((a,b) => a.r.date.localeCompare(b.r.date));
  const confidenceByTopic = new Map<string, Item<"topicReview">[]>();
  for (const r of topicReviews) confidenceByTopic.set(r.topic,[...(confidenceByTopic.get(r.topic) ?? []),r]);
  const planned = tasks.filter(t => t.startMinute !== undefined).sort((a,b) => a.startMinute! - b.startMinute!);
  const plannedMinutes = planned.reduce((sum,task) => sum + (task.slotMinutes ?? 0),0);

  const topicPath = (topicId?: string) => {
    const topic = itemsOf(items,"topic").find(row => row.id === topicId);
    return topic ? `/syllabus/${encodeURIComponent(topic.subject)}${pilot ? "" : `?topic=${encodeURIComponent(topic.id)}`}` : undefined;
  };
  const subjectPath = (subjectId?: string, query = "context=records") =>
    subjectId && itemsOf(items,"subject").some(row => row.id === subjectId)
      ? `/syllabus/${encodeURIComponent(subjectId)}?${query}`
      : undefined;

  function scenarioLabel(p: typeof baseline) {
    const aggregate = (rows: typeof baseline.flexibleProjections) => {
      const totals = new Map<string, { task: Item<"task">; minutes: number }>();
      for (const row of rows) {
        const prior = totals.get(row.task.id);
        totals.set(row.task.id, { task: row.task, minutes: (prior?.minutes ?? 0) + row.projectedMinutes });
      }
      return totals;
    };
    const original = aggregate(baseline.flexibleProjections);
    const current = aggregate(p.flexibleProjections);
    const displaced = [...original.values()].flatMap(row => {
      const projected = current.get(row.task.id)?.minutes ?? 0;
      return projected < row.minutes ? [{ task: row.task, lostMinutes: row.minutes - projected }] : [];
    });
    const newRows = [...current.values()].filter(row => !original.has(row.task.id));
    return { displaced, newRows, protectedRows: [...p.fixedIntervals.map(row => row.title), ...p.scheduledActivities.filter(a => a.fixed).map(row => row.task.title)] };
  }
  function firstFit(task: Item<"task">) {
    const need = remainingMinutes(task,sessions) ?? Infinity;
    return baseline.freeIntervals.find(i => i.endMinute - i.startMinute >= need && need <= fitWindow);
  }
  const debrief = `Study debrief · ${evidenceDate}\nMeasured focus: ${formatDuration(dateSeconds)} across ${dateSessions.length} recorded sessions.\n${[...subjectMix].map(([id, seconds]) => `${itemsOf(items,"subject").find(s => s.id === id)?.title ?? id}: ${formatDuration(seconds)}`).join("\n") || "No measured sessions."}\nRecorded outcomes: ${topicReviews.filter(r => r.date === evidenceDate).map(r => `${itemsOf(items,"topic").find(t=>t.id===r.topic)?.title ?? r.topic}: ${r.outcome}`).join("; ") || "none"}`;
  async function copyDebrief() { await navigator.clipboard.writeText(debrief); setCopied(true); }

  return <>
    <Masthead title="Logic Labs" note="Private, read-only experiments based on your recorded plan and study evidence." />
    <p className="sf-muted">Scenarios stay in this page and never save planner changes. Times use Asia/Colombo.</p>
    <section className="sf-card sf-stack" aria-labelledby="sim-title">
      <h2 id="sim-title">1. Schedule simulator</h2>
      {dateInput(planDate,"Plan date",setPlanDate)}
      {!availabilityRecord && <p role="status">No planner availability is recorded for this date, so simulated placements remain empty.</p>}
      <div className="sf-grid">
        <label>Start late by minutes<input type="number" min="0" max="720" value={delay} onChange={e=>setDelay(Number(e.target.value))}/></label>
        <label>Lost-time start (minute of day)<input type="number" min="0" max="1439" value={lostStart} onChange={e=>setLostStart(Number(e.target.value))}/></label>
        <label>Lost-time duration<input type="number" min="1" max="720" value={lostDuration} onChange={e=>setLostDuration(Number(e.target.value))}/></label>
        <label>Daily focus budget<input type="number" min="0" max="1440" value={budget} onChange={e=>setBudget(Number(e.target.value))}/></label>
        <label>Focus block minutes<input type="number" min="15" max="120" value={block} onChange={e=>setBlock(Number(e.target.value))}/></label>
        <label>Break minutes<input type="number" min="0" max="30" value={breakMinutes} onChange={e=>setBreak(Number(e.target.value))}/></label>
        <label>Finish earlier by minutes<input type="number" min="0" max="720" value={finishEarly} onChange={e=>setFinishEarly(Number(e.target.value))}/></label>
      </div>
      <h3>Compare two custom start-time scenarios</h3>
      <div className="sf-grid"><label>Scenario A delay in minutes<input type="number" min="0" max="720" value={compareDelayA} onChange={e=>setCompareDelayA(Number(e.target.value))}/></label><label>Scenario B delay in minutes<input type="number" min="0" max="720" value={compareDelayB} onChange={e=>setCompareDelayB(Number(e.target.value))}/></label></div>
      <button type="button" onClick={resetScenario}>Reset scenario controls</button>
      <p>Baseline: {baseline.flexibleProjections.length} flexible placements · {mins(baseline.projectedStudyMinutes ?? 0)} projected · {baseline.scheduledActivities.length} scheduled activities protected.</p>
      <div className="sf-grid sf-scenario-grid">{scenarios.map(([name,p])=>{const {displaced,newRows,protectedRows}=scenarioLabel(p);return <article className="sf-card" key={name}><h3>{name}</h3><p>{p.flexibleProjections.length} placements · {mins(p.projectedStudyMinutes ?? 0)} projected · {p.remainingFreeMinutes ?? 0} free minutes remain.</p><p>First displaced: {displaced[0]?.task.title ?? "none"}. Lost projection: {displaced.map(x=>`${x.task.title} −${x.lostMinutes}m`).join(", ") || "none"}. Newly placed: {newRows.map(x=>x.task.title).join(", ") || "none"}. Unknown estimates retained: {p.unknownActivityIds?.length ?? 0}.</p><p>Protected intervals and fixed tasks: {protectedRows.join(", ") || "none"}.</p>{p.warnings.map((w,i)=><p key={i}>{w.message}</p>)}</article>})}</div>
      <h3>Fit-now finder</h3>
      <label>Small window length<input type="number" min="1" max="180" value={fitWindow} onChange={e=>setFitWindow(Number(e.target.value))}/></label>
      <ul>{fitCandidates.map(t=><li key={t.id}>{t.title} · {remainingMinutes(t,sessions)} min · {firstFit(t) ? `fits in ${clock(firstFit(t)!.startMinute)}–${clock(firstFit(t)!.endMinute)}` : "no matching free window"}</li>)}</ul>
    </section>

    <section className="sf-card sf-stack" aria-labelledby="evidence-title">
      <h2 id="evidence-title">2. Measured study evidence</h2>
      {dateInput(evidenceDate,"Evidence date",setEvidenceDate)}
      <p>{formatDuration(dateSeconds)} measured across {dateSessions.length} recorded sessions. This is measured activity, not a claim about historical intent.</p>
      <h3>Chronological replay</h3>
      <ol>{dateSessions.map(s=><li key={s.id}>{new Date(s.started).toLocaleTimeString([], {timeZone:"Asia/Colombo",hour:"2-digit",minute:"2-digit",hour12:false})}–{new Date(s.ended).toLocaleTimeString([], {timeZone:"Asia/Colombo",hour:"2-digit",minute:"2-digit",hour12:false})}: {itemsOf(items,"subject").find(x=>x.id===s.subject)?.title ?? s.subject} · {formatDuration(s.seconds)}{s.topicIds?.length ? ` · ${s.topicIds.map(id=>itemsOf(items,"topic").find(t=>t.id===id)?.title ?? id).join(", ")}` : ""}</li>)}</ol>
      <h3>Current plan versus measured time</h3><p>Current recorded plan for {planDate} (not a historical snapshot): {mins(plannedMinutes)} reserved. Measured for {evidenceDate}: {mins(Math.round(dateSeconds/60))}.</p><ul>{planned.map(t=><li key={t.id}>{clock(t.startMinute!)} planned · {t.title} · {t.slotMinutes ?? "unknown"} min reserved</li>)}</ul>
      <h3>Measured subject mix</h3><ul>{[...subjectMix].map(([id,seconds])=><li key={id}>{itemsOf(items,"subject").find(s=>s.id===id)?.title ?? id}: {formatDuration(seconds)}</li>)}</ul>
      <h3>Session length profile</h3><p>{dateSessions.length ? `Shortest ${formatDuration(Math.min(...dateSessions.map(s=>s.seconds)))} · longest ${formatDuration(Math.max(...dateSessions.map(s=>s.seconds)))} · mean ${formatDuration(Math.round(dateSeconds/dateSessions.length))}.` : "No recorded sessions for this date."}</p>
      <h3>Revision confidence evidence</h3><ul>{[...confidenceByTopic].map(([topic,events])=>{const latest=events.at(-1)!;return <li key={topic}>{itemsOf(items,"topic").find(t=>t.id===topic)?.title ?? topic}: latest {latest.outcome} on {latest.date}; {events.length} recorded outcomes · {[...events].map(e=>`${e.date} ${e.outcome}`).join(" → ")}</li>})}</ul>
      <h3>Paper correction and retest trail</h3><ul>{corrections.map(({p,m,r})=><li key={r.id}>{p.title}: {r.date} · {r.outcome} · linked mistake {m.title}</li>)}</ul>
      <h3>Compare two dates</h3>{dateInput(compareDate,"Second date",setCompareDate)}<p>{evidenceDate}: {formatDuration(dateSeconds)} measured, {allTopicReviews.filter(r=>r.date===evidenceDate).length} outcomes. {compareDate}: {formatDuration(earlierSeconds)} measured, {allTopicReviews.filter(r=>r.date===compareDate).length} outcomes.</p>
      <h3>Private study debrief</h3><p>The text below is built from recorded facts. Copying happens only after you press the button.</p><pre>{debrief}</pre><button type="button" onClick={()=>void copyDebrief()}>{copied ? "Copied" : "Copy private debrief"}</button>
    </section>

    <section className="sf-card sf-stack" aria-labelledby="actions-title">
      <h2 id="actions-title">3. Evidence-based next actions</h2>
      <h3>Missed-class recording recovery</h3><ul>{missed.map(row=>{const href=pilot?"/planner?view=backlog":topicPath(row.topicIds[0])??subjectPath(row.subject);return <li key={row.id}>{row.title} · {row.explanation} {href&&<Link to={href}>{pilot?"Open Planner backlog":row.recordingId?"Open topic catch-up":"Open lesson topic"}</Link>}</li>})}</ul>
      <h3>Overdue revision rescue</h3><ul>{due.map(row=><li key={row.id}>{row.title} · {row.dueDate ? `due ${row.dueDate}` : row.explanation} {topicPath(row.topicIds[0])&&<Link to={topicPath(row.topicIds[0])!}>{pilot?"Open subject topics":"Open review topic"}</Link>}</li>)}</ul>
      <h3>Earliest exam attention</h3>{earliest ? <p>{earliest.title} · {earliest.date} · {earliest.topicIds.length} recorded scope topics. {earliest.topicIds.map(id=>itemsOf(items,"topic").find(t=>t.id===id)?.title ?? id).join(", ")} <Link to={subjectPath(earliest.subject,`exam=${encodeURIComponent(earliest.id)}`)??"/syllabus"}>Open exam scope</Link></p> : <p>No future exam is recorded.</p>}
      <h3>Next three concrete actions</h3><ol>{actions.map(action=>{const href=topicPath(action.topicIds[0])??subjectPath(action.subject);return <li key={action.id}>{action.title} · {action.explanation}{href&&<> · <Link to={href}>{action.topicIds.length?(pilot?"Open subject topics":"Open related topic"):"Open subject records"}</Link></>}</li>})}</ol>
      {!itemsOf(items,"topicReview").length && !itemsOf(items,"session").length && <p>No recorded evidence yet. Add sessions or topic reviews to populate these views.</p>}
    </section>
  </>;
}
