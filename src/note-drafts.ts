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
