import { useMemo, useState, type FormEvent } from "react";
import { itemSchema, makeBase, itemsOf, type Item } from "./domain";
import { previewOccurrences, type OccurrencePreview } from "./commitments";
import { shiftDay } from "./calculations";
import { useWorkspace } from "./workspace";

const week = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [7, "Sun"]] as const;
type Category = Item<"commitmentSeries">["category"];

export function RecurringCommitments({ today }: { today: string }) {
  const { items, save, generateCommitments, sync } = useWorkspace();
  const series = useMemo(() => itemsOf(items, "commitmentSeries").filter((entry) => !entry.archived), [items]);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<Item<"commitmentSeries">>();
  const [base, setBase] = useState<Pick<Item<"commitmentSeries">, "id" | "created">>(makeBase);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<Category>("school");
  const [subject, setSubject] = useState("");
  const [weekdays, setWeekdays] = useState<number[]>([1]);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState("");
  const [skippedDates, setSkippedDates] = useState<string[]>([]);
  const [skipDate, setSkipDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [duration, setDuration] = useState("90");
  const [rangeStart, setRangeStart] = useState(today);
  const [rangeEnd, setRangeEnd] = useState(shiftDay(today, 13));
  const [preview, setPreview] = useState<OccurrencePreview>();
  const [previewKey, setPreviewKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const writable = sync === "Synced";

  function edit(entry?: Item<"commitmentSeries">) {
    setCurrent(entry);
    setBase(entry ?? makeBase());
    setTitle(entry?.title ?? "");
    setCategory(entry?.category ?? "school");
    setSubject(entry?.subject ?? "");
    setWeekdays(entry?.weekdays ?? [1]);
    setStartDate(entry?.startDate ?? today);
    setEndDate(entry?.endDate ?? "");
    setSkippedDates(entry?.skippedDates ?? []);
    setSkipDate("");
    setStartTime(entry ? `${String(Math.floor(entry.startMinute / 60)).padStart(2, "0")}:${String(entry.startMinute % 60).padStart(2, "0")}` : "09:00");
    setDuration(String(entry?.durationMinutes ?? 90));
    setRangeStart(today);
    setRangeEnd(shiftDay(today, 13));
    setPreview(undefined);
    setPreviewKey("");
    setError("");
    setOpen(true);
  }
  function record(): Item<"commitmentSeries"> {
    const [hour, minute] = startTime.split(":").map(Number);
    return {
      ...base, kind: "commitmentSeries", track: "al-2028", title: title.trim(), category,
      subject: ["school", "tuition"].includes(category) ? subject || undefined : undefined,
      weekdays, startDate, endDate: endDate || undefined,
      startMinute: hour * 60 + minute, durationMinutes: Number(duration),
      archived: false,
      skippedDates,
    };
  }
  function prepare() {
    setError("");
    try {
      const prepared = itemSchema.parse(record());
      if (prepared.kind !== "commitmentSeries") throw new Error("Invalid recurrence details.");
      const preparedSeries = prepared;
      const key = JSON.stringify([preparedSeries, rangeStart, rangeEnd, items.filter((item) => item.kind === "block" || item.kind === "task").map((item) => [item.id, item.kind, item.date, item.kind === "block" ? item.time : item.startMinute, item.minutes, item.kind === "task" ? item.slotMinutes : undefined])]);
      setPreview(previewOccurrences(preparedSeries, rangeStart, rangeEnd, items));
      setPreviewKey(key);
    }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
  }
  async function confirmGeneration(event: FormEvent) {
    event.preventDefault();
    if (!preview || !writable || busy) return;
    setBusy(true);
    setError("");
    try {
      const saved = record();
      const currentKey = JSON.stringify([itemSchema.parse(saved), rangeStart, rangeEnd, items.filter((item) => item.kind === "block" || item.kind === "task").map((item) => [item.id, item.kind, item.date, item.kind === "block" ? item.time : item.startMinute, item.minutes, item.kind === "task" ? item.slotMinutes : undefined])]);
      if (currentKey !== previewKey)
        throw new Error("The recurrence changed after preview. Review the dates again.");
      const expectedConflicts = preview.conflicts.map(({ occurrence, conflictingIds }) => `${occurrence.id}:${[...conflictingIds].sort().join(",")}`);
      await generateCommitments(saved, current ?? null, rangeStart, rangeEnd, preview.proposed.map((block) => block.id), expectedConflicts);
      setCurrent(saved);
      setPreview(undefined);
      setError("");
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setPreview(undefined); }
    finally { setBusy(false); }
  }
  async function saveSeries() {
    if (busy || !writable) return;
    setBusy(true);
    setError("");
    try {
      const saved = itemSchema.parse(record());
      if (saved.kind !== "commitmentSeries") throw new Error("Invalid recurrence details.");
      await save(saved, current ?? null);
      setCurrent(saved);
      setPreview(undefined);
      setPreviewKey("");
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { setBusy(false); }
  }
  async function archive(entry: Item<"commitmentSeries">) {
    try { await save({ ...entry, archived: true }, entry); }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
  }

  return <section className="sf-stack ruled">
    <div className="sf-row"><div><h2>Recurring commitments</h2><p>Create a series, preview up to 31 days, then add dated agenda entries.</p></div><button className="secondary" disabled={!writable} onClick={() => edit()}>Add series</button></div>
    {series.length ? series.map((entry) => <div className="sf-row" key={entry.id}><span><strong>{entry.title}</strong> · {entry.category} · {entry.weekdays.map((day) => week[day - 1][1]).join(", ")}</span><div className="actions"><button className="secondary" disabled={!writable} onClick={() => edit(entry)}>Edit future schedule</button><button className="secondary" disabled={!writable} onClick={() => archive(entry)}>Archive</button></div></div>) : <p>No recurring commitments yet.</p>}
    {open && <div className="sf-form">
      <h3>{current ? "Edit future recurrence" : "New recurring commitment"}</h3>
      <label>Title<input value={title} maxLength={200} required onChange={(event) => setTitle(event.target.value)} /></label>
      <div className="sf-fields"><label>Type<select value={category} onChange={(event) => setCategory(event.target.value as Category)}>{["school", "tuition", "commute", "meal", "rest", "personal", "sleep"].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
      {(["school", "tuition"].includes(category)) && <label>Subject (optional)<select value={subject} onChange={(event) => setSubject(event.target.value)}><option value="">None</option>{itemsOf(items, "subject").map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}</select></label>}
      <label>Start time<input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} /></label><label>Duration (minutes)<input type="number" min={1} max={1440} value={duration} onChange={(event) => setDuration(event.target.value)} /></label></div>
      <fieldset><legend>Weekdays (Monday = 1)</legend><div className="actions">{week.map(([day, label]) => <label key={day}><input type="checkbox" checked={weekdays.includes(day)} onChange={() => setWeekdays((days) => days.includes(day) ? days.filter((value) => value !== day) : [...days, day].sort())} />{label}</label>)}</div></fieldset>
      <div className="sf-fields"><label>Effective start<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label><label>End date (optional)<input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label><label>Preview from<input type="date" value={rangeStart} onChange={(event) => setRangeStart(event.target.value)} /></label><label>Preview through<input type="date" value={rangeEnd} onChange={(event) => setRangeEnd(event.target.value)} /></label></div>
      <fieldset><legend>Skip a future occurrence</legend><div className="actions"><label>Skip date<input type="date" value={skipDate} onChange={(event) => setSkipDate(event.target.value)} /></label><button type="button" className="secondary" disabled={!skipDate || skippedDates.includes(skipDate)} onClick={() => { setSkippedDates((dates) => [...dates, skipDate].sort()); setSkipDate(""); setPreview(undefined); }}>Add skipped date</button></div>{skippedDates.map((date) => <button type="button" className="bare" key={date} onClick={() => { setSkippedDates((dates) => dates.filter((value) => value !== date)); setPreview(undefined); }}>Remove skip · {date}</button>)}</fieldset>
      <div className="actions"><button type="button" className="primary" disabled={!writable || busy} onClick={() => void saveSeries()}>Save series</button><button type="button" className="secondary" disabled={!writable || busy} onClick={prepare}>Preview dates</button><button type="button" className="secondary" disabled={busy} onClick={() => { setOpen(false); setPreview(undefined); }}>Cancel</button></div>
      {preview && <div role="status"><p>{preview.proposed.length} occurrence{preview.proposed.length === 1 ? "" : "s"} ready · {preview.existing.length} already present · {preview.skipped.length} skipped.</p>{preview.conflicts.map(({ occurrence, conflictingIds }) => <p key={occurrence.id}>Excluded {occurrence.date}: conflicts with {conflictingIds.join(", ")}.</p>)}<form onSubmit={confirmGeneration}><button className="primary" disabled={!writable || busy || !preview.proposed.length}>Save series and generate occurrences</button></form></div>}
      {error && <p role="alert">{error}</p>}
      {!writable && <p role="status">Connect and sync before changing recurring commitments.</p>}
    </div>}
  </section>;
}
