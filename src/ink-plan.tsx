import { useState } from "react";
import { shiftDay } from "./calculations";
import { InkSelect, options } from "./ink";
import { useToday } from "./study-ui";

export function PlanFields({
  count,
  initial,
  minutes = 30,
}: {
  count?: number;
  initial: string;
  minutes?: number;
}) {
  const today = useToday(),
    tomorrow = shiftDay(today, 1);
  const [date, setDate] = useState(today),
    [duration, setDuration] = useState(String(minutes)),
    [purpose, setPurpose] = useState(initial);
  const total = Number(duration) * (count ?? 1);
  return (
    <div className="inkPlan">
      <div className="presets">
        {[
          [today, "Today"],
          [tomorrow, "Tomorrow"],
        ].map(([value, label]) => (
          <button
            type="button"
            key={value}
            aria-pressed={date === value}
            onClick={() => setDate(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <label>
        Date
        <input
          type="date"
          required
          name="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <div className="presets">
        {[15, 30, 60, 90].map((m) => (
          <button
            type="button"
            key={m}
            aria-pressed={duration === String(m)}
            onClick={() => setDuration(String(m))}
          >
            {m}m
          </button>
        ))}
      </div>
      <label>
        {count ? "Minutes per topic" : "Minutes"}
        <input
          type="number"
          required
          name="minutes"
          value={duration}
          min={1}
          max={1440}
          onChange={(e) => setDuration(e.target.value)}
        />
      </label>
      <label>
        Purpose
        <InkSelect
          label={count ? "Purpose" : "Plan purpose"}
          name="purpose"
          value={purpose}
          items={options(["Learning", "Practicing", "Revising"])}
          onValue={setPurpose}
        />
      </label>
      {count && (
        <p role="status">
          <strong>
            {count} {count === 1 ? "task" : "separate tasks"} ·{" "}
            {Math.floor(total / 60)}h {total % 60}m total
          </strong>
          <br />
          {count} {count === 1 ? "topic" : "topics"} × {duration || 0} minutes ·{" "}
          {date}
        </p>
      )}
    </div>
  );
}
