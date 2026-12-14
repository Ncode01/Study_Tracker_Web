import type { Item } from "./domain";
import { learningOf, type TopicIndex, type Source } from "./al";

export type Topic = Item<"topic">;
export type Chapter = {
  id: string;
  title: string;
  grade: string;
  term: string;
  branch?: Topic;
  leaves: Topic[];
};
export function progress(leaves: Topic[]) {
  const count = leaves.filter((t) => learningOf(t) === "Confident").length;
  return {
    count,
    percent: leaves.length ? Math.round((count * 100) / leaves.length) : 0,
  };
}

// Grade and term headings are imported topics. Keep their original IDs and
// hierarchy, including any sub-sections below a chapter.
export function chaptersFor(subject: Item<"subject">, topics: TopicIndex) {
  const result = new Map<string, Chapter>();
  for (const leaf of topics.under(subject.id)) {
    const path = topics.breadcrumb(leaf.id);
    let grade = "",
      term = "",
      root = subject.id;
    let branch: Topic | undefined;
    for (const node of path.slice(0, -1)) {
      const g = node.title.match(/\b(?:grade|gr\.?)\s*(12|13)\b/i);
      const t = node.title.match(/\bterm\s*([123])\b/i);
      const word = node.title.match(
        /\b(first|second|third|1st|2nd|3rd)\s+term\b/i,
      );
      if (!g && !t && !word) {
        branch = node;
        break;
      }
      root = node.id;
      if (g) grade = "Grade " + g[1];
      if (t) term = "Term " + t[1];
      if (word)
        term =
          "Term " +
          (1 +
            (["first", "second", "third", "1st", "2nd", "3rd"].indexOf(
              word[1].toLowerCase(),
            ) %
              3));
    }
    const id = branch?.id ?? root;
    const chapter = result.get(id) ?? {
      id,
      branch,
      title:
        branch?.title ??
        (root === subject.id ? subject.title : "General topics"),
      grade,
      term,
      leaves: [] as Topic[],
    };
    chapter.leaves.push(leaf);
    result.set(id, chapter);
  }
  return [...result.values()];
}

// One deterministic document per leaf and source, even with 100-character imported IDs.
export async function quickLesson(
  topic: Topic,
  source: Source,
  date: string,
): Promise<Item<"lesson">> {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(topic.id),
  );
  const id =
    "coverage-" +
    source +
    "-" +
    Array.from(new Uint8Array(hash), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
  return {
    kind: "lesson",
    id,
    track: "al-2028",
    created: new Date().toISOString(),
    quickCoverage: true,
    source,
    subject: topic.subject,
    date,
    attendance: "unknown",
    topicIds: [topic.id],
    caughtUpTopicIds: [],
  };
}
export function isQuick(lesson: Item<"lesson">) {
  return (
    lesson.quickCoverage &&
    lesson.id.startsWith("coverage-" + lesson.source + "-") &&
    lesson.attendance === "unknown" &&
    lesson.topicIds.length === 1 &&
    !lesson.caughtUpTopicIds.length &&
    !lesson.notes
  );
}
