import type { TopicIndex } from "./al";

export function projectTopics(index: TopicIndex, subject: string) {
  return index.under(subject).map((topic) => {
    const parents = index.breadcrumb(topic.id).slice(0, -1);
    let grade = "Unassigned",
      term = "Unassigned",
      offset = 0;
    const g = /^(?:grade|gr\.?)\s*[-:]?\s*(12|13)$/i.exec(
      parents[0]?.title.trim() ?? "",
    );
    if (g) {
      grade = "Grade " + g[1];
      offset++;
    }
    const t = /^(?:term\s*[-:]?\s*([123])|([123])(?:st|nd|rd)?\s*term)$/i.exec(
      parents[offset]?.title.trim() ?? "",
    );
    if (t) {
      term = "Term " + (t[1] ?? t[2]);
      offset++;
    }
    const chapter = parents[offset];
    const path = parents.map((p) => p.title).join(" › ");
    return {
      topic,
      grade,
      term,
      path,
      chapter,
      group: chapter?.id ?? parents.at(-1)?.id ?? subject,
      label: [
        ...parents.slice(0, offset).map((p) => p.title),
        chapter?.title ?? "Other topics",
      ].join(" · "),
      context: parents
        .slice(offset + 1)
        .map((p) => p.title)
        .join(" › "),
      search: (path + " " + topic.title).toLowerCase(),
    };
  });
}
export type Leaf = ReturnType<typeof projectTopics>[number];
export function visibleTopics(
  rows: Leaf[],
  grade = "",
  term = "",
  search = "",
  matches: (row: Leaf) => boolean = () => true,
) {
  const q = search.trim().toLowerCase();
  const visible = rows.filter((r) =>
    q
      ? r.search.replaceAll(" › ", " ").includes(q.replaceAll(" › ", " "))
      : (!grade || grade === r.grade) &&
        (!term || term === r.term) &&
        matches(r),
  );
  const groups = new Map<string, Leaf[]>();
  for (const row of visible) {
    const list = groups.get(row.group) ?? [];
    list.push(row);
    groups.set(row.group, list);
  }
  return { groups, ids: visible.map((r) => r.topic.id), total: rows.length };
}
