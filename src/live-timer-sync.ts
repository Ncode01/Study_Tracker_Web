import {
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  Timestamp,
  type Firestore,
} from "firebase/firestore";
import type { Active, Mode } from "./timer";

export type LiveTimerStatus = "idle" | "running" | "paused" | "finished";

export type LiveTimerSpan = { start: number; end: number };

export type LiveActivePayload = {
  id: string;
  workspace: string;
  track: Active["track"];
  subject: string;
  topic?: string;
  topicTitle?: string;
  task?: string;
  block?: string;
  goal: string;
  purpose?: Active["purpose"];
  planId?: string;
  revisionExpected?: number;
  reviewCycle?: number;
  work?: Active["work"];
  mode: Mode;
  focus: number;
  rest: number;
  started: number;
  accumulated: number;
  paused: number;
  phase: "focus" | "break";
  roundStart: number;
  runWall: number | null;
  pauseWall: number | null;
  spans?: LiveTimerSpan[];
};

export type LiveFinishMeta = {
  sessionId: string;
  ended: string;
  seconds: number;
  paused: number;
  controller: string;
};

export type LiveTimerDoc = {
  version: number;
  status: LiveTimerStatus;
  updatedAt: number;
  updatedAtServerMs?: number;
  updatedBy: string;
  updatedByLabel: "Web" | "Android";
  active: LiveActivePayload | null;
  finishMeta: LiveFinishMeta | null;
};

const DEVICE_ID_KEY = "studyforge-device-id";
const MAX_MS = 86_400_000 * 7;
const MAX_SPANS = 500;

export function getWebDeviceId(): string {
  if (typeof localStorage === "undefined") return "web-ephemeral";
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,100}$/.test(existing)) return existing;
    const raw =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
        : Math.random().toString(36).slice(2, 14);
    const id = `web-${raw}`;
    localStorage.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    return "web-ephemeral";
  }
}

export function encodeLiveActive(
  active: Active,
  topicTitle?: string,
): LiveActivePayload {
  const accumulated = Math.max(0, Math.min(MAX_MS, Math.round(active.accumulated)));
  const paused = Math.max(0, Math.min(MAX_MS, Math.round(active.paused)));
  const roundStart = Math.max(0, Math.min(accumulated, Math.round(active.roundStart)));
  const focus = Math.max(1, Math.min(360, Math.round(active.focus)));
  const rest = Math.max(1, Math.min(120, Math.round(active.rest)));
  const spans = active.spans
    ?.slice(-MAX_SPANS)
    .filter(([s, e]) => Number.isFinite(s) && Number.isFinite(e) && e > s)
    .map(([start, end]) => ({ start: Math.round(start), end: Math.round(end) }));

  const payload: LiveActivePayload = {
    id: active.id,
    workspace: active.workspace,
    track: active.track,
    subject: active.subject,
    goal: (active.goal ?? "").slice(0, 500),
    mode: active.mode,
    focus,
    rest,
    started: Math.max(0, Math.round(active.started)),
    accumulated,
    paused,
    phase: active.phase,
    roundStart,
    runWall: active.runWall === null ? null : Math.max(0, Math.round(active.runWall)),
    pauseWall: active.pauseWall === null ? null : Math.max(0, Math.round(active.pauseWall)),
  };

  if (active.topic) payload.topic = active.topic;
  if (topicTitle) payload.topicTitle = topicTitle.slice(0, 200);
  if (active.task) payload.task = active.task;
  if (active.block) payload.block = active.block;
  if (active.purpose) payload.purpose = active.purpose;
  if (active.planId) payload.planId = active.planId;
  if (typeof active.revisionExpected === "number" && active.revisionExpected >= 0) {
    payload.revisionExpected = Math.round(active.revisionExpected);
  }
  if (typeof active.reviewCycle === "number" && active.reviewCycle >= 0) {
    payload.reviewCycle = Math.round(active.reviewCycle);
  }
  if (
    active.work &&
    (active.work.kind === "recovery" || active.work.kind === "recording") &&
    typeof active.work.id === "string" &&
    /^[a-zA-Z0-9_-]{1,100}$/.test(active.work.id)
  ) {
    payload.work = { kind: active.work.kind, id: active.work.id };
  }
  if (spans && spans.length > 0) payload.spans = spans;
  return payload;
}

export function decodeLiveActive(
  payload: LiveActivePayload,
  workspace: string,
  serverClockOffsetMs = 0,
): Active {
  const nowWall = Date.now();
  const nowMono = typeof performance !== "undefined" ? performance.now() : nowWall;
  const serverNow = nowWall + serverClockOffsetMs;

  let runWall: number | null = null;
  let runMono: number | null = null;
  let pauseWall: number | null = null;

  if (payload.runWall !== null) {
    const elapsedSinceRun = Math.max(0, serverNow - payload.runWall);
    runWall = nowWall - elapsedSinceRun;
    runMono = nowMono - elapsedSinceRun;
  } else if (payload.pauseWall !== null) {
    const elapsedSincePause = Math.max(0, serverNow - payload.pauseWall);
    pauseWall = nowWall - elapsedSincePause;
  }

  const spans = payload.spans
    ?.filter((s) => Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start)
    .map((s) => [s.start, s.end] as [number, number]);

  return {
    id: payload.id,
    workspace,
    track: payload.track,
    subject: payload.subject,
    topic: payload.topic,
    task: payload.task,
    block: payload.block,
    goal: payload.goal ?? "",
    purpose: payload.purpose,
    planId: payload.planId,
    revisionExpected: payload.revisionExpected,
    reviewCycle: payload.reviewCycle,
    work: payload.work,
    mode: payload.mode,
    focus: payload.focus,
    rest: payload.rest,
    started: payload.started,
    accumulated: payload.accumulated,
    paused: payload.paused,
    phase: payload.phase,
    roundStart: Math.min(payload.roundStart, payload.accumulated),
    runWall,
    runMono,
    pauseWall,
    spans,
  };
}

function parseLiveTimerDoc(raw: unknown): LiveTimerDoc | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  const version = typeof d.version === "number" ? d.version : -1;
  const status = d.status;
  const updatedAt = typeof d.updatedAt === "number" ? d.updatedAt : -1;
  const updatedBy = typeof d.updatedBy === "string" ? d.updatedBy : "";
  const updatedByLabel = d.updatedByLabel === "Android" ? "Android" : "Web";
  if (
    version < 1 ||
    (status !== "idle" && status !== "running" && status !== "paused" && status !== "finished") ||
    updatedAt < 0 ||
    !updatedBy
  ) {
    return null;
  }

  let updatedAtServerMs: number | undefined;
  if (d.updatedAtServer instanceof Timestamp) {
    updatedAtServerMs = d.updatedAtServer.toMillis();
  }

  const active =
    d.active && typeof d.active === "object"
      ? (d.active as LiveActivePayload)
      : null;
  const finishMeta =
    d.finishMeta && typeof d.finishMeta === "object"
      ? (d.finishMeta as LiveFinishMeta)
      : null;

  if (status === "idle" && active !== null) return null;
  if (status !== "idle" && !active) return null;
  if (status === "finished" && (!finishMeta || finishMeta.sessionId !== active?.id)) {
    return null;
  }

  return {
    version,
    status,
    updatedAt,
    updatedAtServerMs,
    updatedBy,
    updatedByLabel,
    active,
    finishMeta,
  };
}

export function liveTimerDocRef(db: Firestore, uid: string) {
  return doc(db, "users", uid, "liveTimer", "current");
}

export function subscribeLiveTimer(
  db: Firestore,
  uid: string,
  onDoc: (doc: LiveTimerDoc | null, meta: { fromCache: boolean; hasPendingWrites: boolean; serverClockOffsetMs: number }) => void,
  onError?: (err: unknown) => void,
): () => void {
  let serverClockOffsetMs = 0;
  return onSnapshot(
    liveTimerDocRef(db, uid),
    { includeMetadataChanges: true },
    (snap) => {
      if (!snap.exists()) {
        onDoc(null, {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
          serverClockOffsetMs,
        });
        return;
      }
      const parsed = parseLiveTimerDoc(snap.data());
      if (
        parsed &&
        !snap.metadata.fromCache &&
        !snap.metadata.hasPendingWrites &&
        parsed.updatedAtServerMs !== undefined
      ) {
        const localNow = Date.now();
        // Only update offset when snapshot is reasonably fresh (within 2 min of client write)
        if (Math.abs(parsed.updatedAtServerMs - parsed.updatedAt) < 120_000) {
          serverClockOffsetMs = parsed.updatedAtServerMs - parsed.updatedAt;
        } else if (serverClockOffsetMs === 0) {
          serverClockOffsetMs = parsed.updatedAtServerMs - localNow;
        }
      }
      onDoc(parsed, {
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
        serverClockOffsetMs,
      });
    },
    (err) => onError?.(err),
  );
}

export async function pushLiveTimerTransition(params: {
  db: Firestore;
  uid: string;
  deviceId: string;
  status: LiveTimerStatus;
  active: Active | null;
  topicTitle?: string;
  finishMeta: LiveFinishMeta | null;
  skipIf?: (current: LiveTimerDoc | null) => boolean;
}): Promise<number | null> {
  const { db, uid, deviceId, status, active, topicTitle, finishMeta, skipIf } = params;
  const ref = liveTimerDocRef(db, uid);
  const now = Date.now();

  let encodedActive: LiveActivePayload | null = null;
  if (status !== "idle") {
    if (!active) return null;
    encodedActive = encodeLiveActive(active, topicTitle);
    if (status === "running") {
      if (encodedActive.runWall === null) encodedActive.runWall = now;
      encodedActive.pauseWall = null;
    } else if (status === "paused") {
      encodedActive.runWall = null;
      if (encodedActive.pauseWall === null) encodedActive.pauseWall = now;
    } else {
      encodedActive.runWall = null;
      if (encodedActive.pauseWall === null) encodedActive.pauseWall = now;
    }
  }

  const nextFinishMeta: LiveFinishMeta | null =
    status === "finished" && finishMeta && encodedActive
      ? {
          sessionId: encodedActive.id,
          ended: finishMeta.ended.slice(0, 40),
          seconds: Math.max(1, Math.min(172_800, Math.round(finishMeta.seconds))),
          paused: Math.max(0, Math.min(172_800, Math.round(finishMeta.paused))),
          controller: finishMeta.controller.slice(0, 100),
        }
      : null;

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.exists() ? parseLiveTimerDoc(snap.data()) : null;
    if (skipIf && skipIf(current)) return null;
    const nextVersion = (current?.version ?? 0) + 1;
    tx.set(ref, {
      version: nextVersion,
      status,
      updatedAt: now,
      updatedAtServer: serverTimestamp(),
      updatedBy: deviceId,
      updatedByLabel: "Web",
      active: encodedActive,
      finishMeta: nextFinishMeta,
    });
    return nextVersion;
  });
}
