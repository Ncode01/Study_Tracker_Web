import { memo } from "react";
import {
  Check,
  Circle,
  CircleDashed,
  CircleDot,
  CircleSlash,
  Flag,
  Minus,
  CheckCheck,
  HelpCircle,
} from "lucide-react";
import { dayDistance, sourceLabels, sources, type Source } from "./al";
import type { Topic } from "./syllabus-view";
import type { Learning } from "./marks";
export type RowAction = (
  topic: Topic,
  action: Source | "me" | "exam" | "open" | "review" | "select",
  range?: boolean,
) => void;
export type CoverageState =
  | "Unknown"
  | "Covered"
  | "Covered · Missed"
  | "Covered · Caught up"
  | "Tracking off";
const icons = {
  "Not started": Circle,
  Learning: CircleDashed,
  Practicing: CircleDot,
  Confident: Check,
};
const coverageIcons = {
  Unknown: HelpCircle,
  Covered: Check,
  "Covered · Missed": CircleSlash,
  "Covered · Caught up": CheckCheck,
  "Tracking off": Minus,
};

export const StudyRow = memo(function StudyRow({
  topic,
  active,
  checked,
  context,
  state,
  included,
  school,
  tuition,
  today,
  pending,
  action,
}: {
  topic: Topic;
  active: boolean;
  checked: boolean;
  context: string;
  state: Learning;
  included?: boolean;
  school: CoverageState;
  tuition: CoverageState;
  today: string;
  pending: string;
  action: RowAction;
}) {
  const due = topic.schedule?.due,
    days = due ? dayDistance(today, due) : 0;
  const revision = due
    ? days < 0
      ? "Overdue " + -days + "d"
      : days === 0
        ? "Today"
        : days + "d"
    : "–";
  const Personal = icons[state];
  const cue = (key: string) => (pending.includes(key) ? true : undefined);
  return (
    <tr id={"row-" + topic.id} data-active={active} data-checked={checked}>
      <td>
        <div className="topicCell">
          <label>
            <input
              type="checkbox"
              aria-label={"Select " + topic.title}
              checked={checked}
              onChange={(e) =>
                action(topic, "select", (e.nativeEvent as MouseEvent).shiftKey)
              }
            />
          </label>
          <button
            aria-expanded={active}
            aria-label={topic.title}
            onClick={() => action(topic, "open")}
          >
            {context && <small>{context}</small>}
            {topic.title}
          </button>
        </div>
      </td>
      {sources.map((source) => {
        const status = source === "school" ? school : tuition,
          Icon = coverageIcons[status];
        const label = [sourceLabels[source], status, topic.title].join(" · ");
        return (
          <td key={source}>
            <button
              className="inkMark"
              aria-busy={cue(source)}
              data-pending={cue(source)}
              data-mark={status}
              aria-label={label}
              aria-description={
                status === "Tracking off"
                  ? "Enable Class tracking"
                  : status === "Unknown"
                    ? "Mark covered"
                    : "Undo quick mark or review history"
              }
              title={label}
              onClick={() => action(topic, source)}
            >
              <Icon aria-hidden size={19} />
              <small>{sourceLabels[source]}</small>
            </button>
          </td>
        );
      })}
      <td>
        <button
          className="inkMark"
          aria-busy={cue("me")}
          aria-description={
            state === "Confident" ? "Return to Practicing" : "Mark confident"
          }
          data-pending={cue("me")}
          data-mark={state}
          aria-label={"Me · " + state + " · " + topic.title}
          title={
            state === "Confident" ? "Return to Practicing" : "Mark confident"
          }
          onClick={() => action(topic, "me")}
        >
          <Personal aria-hidden size={19} />
          <small>Me</small>
        </button>
      </td>
      <td>
        <button
          className="inkMark"
          aria-busy={cue("exam")}
          data-pending={cue("exam")}
          aria-label={
            "Exam · " +
            (included === undefined
              ? "Select or create"
              : included
                ? "Remove"
                : "Include") +
            " · " +
            topic.title
          }
          aria-pressed={included}
          title={
            included === undefined
              ? "Choose exam"
              : included
                ? "Remove from exam"
                : "Include in exam"
          }
          onClick={() => action(topic, "exam")}
        >
          <Flag aria-hidden size={19} className={included ? "flagged" : ""} />
          <small>Exam</small>
        </button>
      </td>
      <td>
        <button
          className={"inkMark revision " + (days < 0 ? "missed" : "")}
          aria-label={
            "Revision · " +
            (due ? revision + " · " + due : "Not enrolled") +
            " · " +
            topic.title
          }
          onClick={() => action(topic, "review")}
        >
          {revision}
          <small>Rev.</small>
        </button>
      </td>
    </tr>
  );
});
