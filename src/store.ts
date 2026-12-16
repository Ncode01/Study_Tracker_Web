import { mergeCatchUp } from "./lesson-marks";
import { isQuick } from "./syllabus-view";
import { equal } from "./equal";
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import {
  collection,
  getDocsFromServer,
  query,
  where,
  limit,
  connectFirestoreEmulator,
  deleteField,
  doc,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  runTransaction,
  writeBatch,
} from "firebase/firestore";
import { previewOccurrences } from "./commitments";
import {
  DEFAULT_INTERVALS,
  defaultSubjects,
  itemSchema,
  itemsOf,
  validateGraph,
  type Item,
} from "./domain";
import { dayKey } from "./calculations";
import { learningStatus, nextTopicSchedule, reviewChange } from "./al";

import { applied, matchesMark, type MarkWrite } from "./marks";
export type Snapshot = {
  records: Item[];
  invalid: { id: string; data: unknown }[];
  fromCache: boolean;
  pending: boolean;
};
export type ReviewInput = {
  topicId: string;
  expected: number;
  eventId: string;
  outcome: Item<"topicReview">["outcome"];
  date: string;
  intervals: Item<"preferences">["intervals"];
  note?: string;
  minutes?: number;
  session?: Item<"session">;
  sessionId?: string;
};
export type Correction = {
  topicId: string;
  eventId: string;
  expected: number;
  correctionId: string;
  outcome: Exclude<ReviewInput["outcome"], "Learned">;
};
export interface Repository {
  readBackupSnapshot(): Promise<Snapshot>;
  subscribe(
    next: (snapshot: Snapshot) => void,
    error: (error: unknown) => void,
  ): () => void;
  commitMark(write: MarkWrite): Promise<void>;
  put(item: Item, baseline?: Item): Promise<void>;
  batch(items: Item[], insertOnly?: boolean): Promise<void>;
  generateCommitments(series: Item<"commitmentSeries">, baseline: Item<"commitmentSeries"> | null, rangeStart: string, rangeEnd: string, expectedIds: string[], expectedConflicts: string[]): Promise<void>;
  remove(ids: string[]): Promise<void>;
  archiveTopics(ids: string[]): Promise<void>;
  commitChanges(
    changes: Item[],
    baselines: Item[],
    deleted?: string[],
  ): Promise<void>;
  applyPlan(changes: Item<"task">[], baselines: Item[]): Promise<void>;
  orderPlan(ordered: Item<"task">[]): Promise<void>;
  catchUp(lessons: string[], topicId: string, done: boolean): Promise<void>;
  commitReview(input: ReviewInput): Promise<void>;
  correctReview(input: Correction): Promise<void>;
  undoEnrollment(topic: Item<"topic">): Promise<void>;
}
const clean = (item: Item): Record<string, unknown> =>
  JSON.parse(JSON.stringify(itemSchema.parse(item)));
function enforceRuleAccessBudget(items: Item[]) {
  const ids = new Set<string>();
  const add = (value?: string) => { if (value) ids.add(value); };
  for (const item of items) {
    if (item.kind === "paperPractice") { add(item.subject); add(item.assessmentId); }
    if (item.kind === "task" || item.kind === "session") {
      add(item.recordingId); add(item.paperPracticeId);
      if (item.kind === "task" && item.backlogSource) {
        add(item.backlogSource.sourceId); add(item.backlogSource.eventId);
      }
      if (item.kind === "session" && item.reviewId) add(item.reviewId);
    }
    if (item.kind === "topicReview") add(item.sessionId);
    if (item.kind === "lesson") add(item.blockId);
    if (item.kind === "recording") add(item.lessonId);
    if (item.kind === "block") add(item.seriesId);
    if (item.kind === "commitmentSeries") add(item.subject);
  }
  if (ids.size > 20)
    throw new Error("This linked change exceeds Firestore's transaction security-rule access limit. Save a smaller compatible group.");
}
// Firestore's default query order is document ID. Keep references stable
// across metadata events and replace only documents whose content changed.
export class SnapshotCache {
  private valid = new Map<string, Item>();
  private invalid = new Map<string, Snapshot["invalid"][number]>();
  private data: Pick<Snapshot, "records" | "invalid"> = {
    records: [],
    invalid: [],
  };
  apply(
    changes: readonly { type: string; doc: { id: string; data(): unknown } }[],
  ) {
    let changed = false;
    for (const { type, doc } of changes) {
      const { id } = doc;
      if (type === "removed") {
        changed = this.valid.delete(id) || this.invalid.delete(id) || changed;
        continue;
      }
      const data = doc.data(),
        parsed = itemSchema.safeParse(data);
      if (parsed.success && parsed.data.id === id) {
        if (equal(this.valid.get(id), parsed.data)) continue;
        this.valid.set(id, parsed.data);
        this.invalid.delete(id);
      } else {
        if (this.invalid.has(id) && equal(this.invalid.get(id)?.data, data))
          continue;
        this.invalid.set(id, { id, data });
        this.valid.delete(id);
      }
      changed = true;
    }
    if (changed) {
      const order = (a: { id: string }, b: { id: string }) =>
        a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      this.data = {
        records: [...this.valid.values()].sort(order),
        invalid: [...this.invalid.values()].sort(order),
      };
    }
    return this.data;
  }
}

const env = import.meta.env;
export const accounts = {
  nadula: {
    email: "nadula@studyforge.example",
    uid: env.VITE_FIREBASE_NADULA_UID as string | undefined,
  },
  hesara: {
    email: "hesara@studyforge.example",
    uid: env.VITE_FIREBASE_HESARA_UID as string | undefined,
  },
} as const;

export function isUsername(value: string): value is keyof typeof accounts {
  return Object.hasOwn(accounts, value);
}
const app =
  env.VITE_FIREBASE_API_KEY &&
  env.VITE_FIREBASE_PROJECT_ID &&
  env.VITE_FIREBASE_AUTH_DOMAIN &&
  env.VITE_FIREBASE_APP_ID
    ? initializeApp({
        apiKey: env.VITE_FIREBASE_API_KEY,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        appId: env.VITE_FIREBASE_APP_ID,
      })
    : null;
export const auth = app ? getAuth(app) : null;
const firestore = app
  ? initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    })
  : null;

if ((env.MODE === "test" || env.VITE_FIREBASE_USE_EMULATORS === "true") && auth && firestore) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(firestore, "127.0.0.1", 8180);
}

export const cloudRepository = (uid: string): Repository => {
  if (
    !firestore ||
    !Object.values(accounts).some((account) => account.uid === uid)
  )
    throw new Error("Only a configured account can open a workspace.");
  const db = firestore;
  const records = collection(db, "users", uid, "records");
  const ref = (id: string) => doc(records, id);
  const stale =
    "This record changed on another device. Reload it and try again.";
  const staleReview = "Topic changed on another device. Reload review.";
  return {
    async readBackupSnapshot() {
      if (auth?.currentUser?.uid !== uid) {
        throw new Error(
          "Sign in to this workspace before exporting a backup.",
        );
      }

      const result = await getDocsFromServer(records);

      if (auth?.currentUser?.uid !== uid) {
        throw new Error("The signed-in account changed during export.");
      }

      if (result.metadata.fromCache || result.metadata.hasPendingWrites) {
        throw new Error(
          "The server backup is not fully synchronized. Finish saving and retry the export.",
        );
      }

      const cache = new SnapshotCache();
      const data = cache.apply(
        result.docs.map((document) => ({ type: "added", doc: document })),
      );
      return { ...data, fromCache: false, pending: false };
    },
    subscribe(next, error) {
      const cache = new SnapshotCache();
      let alive = true,
        seeding = false;
      const unsubscribe = onSnapshot(
        records,
        { includeMetadataChanges: true },
        (snapshot) => {
          const fromCache = snapshot.metadata.fromCache,
            pending = snapshot.metadata.hasPendingWrites;
          if (!alive) return;
          const data = cache.apply(snapshot.docChanges());
          if (snapshot.empty && !fromCache && !pending && !seeding) {
            seeding = true;
            void this.batch(defaultSubjects(), true).catch((failure) => {
              if (alive) error(failure);
            });
            return;
          }
          next({ ...data, fromCache, pending });
        },
        error,
      );
      return () => {
        alive = false;
        unsubscribe();
      };
    },
    async commitMark(write) {
      const { before, after, topics, kind } = write;
      if (Math.max(before.length, after.length) > 400)
        throw Error("Save at most 400 records together.");
      const ids = new Set([...before, ...after, ...topics].map((t) => t.id));
      const lesson = after[0] ?? before[0];
      if (lesson?.kind === "lesson") {
        if (lesson.source === "tuition") ids.add("al-preferences");
        // The web SDK cannot transact a query. Discover other observations
        // with bounded server queries, then verify their IDs and deterministic
        // targets together inside the transaction, including on retry.
        if (kind !== "catchUp" && after.length)
          for (let start = 0; start < topics.length; start += 30) {
            const part = topics.slice(start, start + 30).map((t) => t.id);
            const matches = await getDocsFromServer(
              query(
                records,
                where("topicIds", "array-contains-any", part),
                limit(101),
              ),
            );
            if (matches.size > 100)
              throw Error(
                "Too many related records. Review lesson history and choose fewer topics.",
              );
            for (const d of matches.docs)
              if (d.data().kind === "lesson") ids.add(d.id);
            if (ids.size > 900)
              throw Error("Too many related lessons. Choose fewer topics.");
          }
      }
      const staleMark =
        "This mark changed on another device. Check the latest record before trying again.";
      await runTransaction(
        db,
        async (tx) => {
          const docs = await Promise.all([...ids].map((id) => tx.get(ref(id))));
          const current = new Map<string, Item>();
          for (const doc of docs)
            if (doc.exists()) {
              const parsed = itemSchema.parse(doc.data());
              if (parsed.id !== doc.id) throw Error(staleMark);
              current.set(doc.id, parsed);
            }
          if (applied(write, current)) return;
          for (const t of topics) {
            const live = current.get(t.id);
            if (
              live?.kind !== "topic" ||
              live.track !== "al-2028" ||
              live.archived ||
              live.subject !== t.subject ||
              live.parent !== t.parent
            )
              throw Error(staleMark);
          }
          if (lesson?.kind === "lesson") {
            const prefs = current.get("al-preferences");
            if (
              lesson.source === "tuition" &&
              prefs?.kind === "preferences" &&
              prefs.tuitionEnabled[lesson.subject] === false
            )
              throw Error("Class tracking is off.");
            if (kind === "catchUp") {
              const changes = after.map((a, n) =>
                mergeCatchUp(current.get(a.id), before[n], a),
              );
              if (changes.some((l) => !l)) throw Error(staleMark);
              for (const l of changes)
                if (l)
                  tx.update(ref(l.id), {
                    caughtUpTopicIds: l.caughtUpTopicIds,
                  });
              return;
            }
            const selected = new Set(topics.map((t) => t.id));
            const editing = new Set(before.map((b) => b.id));
            if (after.length)
              for (const item of current.values()) {
                if (
                  item.kind !== "lesson" ||
                  item.source !== lesson.source ||
                  editing.has(item.id) ||
                  !item.topicIds.some((id) => selected.has(id))
                )
                  continue;
                if (kind === "attendance") {
                  if (
                    isQuick(item) ||
                    !after.some(
                      (a) =>
                        a.kind === "lesson" &&
                        a.date === item.date &&
                        a.topicIds.some(
                          (id) =>
                            selected.has(id) && item.topicIds.includes(id),
                        ),
                    )
                  )
                    continue;
                  // Explicit corrections can address one of several existing lessons on that date.
                  if (
                    before.some(
                      (b) =>
                        b.kind === "lesson" &&
                        b.date === item.date &&
                        item.topicIds.every(
                          (id) => !selected.has(id) || b.topicIds.includes(id),
                        ),
                    )
                  )
                    continue;
                  throw Error(
                    "Another lesson exists on this date. Review lesson history before correcting it.",
                  );
                }
                throw Error(
                  "Coverage already exists. Check lesson history before marking again.",
                );
              }
            if (
              after.some(
                (item) => !editing.has(item.id) && current.has(item.id),
              )
            )
              throw Error(staleMark);
          }
          if (before.some((b) => !matchesMark(current.get(b.id), b)))
            throw Error(staleMark);
          if (!after.length) for (const item of before) tx.delete(ref(item.id));
          for (const item of after) {
            if (kind === "learning" && item.kind === "topic") {
              tx.update(ref(item.id), {
                learning: item.learning ?? deleteField(),
                status: item.status,
              });
            } else tx.set(ref(item.id), clean(item));
          }
        },
        { maxAttempts: 3 },
      );
    },
    async put(item, baseline) {
      await runTransaction(db, async (transaction) => {
        const target = ref(item.id),
          current = await transaction.get(target);
        const data = clean(item);
        if (!current.exists()) {
          if (baseline) throw new Error(stale);
          transaction.set(target, data);
          return;
        }
        const original = itemSchema.parse(current.data());
        if (equal(clean(original), data)) return;
        if (!baseline || original.kind !== baseline.kind)
          throw new Error(stale);
        const before = clean(baseline),
          actual = clean(original);
        if (
          item.kind === "topic" ||
          item.kind === "task" ||
          item.kind === "preferences"
        ) {
          const protectedFields = [
            "id",
            "kind",
            "track",
            "created",
            "schedule",
            "revisionSeq",
          ];
          const keys = [
            ...new Set([...Object.keys(data), ...Object.keys(before)]),
          ].filter(
            (key) =>
              !protectedFields.includes(key) && !equal(data[key], before[key]),
          );
          if (
            keys.some(
              (key) =>
                !equal(actual[key], before[key]) &&
                !equal(actual[key], data[key]),
            )
          )
            throw new Error(stale);
          for (const key of keys) {
            if (Object.hasOwn(data, key)) actual[key] = data[key];
            else delete actual[key];
          }
          transaction.set(target, clean(itemSchema.parse(actual)));
          return;
        }
        if (!equal(actual, before)) throw new Error(stale);
        transaction.set(target, data);
      });
    },
    async batch(items, insertOnly = false) {
      if (items.length > 400)
        throw new Error("Save at most 400 records together.");
      if (!items.length) return;
      enforceRuleAccessBudget(items);
      if (insertOnly) {
        await runTransaction(db, async (transaction) => {
          const documents = await Promise.all(
            items.map((item) => transaction.get(ref(item.id))),
          );
          if (
            documents.every((snapshot) => snapshot.exists()) &&
            documents.every((snapshot, i) =>
              equal(clean(itemSchema.parse(snapshot.data())), clean(items[i])),
            )
          )
            return;
          if (documents.some((snapshot) => snapshot.exists()))
            throw new Error(
              "New records appeared on another device. Preview the import again.",
            );
          items.forEach((item) => transaction.set(ref(item.id), clean(item)));
        });
        return;
      }
      const batch = writeBatch(db);
      for (const item of items) batch.set(ref(item.id), clean(item));
      await batch.commit();
    },
    async generateCommitments(series, baseline, rangeStart, rangeEnd, expectedIds, expectedConflicts) {
      const serverSnapshot = await getDocsFromServer(records);
      const rawById = new Map(serverSnapshot.docs.map((document) => [document.id, document.data()]));
      const current = serverSnapshot.docs.flatMap((document) => {
        const parsed = itemSchema.safeParse(document.data());
        return parsed.success ? [parsed.data] : [];
      });
      const validIds = new Set(current.map((record) => record.id));
      const fresh = previewOccurrences(series, rangeStart, rangeEnd, current);
      const actualIds = fresh.proposed.map((block) => block.id).sort();
      const actualConflicts = fresh.conflicts.map(({ occurrence, conflictingIds }) => `${occurrence.id}:${[...conflictingIds].sort().join(",")}`).sort();
      if (!equal(actualIds, [...expectedIds].sort()) || !equal(actualConflicts, [...expectedConflicts].sort()))
        throw Error("The schedule changed after preview. Review the dates again before generating occurrences.");
      if (actualIds.some((id) => rawById.has(id)))
        throw Error("An occurrence ID is occupied by a record that cannot be validated. Review the workspace before generating occurrences.");
      const occurrenceDates = new Set([
        ...fresh.proposed,
        ...fresh.existing,
        ...fresh.conflicts.map(({ occurrence }) => occurrence),
      ].map((block) => block.date));
      for (const document of serverSnapshot.docs) {
        if (validIds.has(document.id)) continue;
        const raw = document.data();
        if ((raw.kind === "block" || raw.kind === "task") && typeof raw.date === "string" && occurrenceDates.has(raw.date))
          throw Error("A scheduled record in this range cannot be validated. Review the workspace before generating occurrences.");
      }
      const relevant = current.filter((item) => (item.kind === "block" || item.kind === "task") && Boolean(item.date && occurrenceDates.has(item.date)));
      const expected = new Map<string, unknown>([[series.id, rawById.get(series.id)]]);
      for (const item of relevant) expected.set(item.id, rawById.get(item.id));
      for (const id of actualIds) expected.set(id, rawById.get(id));
      if (expected.size > 400) throw Error("Too many scheduled records to safely verify this occurrence window. Narrow the date range and retry.");
      await runTransaction(db, async (transaction) => {
        const documents = await Promise.all([...expected.keys()].map((id) => transaction.get(ref(id))));
        const actual = new Map(documents.map((document) => [document.id, document.exists() ? document.data() : undefined]));
        if ([...expected].some(([id, raw]) => !equal(actual.get(id), raw)))
          throw Error("The schedule changed after preview. Review the dates again before generating occurrences.");
        const actualSeriesRaw = actual.get(series.id);
        const actualSeries = actualSeriesRaw ? itemSchema.safeParse(actualSeriesRaw) : undefined;
        if (baseline ? !actualSeries?.success || !equal(actualSeries.data, baseline) : actualSeriesRaw !== undefined)
          throw Error(stale);
        const writes = [series, ...fresh.proposed];
        if (writes.length > 32) throw Error("Generate occurrences for no more than 31 days at a time.");
        transaction.set(ref(series.id), clean(series));
        fresh.proposed.forEach((block) => transaction.set(ref(block.id), clean(block)));
      });
    },
    async remove(ids) {
      if (ids.length > 400)
        throw new Error("Delete at most 400 records together.");
      const batch = writeBatch(db);
      for (const id of ids) batch.delete(ref(id));
      await batch.commit();
    },
    async applyPlan(changes, baselines) {
      const ids = new Set([...baselines, ...changes].map((item) => item.id));
      if (changes.length > 100 || ids.size + changes.length > 400)
        throw Error("Too many records for one preview.");
      await this.commitChanges(changes, baselines);
    },
    async commitChanges(changes, baselines, deleted = []) {
      if (new Set(changes.map((item) => item.id)).size !== changes.length ||
          new Set(baselines.map((item) => item.id)).size !== baselines.length ||
          new Set(deleted).size !== deleted.length)
        throw Error("Each record may appear only once in a transaction.");
      const expected = new Map(baselines.map((b) => [b.id, clean(b)]));
      const next = new Map(changes.map((t) => [t.id, clean(t)]));
      const ids = [...new Set([...expected.keys(), ...next.keys()])];
      enforceRuleAccessBudget(changes);
      if (deleted.some((id) => !expected.has(id) || next.has(id)))
        throw Error(stale);
      if (ids.length > 400 || changes.length + deleted.length > 400)
        throw Error("Too many records for one preview.");
      await runTransaction(db, async (tx) => {
        const docs = await Promise.all(ids.map((id) => tx.get(ref(id))));
        const current = docs.map((d) =>
          d.exists() ? clean(itemSchema.parse(d.data())) : undefined,
        );
        if (
          ids.every((id, i) =>
            equal(
              current[i],
              deleted.includes(id)
                ? undefined
                : (next.get(id) ?? expected.get(id)),
            ),
          )
        )
          return;
        if (!ids.every((id, i) => equal(current[i], expected.get(id))))
          throw Error(stale);
        deleted.forEach((id) => tx.delete(ref(id)));
        next.forEach((data, id) => tx.set(ref(id), data));
      });
    },
    async orderPlan(ordered) {
      if (ordered.length > 400)
        throw new Error("Reorder at most 400 plan entries together.");
      await runTransaction(db, async (transaction) => {
        const docs = await Promise.all(
          ordered.map((task) => transaction.get(ref(task.id))),
        );
        docs.forEach((document, order) => {
          const task = itemSchema.parse(document.data());
          if (
            task.kind !== "task" ||
            task.date !== ordered[order].date ||
            task.order !== ordered[order].order
          )
            throw new Error(stale);
          if (task.order !== order) transaction.update(document.ref, { order });
        });
      });
    },
    async archiveTopics(ids) {
      if (ids.length > 400)
        throw new Error("Archive at most 400 topics together.");
      await runTransaction(db, async (transaction) => {
        const docs = await Promise.all(
          ids.map((id) => transaction.get(ref(id))),
        );
        for (const document of docs) {
          const topic = itemSchema.parse(document.data());
          if (topic.kind !== "topic" || topic.track !== "al-2028")
            throw new Error(stale);
          transaction.update(document.ref, { archived: true });
        }
      });
    },
    async catchUp(ids, topicId, done) {
      if (ids.length > 400)
        throw new Error("Update at most 400 lessons together.");
      await runTransaction(db, async (transaction) => {
        const docs = await Promise.all(
          ids.map((id) => transaction.get(ref(id))),
        );
        for (const snapshot of docs) {
          const item = itemSchema.parse(snapshot.data());
          if (
            item.kind !== "lesson" ||
            item.attendance !== "missed" ||
            !item.topicIds.includes(topicId)
          )
            throw new Error(stale);
          const caughtUpTopicIds = done
            ? [...new Set([...item.caughtUpTopicIds, topicId])]
            : item.caughtUpTopicIds.filter((id) => id !== topicId);
          transaction.update(snapshot.ref, { caughtUpTopicIds });
        }
      });
    },
    async commitReview(input) {
      const {
        topicId,
        expected,
        eventId,
        outcome,
        date,
        intervals,
        note,
        minutes,
        session,
        sessionId,
      } = input;
      if (session && sessionId && session.id !== sessionId)
        throw new Error("Choose one focus session for this review.");
      const linkedSessionId = session?.id ?? sessionId;
      const topicRef = ref(topicId),
        eventRef = ref(eventId);
      await runTransaction(db, async (transaction) => {
        const [topicDoc, eventDoc, sessionDoc] = await Promise.all([
          transaction.get(topicRef),
          transaction.get(eventRef),
          linkedSessionId ? transaction.get(ref(linkedSessionId)) : undefined,
        ]);
        const linked = session && { ...session, reviewId: eventId };
        if (eventDoc.exists()) {
          const event = itemSchema.parse(eventDoc.data());
          if (
            event.kind === "topicReview" &&
            event.topic === topicId &&
            event.outcome === outcome &&
            event.date === date &&
            event.note === note &&
            event.minutes === minutes &&
            (!event.intervalsUsed || equal(event.intervalsUsed, intervals)) &&
            event.sessionId === linkedSessionId &&
            (!linkedSessionId || sessionDoc?.exists()) &&
            (!linked || equal(sessionDoc?.data(), clean(linked)))
          )
            return;
          throw new Error("This review ID belongs to a different review.");
        }
        if (date !== dayKey())
          throw new Error("Use today's Colombo date to record a review.");
        const topic = itemSchema.parse(topicDoc.data());
        if (
          topic.kind !== "topic" ||
          topic.archived ||
          topic.track !== "al-2028" ||
          (topic.revisionSeq ?? 0) !== expected
        )
          throw new Error(staleReview);
        const measured = sessionDoc?.exists() ? itemSchema.parse(sessionDoc.data()) : undefined;
        if (linked && (linked.track !== topic.track || linked.subject !== topic.subject ||
            !(linked.topicIds ?? (linked.topic ? [linked.topic] : [])).includes(topic.id) ||
            linked.purpose !== "Revising" || outcome === "Learned" ||
            (measured && !equal(measured, clean(linked)))))
          throw new Error("The focus session does not match this review.");
        if (sessionId && !session) {
          if (measured?.kind !== "session" || measured.track !== topic.track || measured.subject !== topic.subject ||
            measured.purpose !== "Revising" ||
            !(measured.topicIds ?? (measured.topic ? [measured.topic] : [])).includes(topic.id) ||
            (measured.reviewId && measured.reviewId !== eventId) || outcome === "Learned")
            throw new Error("The saved focus session does not match this review.");
        }
        const { after, before, sequence, learning, intervalDays } =
          reviewChange(topic, date, outcome, eventId, intervals);
        const event: Item<"topicReview"> = {
          id: eventId,
          kind: "topicReview",
          track: "al-2028",
          subject: topic.subject,
          topic: topic.id,
          created: new Date().toISOString(),
          date,
          outcome,
          sequence,
          before,
          after,
          intervalDays,
          intervalsUsed: intervals,
          note,
          minutes,
          sessionId: linkedSessionId,
        };
        transaction.update(topicRef, {
          schedule: after,
          revisionSeq: sequence,
          learning,
          status: learningStatus(learning),
        });
        transaction.set(eventRef, clean(event));
        if (linked) transaction.set(ref(linked.id), clean(linked));
      });
    },
    async correctReview({ topicId, eventId, expected, correctionId, outcome }) {
      await runTransaction(db, async (transaction) => {
        const [topicDoc, eventDoc] = await Promise.all([
          transaction.get(ref(topicId)),
          transaction.get(ref(eventId)),
        ]);
        const topic = itemSchema.parse(topicDoc.data()),
          event = itemSchema.parse(eventDoc.data());
        if (
          topic.kind !== "topic" ||
          event.kind !== "topicReview" ||
          event.topic !== topic.id
        )
          throw new Error(staleReview);
        if (event.correctionId === correctionId && event.outcome === outcome)
          return;
        if (
          topic.archived ||
          topic.schedule?.lastEventId !== eventId ||
          topic.revisionSeq !== expected ||
          event.outcome === "Learned" ||
          !event.before
        )
          throw new Error(staleReview);
        const { stage, due, intervalDays } = nextTopicSchedule(
          event.before.stage,
          outcome,
          event.date,
          event.intervalsUsed ?? DEFAULT_INTERVALS,
        );
        const after = { ...event.after, stage, due };
        transaction.update(topicDoc.ref, {
          schedule: after,
          revisionSeq: expected + 1,
        });
        transaction.set(
          eventDoc.ref,
          clean({
            ...event,
            outcome,
            after,
            intervalDays,
            sequence: expected + 1,
            correctionId,
          }),
        );
      });
    },
    async undoEnrollment(baseline) {
      const eventId = baseline.schedule?.lastEventId;
      if (!eventId) throw new Error(staleReview);
      await runTransaction(db, async (transaction) => {
        const [topicDoc, eventDoc] = await Promise.all([
          transaction.get(ref(baseline.id)),
          transaction.get(ref(eventId)),
        ]);
        const topic = itemSchema.parse(topicDoc.data()),
          event = itemSchema.parse(eventDoc.data());
        if (
          topic.kind !== "topic" ||
          topic.revisionSeq !== baseline.revisionSeq ||
          topic.schedule?.lastEventId !== eventId ||
          event.kind !== "topicReview" ||
          event.topic !== topic.id ||
          event.outcome !== "Learned"
        )
          throw new Error(staleReview);
        transaction.delete(eventDoc.ref);
        transaction.update(topicDoc.ref, {
          schedule: deleteField(),
          revisionSeq: (topic.revisionSeq ?? 0) + 1,
        });
      });
    },
  };
};
export function validateSave(item: Item, records: Item[]) {
  itemSchema.parse(item);
  validateGraph(
    [...records.filter((x) => x.id !== item.id), item],
    [item],
    records,
  );
  if (
    item.kind === "session" &&
    itemsOf(records, "session").some(
      (x) =>
        x.id !== item.id && x.started < item.ended && item.started < x.ended,
    )
  )
    throw new Error(
      "This session overlaps an existing session. Adjust its start or duration.",
    );
}
