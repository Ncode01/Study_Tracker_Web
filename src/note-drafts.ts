import type { Topic } from "./syllabus-view";
export type Draft = {
  note: string;
  reference: string;
  minutes: string;
  baseline: Topic;
};
export const drafts = new Map<string, Draft>();
export function restore(key: string): Draft | undefined {
  try {
    return (
      drafts.get(key) ??
      JSON.parse(sessionStorage.getItem(key) ?? "null") ??
      undefined
    );
  } catch {
    return drafts.get(key);
  }
}

export function unsavedNotes(uid: string) {
  const prefix = "study-note:" + uid + ":";
  try {
    return [...drafts.keys(), ...Object.keys(sessionStorage)].some((k) =>
      k.startsWith(prefix),
    );
  } catch {
    return [...drafts.keys()].some((k) => k.startsWith(prefix));
  }
}
export function memoryOnly(uid: string) {
  return [...drafts].some(([k, v]) => {
    if (!k.startsWith("study-note:" + uid + ":")) return false;
    try {
      return sessionStorage.getItem(k) !== JSON.stringify(v);
    } catch {
      return true;
    }
  });
}

type NoteState = {
  draft?: Draft;
  busy: boolean;
  error?: string;
  saved?: boolean;
  storageWarning?: boolean;
};
type SaveNote = (next: Topic, baseline: Topic) => Promise<void>;
export function editedTopic(draft: Draft): Topic {
  const parsedMinutes = Number(draft.minutes);
  const reviewMinutes =
    draft.minutes.trim() !== "" && Number.isFinite(parsedMinutes) && parsedMinutes > 0
      ? Math.round(parsedMinutes)
      : undefined;
  return {
    ...draft.baseline,
    studyNote: draft.note || undefined,
    practiceReference: draft.reference || undefined,
    reviewMinutes,
  };
}
// A single writer per account and topic survives remounts during a request.
// Only an acknowledged generation can clear the draft or advance its baseline.
export class NoteSession {
  private snapshot: NoteState;
  private listeners = new Set<() => void>();
  constructor(private key: string) {
    this.snapshot = { draft: restore(key), busy: false };
  }
  read = () => this.snapshot;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private update(state: NoteState) {
    if (state.draft !== this.snapshot.draft) {
      if (state.draft) drafts.set(this.key, state.draft);
      else drafts.delete(this.key);
      try {
        if (state.draft)
          sessionStorage.setItem(this.key, JSON.stringify(state.draft));
        else sessionStorage.removeItem(this.key);
      } catch {
        state.storageWarning = true;
      }
    }
    this.snapshot = state;
    this.listeners.forEach((fn) => fn());
  }
  change(draft: Draft) {
    this.update({
      draft,
      busy: this.snapshot.busy,
      error: this.snapshot.error,
    });
  }
  discard() {
    if (!this.snapshot.busy) this.update({ busy: false });
  }
  async flush(save: SaveNote) {
    const { draft, busy } = this.snapshot;
    if (!draft || busy) return;
    const next = editedTopic(draft);
    this.update({
      draft,
      busy: true,
      storageWarning: this.snapshot.storageWarning,
    });
    try {
      await save(next, draft.baseline);
      const latest = this.snapshot.draft;
      if (latest && latest !== draft)
        this.update({ draft: { ...latest, baseline: next }, busy: false });
      else this.update({ busy: false, saved: true });
    } catch (e) {
      this.update({
        ...this.snapshot,
        busy: false,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }
}
const sessions = new Map<string, NoteSession>();
export function clearNoteDraftSessions() {
  sessions.clear();
}
export function noteSession(key: string) {
  let session = sessions.get(key);
  if (!session) {
    session = new NoteSession(key);
    sessions.set(key, session);
  }
  return session;
}
