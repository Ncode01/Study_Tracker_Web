export type TimerOwnershipResult =
  | { status: "checking" | "owner" | "other" | "unsupported" | "error" | "cancelled"; generation: number };

type LockLike = object;
export type TimerLockRequest = (
  name: string,
  options: { ifAvailable: true; mode: "exclusive" },
  callback: (lock: LockLike | null) => Promise<void> | void,
) => Promise<unknown>;

function browserLockRequest(): TimerLockRequest | undefined {
  if (typeof navigator === "undefined" || !navigator.locks) return undefined;
  return navigator.locks.request.bind(navigator.locks) as TimerLockRequest;
}

/** A tab-scoped, best-effort owner for the local timer draft. */
export class TimerTabOwnership {
  private generation = 0;
  private releaseLock?: () => void;
  private readonly request: TimerLockRequest | undefined;

  constructor(request?: TimerLockRequest | null) {
    this.request = request === null ? undefined : request ?? browserLockRequest();
  }

  isCurrent(generation: number) {
    return this.generation === generation;
  }

  async acquire(uid: string): Promise<TimerOwnershipResult> {
    this.releaseLock?.();
    this.releaseLock = undefined;
    const generation = ++this.generation;
    if (!this.request) return { status: "unsupported", generation };

    return new Promise((resolve) => {
      let settled = false;
      const settle = (status: TimerOwnershipResult["status"]) => {
        if (settled) return;
        settled = true;
        resolve({ status, generation });
      };
      void this.request!(
        `studyforge-timer-owner:${uid}`,
        { ifAvailable: true, mode: "exclusive" },
        async (lock) => {
          if (!this.isCurrent(generation)) {
            settle("cancelled");
            return;
          }
          if (!lock) {
            settle("other");
            return;
          }
          let release!: () => void;
          const held = new Promise<void>((done) => (release = done));
          this.releaseLock = release;
          settle("owner");
          await held;
        },
      ).catch(() => settle(this.isCurrent(generation) ? "error" : "cancelled"));
    });
  }

  release(generation?: number) {
    if (generation !== undefined && !this.isCurrent(generation)) return;
    this.generation++;
    this.releaseLock?.();
    this.releaseLock = undefined;
  }
}
