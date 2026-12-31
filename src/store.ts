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
  type Transaction,
} from "firebase/firestore";
import {
  assessmentLinkProblem,
  changedAssessmentLink,
  DEFAULT_INTERVALS,
  defaultSubjects,
  detachAssessment,
  itemSchema,
  itemsOf,
  PAPERS,
  academicRelationshipIssues,
  validateCommitmentEdit,
  revisionCycleOf,
  sameSchedule,
  validApprovedReviewDue,
  validateGraph,
  type Item,
} from "./domain";
import { dayKey } from "./calculations";
import { academicGraph, readyForStudy } from "./academic-graph";
import { weightedByNode } from "./curriculum-weights";
import { workspaceItems, learningOf, learningStatus, TopicIndex, nextTopicSchedule, reviewChange } from "./al";

import { applied, matchesMark, type MarkWrite } from "./marks";
import { relationshipBucket, topicCoordinator } from "./topic-writes";
import { backupDependencies } from "./backup";
import { recoveryRemaining, validatePlanChanges } from "./planning";
import { preparePopulation } from "./population";
import { shouldRevalidateJourneyFastPath, validateJourneyPlan, type JourneyWorkIntent } from "./journey-planning";
import { canonicalPlannerTaskIdentity, currentPlannerRevisionCycle, samePlannerTaskIdentity } from "./planner-work-identity";
import { validateFocusOutcome } from "./focus-finish";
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
  approvedDue?: string;
  note?: string;
  minutes?: number;
  session?: Item<"session">;
};
export type Correction = {
  topicId: string;
  eventId: string;
  expected: number;
  correctionId: string;
  outcome: Exclude<ReviewInput["outcome"], "Learned">;
};
export interface Repository {
  subscribe(
    next: (snapshot: Snapshot) => void,
    error: (error: unknown) => void,
  ): () => void;
  readForImport(): Promise<Pick<Snapshot, "records" | "invalid">>;
  populate(input: unknown, owner: string, approved: Item[]): Promise<number>;
  commitMark(write: MarkWrite): Promise<void>;
  put(item: Item, baseline?: Item): Promise<void>;
  batch(items: Item[], preflight?: {
    expected: ReadonlyMap<string, Item>;
    historicalAssessmentLinks: ReadonlyMap<string, string>;
  }): Promise<number>;
  commitChanges(
    changes: Item[],
    baselines: Item[],
    deleted?: string[],
    revalidatePlan?: boolean,
    journeyIntent?: JourneyWorkIntent,
  ): Promise<void>;
  applyPlan(changes: Item<"task">[], baselines: Item[]): Promise<void>;
  orderPlan(ordered: Item<"task">[]): Promise<void>;
  catchUp(lessons: string[], topicId: string, done: boolean): Promise<void>;
  commitReview(input: ReviewInput): Promise<void>;
  correctReview(input: Correction): Promise<void>;
  undoEnrollment(topic: Item<"topic">): Promise<void>;
  changeReviewDate(topic: Item<"topic">, date: string): Promise<void>;
}
const clean = (item: Item): Record<string, unknown> =>
  JSON.parse(JSON.stringify(itemSchema.parse(item)));

function validateOrdinaryHistoryChange(item: Item, old?: Item) {
  if (old && old.kind !== item.kind)
    throw Error("A record ID already belongs to a different record type.");
  const previousTopic = old?.kind === "topic" ? old : undefined;
  const previousSession = old?.kind === "session" ? old : undefined;
  if (
    item.kind === "topicReview" ||
    (item.kind === "topic" &&
      (!equal(item.schedule, previousTopic?.schedule) ||
        item.revisionSeq !== previousTopic?.revisionSeq)) ||
    (item.kind === "session" && (item.reviewId || previousSession?.reviewId) &&
      (!previousSession || previousSession.reviewId !== item.reviewId ||
        previousSession.track !== item.track || previousSession.topic !== item.topic ||
        previousSession.subject !== item.subject || previousSession.purpose !== item.purpose))
  )
    throw Error("Use the revision workflow to change linked study history.");
  if (item.kind === "assessment") {
    const previous = old?.kind === "assessment" ? old.correction : undefined;
    const correction = item.correction;
    if (old && Boolean(previous) !== Boolean(correction))
      throw Error("Keep the existing paper correction with this assessment.");
    if (
      !old &&
      correction &&
      (item.paper !== PAPERS[0] || correction.completedOn)
    )
      throw Error(
        "A newly marked weekly paper can only start with pending corrections.",
      );
    if (previous?.completedOn && !equal(previous, correction))
      throw Error("Corrections for this paper are already finished.");
    if (
      correction?.completedOn &&
      !previous?.completedOn &&
      correction.completedOn !== dayKey()
    )
      throw Error("Use today's Colombo date to finish corrections.");
  }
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
export const firestore = app
  ? initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    })
  : null;

if (env.MODE === "test" && auth && firestore) {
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

  function recordLearning(
    tx: Transaction,
    changes: Item[],
    baselines: Item[],
    review = false,
  ) {
    const previousById = new Map(baselines.map((row) => [row.id, row]));
    const sessions = new Map(itemsOf(changes, "session").map((row) => [row.topic, row]));
    const created = new Date().toISOString();
    for (const topic of itemsOf(changes, "topic")) {
      if (topic.track !== "al-2028") continue;
      const before = previousById.get(topic.id);
      const previous = before?.kind === "topic" && !before.archived ? learningOf(before) : "Not started";
      const resulting = topic.archived ? "Not started" : learningOf(topic);
      if (previous === resulting) continue;
      const session = sessions.get(topic.id);
      const evidence: Item<"learningEvidence"> = {
        id: crypto.randomUUID(), track: "al-2028", kind: "learningEvidence", created,
        topicIdentity: topic.id, subject: topic.subject, curriculumKey: topic.curriculumKey,
        previous, resulting, sessionId: session?.id,
        source: topic.archived ? "archive" : review ? "enrollment" : session ? "focus" : "studies",
      };
      tx.set(ref(evidence.id), clean(evidence));
    }
  }

  const coordinateTopics = topicCoordinator(db, uid);
  const assessmentVersion = (id: string) =>
    doc(db, "users", uid, "relationshipVersions", relationshipBucket("assessment", id));
  const agendaVersion = doc(db, "users", uid, "relationshipVersions", "agenda-0");
  async function validateLearningBaseline(tx: Transaction, changes: Item[]) {
    const baseline = itemsOf(changes, "learningBaseline")[0];
    if (!baseline) return;
    // Topic writers stamp this version. A competing mutation forces the
    // transaction to recapture the server view and compare it with the preview.
    await tx.get(agendaVersion);
    const snapshot = await getDocsFromServer(query(records, where("kind", "==", "topic")));
    const topics = new TopicIndex(snapshot.docs.flatMap((doc) => {
      const parsed = itemSchema.safeParse(doc.data());
      return parsed.success && parsed.data.kind === "topic" ? [parsed.data] : [];
    }));
    const ready = [...academicGraph(topics).topicByNode].flatMap(([node, topic]) => {
      const key = weightedByNode.get(node)?.key;
      return key && topics.leafIds.has(topic.id) && readyForStudy(topic) ? [key] : [];
    }).sort();
    if (!equal(ready, baseline.ready))
      throw Error("Learning state changed. Reopen Notebook after the workspace syncs.");
  }

  const scheduleKinds: Item["kind"][] = [
    "commitment", "occurrence", "plannerDay", "preferences", "task", "block",
    "exam", "event", "assessment", "lesson", "session", "topic", "subject",
  ];
  const isScheduleRecord = (item: Item) =>
    item.track === "al-2028" && scheduleKinds.includes(item.kind);
  const hasAcademicDependency = (item: Item) =>
    item.kind === "commitment" || item.kind === "occurrence" ||
    ((item.kind === "assessment" || item.kind === "lesson") && Boolean(item.occurrence)) ||
    ((item.kind === "task" || item.kind === "session") && Boolean(item.work)) ||
    (item.kind === "task" && (Boolean(item.assessment || item.retestOf) || item.revisionCycle !== undefined)) ||
    (item.kind === "session" && Boolean(item.paperStudy)) ||
    (item.kind === "topic" && Boolean(item.prerequisiteIds?.length));
  async function coordinateAcademic(
    tx: Transaction,
    changes: Item[],
    before: Item[],
    deleted: string[] = [],
    revalidatePlan = false,
    journeyIntent?: JourneyWorkIntent,
    guardPlannerPlacement = false,
  ) {
    const affected = [...changes, ...before];
    const removingTarget = before.some((item) =>
      deleted.includes(item.id) &&
      (item.kind === "subject" || item.kind === "assessment" || item.kind === "topic" || item.kind === "lesson" || item.kind === "occurrence" || item.kind === "commitment"));
    const changingTarget = changes.some((item) =>
      (item.kind === "topic" && item.archived) ||
      (item.kind === "subject" && before.some((old) =>
        old.id === item.id && (old.kind !== "subject" || old.track !== item.track || old.title !== item.title))));
    const dependencyChange = affected.some(hasAcademicDependency) || removingTarget || changingTarget;
    const touchesAgenda = Boolean(journeyIntent) || revalidatePlan || dependencyChange || affected.some(isScheduleRecord);
    if (!touchesAgenda) return false;
    await tx.get(agendaVersion);
    if (dependencyChange || revalidatePlan || journeyIntent) {
      const academicKinds: Item["kind"][] = ["commitment", "occurrence", "lesson", "assessment", "task", "topic", "subject", "session"];
      const collectionQuery = revalidatePlan || journeyIntent
        ? query(records, where("track", "==", "al-2028"))
        : query(records, where("kind", "in", academicKinds));
      const currentDocs = await getDocsFromServer(collectionQuery);
      const current = new SnapshotCache().apply(
        currentDocs.docs.map((snapshot) => ({ type: "added", doc: snapshot })),
      ).records;
      for (const session of itemsOf(changes, "session")) {
        if (!before.some(({ id }) => id === session.id))
          validateFocusOutcome(session, current);
      }
      if (guardPlannerPlacement) {
        const topicsNow = itemsOf(current, "topic");
        const topicParents = new Set(topicsNow.map((topic) => topic.parent).filter(Boolean));
        for (const item of itemsOf(changes, "task")) {
          const old = before.find((candidate) => candidate.id === item.id);
          if (old?.kind === "task" && canonicalPlannerTaskIdentity(old) &&
              !samePlannerTaskIdentity(old, item))
            throw Error("This academic placement's identity cannot be changed. Reopen it and edit only its placement details.");
          if (item.revisionCycle !== undefined &&
              (!old || (old.kind === "task" && old.revisionCycle === undefined))) {
            const topic = topicsNow.find((candidate) => candidate.id === item.topic);
            if (!topic) throw Error("The revision topic changed. Reopen the current revision work.");
            const topicSnapshot = await tx.get(ref(topic.id));
            if (!topicSnapshot.exists() ||
                !equal(clean(itemSchema.parse(topicSnapshot.data())), clean(topic)))
              throw Error("The revision topic changed. Reopen the current revision work.");
            currentPlannerRevisionCycle(topic, item.revisionCycle, Boolean(topic && !topicParents.has(topic.id)));
            if (current.some((candidate) => candidate.kind === "task" && candidate.id !== item.id &&
                candidate.topic === item.topic && candidate.revisionCycle === item.revisionCycle && !candidate.completed))
              throw Error("This revision cycle already has a placement. Reopen the current revision work.");
          }
          if (!old && item.work?.kind === "recovery") {
            const lesson = itemsOf(current, "lesson").find((candidate) => candidate.id === item.work!.id);
            if (!lesson) throw Error("This lesson no longer has recovery work. Reopen the current recovery work.");
            const lessonSnapshot = await tx.get(ref(lesson.id));
            if (!lessonSnapshot.exists() ||
                !equal(clean(itemSchema.parse(lessonSnapshot.data())), clean(lesson)))
              throw Error("This lesson changed. Reopen the current recovery work.");
            const rawLesson = itemSchema.parse(lessonSnapshot.data());
            let recoveryRecords = current.map((candidate) => candidate.id === rawLesson.id ? rawLesson : candidate);
            if (rawLesson.kind === "lesson" && rawLesson.occurrence) {
              const occurrence = current.find((candidate) => candidate.id === rawLesson.occurrence);
              if (occurrence?.kind !== "occurrence")
                throw Error("The missed class changed. Reopen the current recovery work.");
              const occurrenceSnapshot = await tx.get(ref(occurrence.id));
              if (!occurrenceSnapshot.exists() ||
                  !equal(clean(itemSchema.parse(occurrenceSnapshot.data())), clean(occurrence)))
                throw Error("The missed class changed. Reopen the current recovery work.");
              const rawOccurrence = itemSchema.parse(occurrenceSnapshot.data());
              recoveryRecords = recoveryRecords.map((candidate) =>
                candidate.id === rawOccurrence.id ? rawOccurrence : candidate);
            }
            const remaining = rawLesson.kind === "lesson" ? recoveryRemaining(rawLesson, recoveryRecords) : [];
            if (!lesson || !remaining.length || (item.topic &&
                (!remaining.includes(item.topic) || topicParents.has(item.topic))))
              throw Error("This lesson no longer has recovery work for the selected topic. Reopen the current recovery work.");
          }
        }
      }
      if (journeyIntent)
        validateJourneyPlan(changes, before, current, journeyIntent);
      if (revalidatePlan) {
        validatePlanChanges(workspaceItems(current), itemsOf(changes, "task"), before, new Date());
      }
      if (dependencyChange || journeyIntent) {
        const next = new Map(current.map((item) => [item.id, item]));
        for (const id of deleted) next.delete(id);
        for (const item of changes) next.set(item.id, item);
        if (journeyIntent) validateGraph([...next.values()], changes, current);
        const known = academicRelationshipIssues(current);
        for (const [id, issue] of academicRelationshipIssues([...next.values()]))
          if (known.get(id) !== issue) throw Error(issue + ".");
      }
    }
    return true;
  }
  function touchAgenda(tx: Transaction, needed: boolean) {
    if (needed) tx.set(agendaVersion, { stamp: crypto.randomUUID() });
  }
  const stale =
    "This record changed on another device. Reload it and try again.";
  const staleReview = "Topic changed on another device. Reload review.";
  async function assessmentDependents(tx: Transaction, id: string) {
    await tx.get(assessmentVersion(id));
    const matches = await getDocsFromServer(
      query(records, where("assessment", "==", id), limit(400)),
    );
    if (matches.size > 399)
      throw Error("Too many linked mistakes to change this assessment in one operation.");
    const current = await Promise.all(matches.docs.map((item) => tx.get(item.ref)));
    return current.flatMap((snapshot) => {
      if (!snapshot.exists() || snapshot.data().assessment !== id) return [];
      const item = itemSchema.parse(snapshot.data());
      if (item.id !== snapshot.id) throw Error(stale);
      return item.kind === "mistake" ? [item] : [];
    });
  }

  async function validateAssessmentEdit(
    tx: Transaction,
    item: Item,
    old?: Item,
    imported?: ReadonlyMap<string, Item>,
    acceptedProblem?: string,
  ) {
    if (item.kind === "mistake" && changedAssessmentLink(item, old)) {
      const id = item.assessment!;
      let assessment = imported?.get(id);
      if (!assessment) {
        const linked = await tx.get(ref(id));
        assessment = linked.exists() ? itemSchema.parse(linked.data()) : undefined;
      }
      const problem = assessmentLinkProblem(item, assessment);
      if (problem && problem !== acceptedProblem) throw Error(problem + ".");
      return assessmentVersion(id);
    }
    if (
      item.kind === "assessment" && old?.kind === "assessment" &&
      (item.subject !== old.subject || item.track !== old.track)
    )
      for (const mistake of await assessmentDependents(tx, item.id))
        if (!assessmentLinkProblem(mistake, old) && assessmentLinkProblem(mistake, item))
          throw Error("This change would move an assessment away from linked mistakes. Detach those links first.");
  }
  function touchAssessments(tx: Transaction, keys: (ReturnType<typeof assessmentVersion> | undefined)[]) {
    const touched = new Set<string>();
    for (const key of keys) {
      if (!key || touched.has(key.id)) continue;
      touched.add(key.id);
      tx.set(key, { stamp: crypto.randomUUID() });
    }
  }
  return {
    async populate(input, owner, approved) {
      if (!isUsername(owner) || accounts[owner].uid !== uid)
        throw Error("Open the authorized owner workspace for this package.");
      return runTransaction(db, async (tx) => {
        await tx.get(agendaVersion);
        const snapshot = await this.readForImport();
        if (snapshot.invalid.length)
          throw Error("Export unreadable records before applying a workspace package.");
        const plan = preparePopulation(input, snapshot.records, owner);
        if (!equal(approved.map(clean), plan.changes.map(clean)))
          throw Error("The workspace changed. Review the updated package preview.");
        if (plan.changes.length) {
          const docs = await Promise.all(plan.changes.map((item) => tx.get(ref(item.id))));
          for (const [index, target] of docs.entries()) {
            const previous = plan.changes[index].kind === "preferences" ? plan.preferences : undefined;
            if (target.exists() ? !previous || !equal(target.data(), clean(previous)) : previous !== undefined)
              throw Error(stale);
          }
          for (const item of plan.changes) tx.set(ref(item.id), clean(item));
          touchAgenda(tx, true);
        }
        return plan.changes.length;
      });
    },
    async readForImport() {
      const snapshot = await getDocsFromServer(records);
      return new SnapshotCache().apply(snapshot.docs.map((doc) => ({ type: "added", doc })));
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
            void this.batch(defaultSubjects()).catch((failure) => {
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
              const changes = await Promise.all(after.map(async (a, n) => {
                const live = current.get(a.id);
                const linked = live?.kind === "lesson" && live.occurrence
                  ? await tx.get(ref(live.occurrence))
                  : undefined;
                const occurrence = linked?.exists() ? itemSchema.parse(linked.data()) : undefined;
                return mergeCatchUp(live, before[n], a, occurrence);
              }));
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
                  item.subject !== lesson.subject ||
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
          const agenda = await coordinateAcademic(tx, after, before, after.length ? [] : before.map((item) => item.id));
          await coordinateTopics(tx, after, [...current.values()]);
          touchAgenda(tx, agenda);
          recordLearning(tx, after, [...current.values()]);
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
          validateOrdinaryHistoryChange(item);
          await validateLearningBaseline(transaction, [item]);
          const assessmentKey = await validateAssessmentEdit(transaction, item);
          const agenda = await coordinateAcademic(transaction, [item], [], [], false, undefined, true);
          await coordinateTopics(transaction, [item], []);
          touchAgenda(transaction, agenda);
          touchAssessments(transaction, [assessmentKey]);
          recordLearning(transaction, [item], []);
          transaction.set(target, data);
          return;
        }
        const original = itemSchema.parse(current.data());
        if (equal(clean(original), data)) return;
        if (original.kind === "learningEvidence" || original.kind === "learningBaseline" || original.kind === "academicTarget")
          throw Error("This academic record is immutable. Save a new target revision or refresh the Notebook.");
        if (!baseline || original.kind !== baseline.kind || original.kind !== item.kind)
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
          const merged = itemSchema.parse(actual);
          const agenda = await coordinateAcademic(transaction, [merged], [original], [], false, undefined, true);
          await coordinateTopics(transaction, [merged], [original]);
          touchAgenda(transaction, agenda);
          recordLearning(transaction, [merged], [original]);
          transaction.set(target, clean(merged));
          return;
        }
        if (!equal(actual, before)) throw new Error(stale);
        validateOrdinaryHistoryChange(item, original);
        if (item.kind === "commitment" && original.kind === "commitment")
          validateCommitmentEdit(item, original, dayKey());
        const assessmentKey = await validateAssessmentEdit(transaction, item, original);
        const agenda = await coordinateAcademic(transaction, [item], [original], [], false, undefined, true);
        await coordinateTopics(transaction, [item], [original]);
        touchAgenda(transaction, agenda);
        touchAssessments(transaction, [assessmentKey]);
        transaction.set(target, data);
      });
    },
    async batch(items, preflight) {
      if (items.length > 400)
        throw new Error("Save at most 400 records together.");
      if (!items.length) return 0;
      return runTransaction(db, async (transaction) => {
        const documents = await Promise.all(
          items.map((item) => transaction.get(ref(item.id))),
        );
        const fresh = items.filter((item, i) => {
          const snapshot = documents[i];
          if (!snapshot.exists()) return true;
          const current = itemSchema.safeParse(snapshot.data());
          if (!current.success || !equal(clean(current.data), clean(item)))
            throw Error(`Conflicting workspace record ${item.id}. Preview the backup again.`);
          return false;
        });
        const imported = new Map(fresh.map((item) => [item.id, item]));
        if (preflight) {
          const dependencies = new Set(fresh.flatMap((item) => [
            ...backupDependencies(item).map(([id]) => id),
            ...(item.kind === "mistake" && item.assessment ? [item.assessment] : []),
            ...(item.kind === "block" && item.task ? [item.task] : []),
          ]));
          const alreadyRead = new Set(items.map((item) => item.id));
          await Promise.all([...dependencies].map(async (id) => {
            const original = preflight.expected.get(id);
            if (!original || alreadyRead.has(id)) return;
            const snapshot = await transaction.get(ref(id));
            const current = itemSchema.safeParse(snapshot.data());
            if (!current.success || !equal(clean(current.data), clean(original)))
              throw Error(`Linked record ${id} changed. Preview the backup again.`);
          }));
        }
        const assessmentKeys = await Promise.all(fresh.map((item) =>
          validateAssessmentEdit(transaction, item, undefined, imported, preflight?.historicalAssessmentLinks.get(item.id)),
        ));
        const agenda = await coordinateAcademic(transaction, fresh, []);
        await coordinateTopics(transaction, fresh, [], [], true);
        touchAgenda(transaction, agenda);
        touchAssessments(transaction, assessmentKeys);
        for (const item of fresh) transaction.set(ref(item.id), clean(item));
        return fresh.length;
      });
    },
    async applyPlan(changes, baselines) {
      const ids = new Set([...baselines, ...changes].map((item) => item.id));
      if (changes.length > 100 || ids.size + changes.length > 400)
        throw Error("Too many records for one preview.");
      await this.commitChanges(changes, baselines, [], true);
    },
    async commitChanges(changes, baselines, deleted = [], revalidatePlan = false, journeyIntent) {
      const expected = new Map(baselines.map((b) => [b.id, clean(b)]));
      const next = new Map(changes.map((t) => [t.id, clean(t)]));
      const ids = [...new Set([...expected.keys(), ...next.keys()])];
      if (deleted.some((id) => !expected.has(id) || next.has(id)))
        throw Error(stale);
      if (changes.length + deleted.length > 400)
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
        ) {
          if (journeyIntent && shouldRevalidateJourneyFastPath(changes))
            await coordinateAcademic(tx, [], baselines, [], false, journeyIntent);
          return;
        }
        if (!ids.every((id, i) => equal(current[i], expected.get(id))))
          throw Error(stale);
        const detached = new Map<string, Item<"mistake">>();
        for (const id of deleted) {
          const record = baselines.find((item) => item.id === id);
          if (record?.kind === "topicReview" || (record?.kind === "session" && record.reviewId))
            throw Error("Use the revision workflow to remove linked study history.");
          if (record?.kind !== "assessment") continue;
          for (const mistake of await assessmentDependents(tx, id)) {
            if (deleted.includes(mistake.id)) continue;
            const edited = changes.find((item) => item.id === mistake.id);
            if (edited && (edited.kind !== "mistake" || edited.assessment !== id)) continue;
            detached.set(mistake.id, detachAssessment(edited ?? mistake, record));
          }
        }
        if (changes.length + deleted.length + detached.size > 400)
          throw Error("Too many linked records to delete these assessments together.");
        const assessmentKeys = await Promise.all(changes.map((item) => {
          const original = baselines.find((old) => old.id === item.id);
          validateOrdinaryHistoryChange(item, original);
          if (item.kind === "commitment" && original?.kind === "commitment")
            validateCommitmentEdit(item, original, dayKey());
          if (item.kind === "mistake" && item.assessment && deleted.includes(item.assessment) && !detached.has(item.id))
            throw Error("The linked assessment is being deleted.");
          return validateAssessmentEdit(tx, item, original);
        }));
        await validateLearningBaseline(tx, changes);
        const agenda = await coordinateAcademic(tx, changes, baselines, deleted, revalidatePlan, journeyIntent);
        await coordinateTopics(tx, changes, baselines, deleted);
        touchAgenda(tx, agenda);
        touchAssessments(tx, assessmentKeys);
        deleted.forEach((id) => tx.delete(ref(id)));
        const removedTopics = itemsOf(baselines, "topic").filter((topic) => deleted.includes(topic.id))
          .map((topic) => ({ ...topic, archived: true }));
        const transitions = [...changes, ...removedTopics];
        // Reserve worst-case headroom for relationshipVersions marker writes
        // (agenda-0: 1, assessment-*: <=32, tree-*: <=32, topics-*: <=32).
        const maxMarkerWrites = 97;
        if (
          changes.length +
            deleted.length +
            detached.size +
            itemsOf(transitions, "topic").length +
            maxMarkerWrites >
          500
        )
          throw Error("Too many academic changes to save with learning history.");
        recordLearning(tx, transitions, baselines);
        next.forEach((data, id) => tx.set(ref(id), data));
        detached.forEach((mistake, id) => tx.set(ref(id), clean(mistake)));
      });
    },
    async orderPlan(ordered) {
      if (ordered.length > 400)
        throw new Error("Reorder at most 400 plan entries together.");
      await runTransaction(db, async (transaction) => {
        const docs = await Promise.all(
          ordered.map((task) => transaction.get(ref(task.id))),
        );
        if (ordered.length) await transaction.get(agendaVersion);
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
        touchAgenda(transaction, ordered.length > 0);
      });
    },
    async catchUp(ids, topicId, done) {
      if (ids.length > 400)
        throw new Error("Update at most 400 lessons together.");
      await runTransaction(db, async (transaction) => {
        const [topicDoc, ...docs] = await Promise.all(
          [topicId, ...ids].map((id) => transaction.get(ref(id))),
        );
        if (!topicDoc.exists() || docs.some((snapshot) => !snapshot.exists()))
          throw new Error(stale);
        const topic = itemSchema.parse(topicDoc.data());
        const lessons = docs.map((snapshot) => itemSchema.parse(snapshot.data()));
        const linked = await Promise.all(lessons.map((item) =>
          item.kind === "lesson" && item.occurrence
            ? transaction.get(ref(item.occurrence)).then((snapshot) => {
                if (!snapshot.exists()) throw new Error(stale);
                return itemSchema.parse(snapshot.data());
              })
            : undefined,
        ));
        if (lessons.length) await transaction.get(agendaVersion);
        let changed = false;
        const today = dayKey();
        for (const [index, item] of lessons.entries()) {
          const occurrence = linked[index];
          if (
            item.kind !== "lesson" ||
            topic.kind !== "topic" ||
            item.subject !== topic.subject ||
            (item.occurrence
              ? occurrence?.kind !== "occurrence" || occurrence.outcome !== "missed"
              : item.attendance !== "missed") ||
            !item.topicIds.includes(topicId)
          )
            throw new Error(stale);
          const caughtUpTopicIds = done
            ? [...new Set([...item.caughtUpTopicIds, topicId])]
            : item.caughtUpTopicIds.filter((id) => id !== topicId);
          if (!equal(caughtUpTopicIds, item.caughtUpTopicIds)) {
            const nextDates = { ...(item.caughtUpDates ?? {}) };
            if (done) nextDates[topicId] = today;
            else delete nextDates[topicId];
            transaction.update(docs[index].ref, {
              caughtUpTopicIds,
              caughtUpDates: Object.keys(nextDates).length ? nextDates : deleteField(),
            });
            changed = true;
          }
        }
        touchAgenda(transaction, changed);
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
        approvedDue,
        note,
        minutes,
        session,
      } = input;
      const topicRef = ref(topicId),
        eventRef = ref(eventId);
      await runTransaction(db, async (transaction) => {
        const [topicDoc, eventDoc, sessionDoc] = await Promise.all([
          transaction.get(topicRef),
          transaction.get(eventRef),
          session ? transaction.get(ref(session.id)) : undefined,
        ]);
        const linked = session && { ...session, reviewId: eventId };
        if (eventDoc.exists()) {
          const event = itemSchema.parse(eventDoc.data());
          if (
            event.kind === "topicReview" &&
            event.topic === topicId &&
            event.outcome === outcome &&
            event.date === date &&
            event.approvedDue === approvedDue &&
            event.sessionId === session?.id &&
            (!linked || equal(sessionDoc?.data(), clean(linked)))
          )
            return;
          throw new Error("This review ID belongs to a different review.");
        }
        if (date !== (session ? dayKey(new Date(session.ended)) : dayKey()))
          throw new Error("Use today's Colombo date to record a review.");
        const topic = itemSchema.parse(topicDoc.data());
        if (
          topic.kind !== "topic" ||
          topic.archived ||
          topic.track !== "al-2028" ||
          (topic.revisionSeq ?? 0) !== expected
        )
          throw new Error(staleReview);
        if (
          linked &&
          (linked.track !== topic.track ||
            linked.subject !== topic.subject ||
            linked.topic !== topic.id ||
            (outcome === "Learned" ? linked.purpose === "Revising" : linked.purpose !== "Revising") ||
            (outcome !== "Learned" && linked.revisionCycle !== undefined &&
              linked.revisionCycle !== revisionCycleOf(topic)) ||
            (sessionDoc?.exists() && !equal(sessionDoc.data(), clean(linked))))
        )
          throw new Error("The focus session does not match this review.");
        if (linked?.work) throw Error("Use the recovery or recording workflow for this session.");
        const { after, before, sequence, learning, intervalDays } =
          reviewChange(topic, date, outcome, eventId, intervals, approvedDue);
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
          approvedDue,
          note,
          minutes,
          sessionId: session?.id,
        };
        await transaction.get(agendaVersion);
        await coordinateTopics(transaction, linked ? [event, linked] : [event], []);
        touchAgenda(transaction, true);
        recordLearning(transaction, [{ ...topic, learning }, ...(linked ? [linked] : [])], [topic], true);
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
          event.topic !== topic.id ||
          event.subject !== topic.subject ||
          event.track !== topic.track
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
        const after = { ...event.after, cycle: event.after.cycle ?? event.sequence, stage, due: event.approvedDue ?? due };
        await transaction.get(agendaVersion);
        touchAgenda(transaction, true);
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
    async changeReviewDate(baseline, date) {
      const eventId = baseline.schedule?.lastEventId;
      if (!eventId) throw new Error(staleReview);
      await runTransaction(db, async (tx) => {
        const [topicDoc, eventDoc] = await Promise.all([tx.get(ref(baseline.id)), tx.get(ref(eventId))]);
        const topic = itemSchema.parse(topicDoc.data());
        const event = itemSchema.parse(eventDoc.data());
        if (topic.kind !== "topic" || topic.archived || event.kind !== "topicReview" ||
            event.topic !== topic.id || topic.schedule?.lastEventId !== eventId ||
            topic.revisionSeq !== baseline.revisionSeq || !sameSchedule(topic.schedule, event.after))
          throw new Error(staleReview);
        if (event.approvedDue === date && topic.schedule.due === date) return;
        if (!sameSchedule(baseline.schedule, topic.schedule)) throw new Error(staleReview);
        if (!validApprovedReviewDue(event.date, date))
          throw new Error("Choose a date within 365 days after the completed review or enrollment.");
        const after = { ...event.after, due: date };
        await tx.get(agendaVersion);
        touchAgenda(tx, true);
        tx.update(topicDoc.ref, { schedule: after });
        tx.set(eventDoc.ref, clean({ ...event, approvedDue: date, after }));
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
          event.subject !== topic.subject ||
          event.track !== topic.track ||
          event.outcome !== "Learned"
        )
          throw new Error(staleReview);
        const linked = event.sessionId ? await transaction.get(ref(event.sessionId)) : undefined;
        const session = linked?.exists() ? itemSchema.parse(linked.data()) : undefined;
        if (event.sessionId && (session?.kind !== "session" || session.reviewId !== eventId))
          throw new Error(staleReview);
        await transaction.get(agendaVersion);
        touchAgenda(transaction, true);
        if (linked) transaction.update(linked.ref, { reviewId: deleteField() });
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
}
