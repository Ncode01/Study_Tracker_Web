import { memo } from "react";
import {
  CalendarDays,
  ChevronDown,
  Pencil,
  Undo2,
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
import { InkMenu } from "./ink";
import { LEARNING } from "./domain";
export type CoverageCommand =
  "cover" | "remove" | "missed" | "catch" | "reverse" | "history" | "record";
export type RowAction = (
  topic: Topic,
  action:
    | Learning
    | { source: Source; command: CoverageCommand }
    | Source
    | "me"
    | "exam"
    | "open"
    | "review"
    | "select",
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

const descriptions = {
  "Not started": "I haven’t studied this yet.",
  Learning: "I’m still understanding the theory.",
  Practicing: "I understand it but need more practice.",
  Confident: "I can handle questions independently.",
};
export function learningCommands(
  run: (state: Learning) => void,
  current?: Learning,
) {
  return LEARNING.map((state) => {
    const Icon = icons[state];
    return {
      label: state,
      icon: <Icon size={17} />,
      current: state === current,
      description: descriptions[state],
      run: () => run(state),
    };
  });
}
export function coverageCommands(
  run: (command: CoverageCommand) => void,
  {
    unknown,
    quick,
    missed,
    caught,
    bulk = false,
  }: {
    unknown: boolean;
    quick: boolean;
    missed: boolean;
    caught: boolean;
    bulk?: boolean;
  },
) {
  const option = (
    command: CoverageCommand,
    label: string,
    Icon: typeof Check,
  ) => ({
    label,
    icon: (
      <Icon size={17} className={command === "missed" ? "missed" : undefined} />
    ),
    run: () => run(command),
  });
  return [
    ...(unknown ? [option("cover", "Mark covered", Check)] : []),
    option("missed", "Mark missed", CircleSlash),
    ...(missed ? [option("catch", "Mark caught up", CheckCheck)] : []),
    ...(caught ? [option("reverse", "Undo catch-up", Undo2)] : []),
    ...(quick
      ? [
          option(
            "remove",
            bulk ? "Remove quick marks" : "Remove quick mark",
            Minus,
          ),
        ]
      : []),
    ...(!bulk
      ? [
          option("record", "Record lesson details", Pencil),
          option("history", "Lesson history", CalendarDays),
        ]
      : []),
  ];
}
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
  quick,
  caught,
  historical,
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
  quick: string;
  caught: string;
  historical: string;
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
            type="button"
            aria-expanded={active}
            aria-controls={active ? "active-topic-detail" : undefined}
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
            <div className="inkPair">
              <button
                type="button"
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
                      : historical.includes(source)
                        ? "Review lesson history and attendance"
                        : "Remove quick mark"
                }
                title={label}
                onClick={() => action(topic, source)}
              >
                <Icon aria-hidden size={19} />
                <small>{sourceLabels[source]}</small>
              </button>
              <InkMenu
                label={
                  "Options for " + sourceLabels[source] + " · " + topic.title
                }
                heading={sourceLabels[source] + " coverage"}
                context={topic.title}
                commands={
                  status === "Tracking off"
                    ? [
                        {
                          label: "Enable Class tracking",
                          run: () => action(topic, source),
                        },
                      ]
                    : coverageCommands(
                        (command) => action(topic, { command, source }),
                        {
                          unknown: status === "Unknown",
                          quick: quick.includes(source),
                          missed: status === "Covered · Missed",
                          caught: caught.includes(source),
                        },
                      )
                }
              >
                <ChevronDown size={14} />
              </InkMenu>
            </div>
          </td>
        );
      })}
      <td>
        <div className="inkPair">
          <button
            type="button"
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
          <InkMenu
            heading="My understanding"
            context={topic.title}
            label={"Learning options · " + topic.title}
            commands={learningCommands((value) => action(topic, value), state)}
          >
            <ChevronDown size={14} />
          </InkMenu>
        </div>
      </td>
      <td>
        <button
          type="button"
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
          type="button"
          className={"inkMark revision " + (days < 0 ? "missed" : "")}
          aria-label={
            "Revision · " +
            (due ? revision + " · " + due : "Not enrolled") +
            " · " +
            topic.title
          }
          aria-haspopup="dialog"
          aria-description="Open revision actions and history"
          onClick={() => action(topic, "review")}
        >
          {revision}
          <small>Rev.</small>
        </button>
      </td>
    </tr>
  );
});
