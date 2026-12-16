import {
  collection,
  doc,
  getDocsFromServer,
  query,
  where,
  type Firestore,
  type Transaction,
} from "firebase/firestore";
import {
  hasTopicHistory,
  itemSchema,
  itemsOf,
  newTopicReferences,
  requiresLeaf,
  topicLinkProblem,
  topicReferences,
  validateHierarchyChange,
  validateTopicIdentity,
  type Item,
} from "./domain";

type Topic = Item<"topic">;

// A scope can contain 500 topics. Shard the phantom-write guards so a single
// scope fits in the same transaction without a marker write per topic.
export function relationshipBucket(
  scope: "topics" | "tree" | "assessment",
  id: string,
) {
  let hash = 2166136261;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return scope + "-" + ((hash >>> 0) % 32);
}

function chunks(ids: Set<string>) {
  const values = [...ids];
  return Array.from({ length: Math.ceil(values.length / 30) }, (_, index) =>
    values.slice(index * 30, (index + 1) * 30),
  );
}

export function topicCoordinator(db: Firestore, uid: string) {
  const records = collection(db, "users", uid, "records");
  const markers = collection(db, "users", uid, "relationshipVersions");
  const topicBucket = (id: string) => relationshipBucket("topics", id);
  const tree = (subject: string) => relationshipBucket("tree", subject);
  return async function coordinateTopics(
    tx: Transaction,
    after: Item[],
    before: Item[],
    deleted: string[] = [],
    historical = false,
  ) {
    const old = new Map(before.map((item) => [item.id, item]));
    const changes = new Map(after.map((item) => [item.id, item]));
    const removed = new Set(deleted);
    const addedLinks = after.flatMap((item) =>
      newTopicReferences(item, old.get(item.id)).map((id) => ({ item, id })),
    );
    const structural = itemsOf(after, "topic").filter((topic) => {
      const previous = old.get(topic.id);
      return (
        previous?.kind !== "topic" ||
        previous.subject !== topic.subject ||
        previous.track !== topic.track ||
        previous.parent !== topic.parent ||
        !!previous.archived !== !!topic.archived
      );
    });
    const deletedTopics = itemsOf(before, "topic").filter((topic) =>
      removed.has(topic.id),
    );
    const subjects = new Set<string>();
    for (const subject of itemsOf(before, "subject")) {
      const changed = changes.get(subject.id);
      if (
        removed.has(subject.id) ||
        (changed?.kind === "subject" && changed.track !== subject.track)
      )
        subjects.add(subject.id);
    }
    const moving = new Map<string, Topic>();
    const newParents = new Set<string>();
    for (const topic of structural) {
      const previous = old.get(topic.id);
      subjects.add(topic.subject);
      if (previous?.kind === "topic") {
        subjects.add(previous.subject);
        if (
          previous.subject !== topic.subject ||
          previous.track !== topic.track
        )
          moving.set(topic.id, previous);
      }
      if (
        topic.parent &&
        (previous?.kind !== "topic" || previous.parent !== topic.parent)
      )
        newParents.add(topic.parent);
    }
    for (const topic of deletedTopics) subjects.add(topic.subject);
    if (!addedLinks.length && !subjects.size) return;

    const targets = new Map<string, Promise<Item | undefined>>();
    const live = (id: string) => {
      const known = targets.get(id);
      if (known) return known;
      const loading = tx.get(doc(records, id)).then((snapshot) => {
        if (!snapshot.exists()) return undefined;
        const item = itemSchema.parse(snapshot.data());
        if (item.id !== id)
          throw Error("Record ID changed. Refresh and try again.");
        return item;
      });
      targets.set(id, loading);
      return loading;
    };
    const leafTargets = new Set<string>();
    const linkedTopics = await Promise.all(
      addedLinks.map(async ({ item, id }) => {
        const topic = removed.has(id)
          ? undefined
          : (changes.get(id) ?? (await live(id)));
        const problem = topicLinkProblem(item, topic, false);
        if (
          problem ||
          (topic?.kind === "topic" && topic.archived && !historical)
        )
          throw Error(
            `${problem ?? "Topic is archived"} (${id}). Refresh the selection.`,
          );
        if (topic?.kind === "topic" && requiresLeaf(item))
          leafTargets.add(topic.id);
        return id;
      }),
    );

    const reverseChecks = new Set([
      ...moving.keys(),
      ...deletedTopics.map((topic) => topic.id),
      ...newParents,
    ]);
    // The web SDK cannot query inside a transaction. Read the guards before
    // discovering matches. A concurrent insertion or tree edit then forces
    // this transaction to retry the discovery against the server.
    const treeGuards = new Set([...subjects].map(tree));
    const guards = new Set([
      ...treeGuards,
      ...[...reverseChecks].map(topicBucket),
    ]);
    for (const id of leafTargets) {
      const topic = changes.get(id) ?? (await live(id));
      if (topic?.kind === "topic") guards.add(tree(topic.subject));
    }
    await Promise.all([...guards].map((key) => tx.get(doc(markers, key))));

    const [trees, children, references, subjectDocs] = await Promise.all([
      Promise.all(
        [...subjects].map((id) =>
          getDocsFromServer(
            query(
              records,
              where("kind", "==", "topic"),
              where("subject", "==", id),
            ),
          ),
        ),
      ),
      Promise.all(
        chunks(leafTargets).map((ids) =>
          getDocsFromServer(query(records, where("parent", "in", ids))),
        ),
      ),
      Promise.all(
        chunks(reverseChecks).flatMap((ids) => [
          getDocsFromServer(query(records, where("topic", "in", ids))),
          getDocsFromServer(
            query(records, where("topicIds", "array-contains-any", ids)),
          ),
        ]),
      ),
      Promise.all([...subjects].map(live)),
    ]);
    const tracked = new Set<string>();
    for (const result of references)
      for (const snapshot of result.docs) {
        const parsed = itemSchema.safeParse(snapshot.data());
        if (parsed.success) {
          for (const id of topicReferences(parsed.data)) tracked.add(id);
        } else {
          const raw = snapshot.data();
          for (const id of reverseChecks)
            if (
              raw.topic === id ||
              (Array.isArray(raw.topicIds) && raw.topicIds.includes(id))
            )
              tracked.add(id);
        }
      }
    for (const [id, original] of moving) {
      const topic = changes.get(id);
      if (topic?.kind === "topic")
        validateTopicIdentity(topic, original, tracked.has(id));
    }
    for (const topic of deletedTopics)
      if (tracked.has(topic.id) || hasTopicHistory(topic))
        throw Error("This topic has study history. Archive it instead.");

    const currentTopics = trees.flatMap((result) =>
      result.docs.map((snapshot) => itemSchema.parse(snapshot.data())),
    );
    const currentSubjects = subjectDocs.filter(
      (item): item is Item<"subject"> => item?.kind === "subject",
    );
    if (subjects.size) {
      const parents = new Set(
        itemsOf(currentTopics, "topic").map((topic) => topic.parent),
      );
      for (const id of newParents) {
        const previous = currentTopics.find((item) => item.id === id);
        if (
          previous?.kind === "topic" &&
          !parents.has(id) &&
          (previous.schedule || tracked.has(id))
        )
          throw Error(
            "This topic already has study history. Create a sibling or add a subtopic elsewhere.",
          );
      }
      const beforeTree = [...currentSubjects, ...currentTopics];
      const afterTree = [
        ...beforeTree.filter(
          (item) => !removed.has(item.id) && !changes.has(item.id),
        ),
        ...itemsOf(after, "subject"),
        ...itemsOf(after, "topic").filter((topic) =>
          subjects.has(topic.subject),
        ),
      ];
      validateHierarchyChange(afterTree, beforeTree);
    }

    const conflictingChild =
      children.some((result) =>
        result.docs.some(
          (snapshot) => !removed.has(snapshot.id) && !changes.has(snapshot.id),
        ),
      ) ||
      itemsOf(after, "topic").some(
        (topic) => topic.parent && leafTargets.has(topic.parent),
      );
    if (conflictingChild) throw Error("Choose a topic that has no subtopics.");
    const writes = new Set([...treeGuards, ...linkedTopics.map(topicBucket)]);
    const stamp = crypto.randomUUID();
    for (const key of writes) tx.set(doc(markers, key), { stamp });
  };
}
