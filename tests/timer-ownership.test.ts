import { describe, expect, it } from "vitest";
import { createTimer } from "../src/timer";
import { TimerTabOwnership, type TimerLockRequest } from "../src/timer-ownership";

class FakeLocks {
  private held = new Map<string, () => void>();
  request: TimerLockRequest = async (name, _options, callback) => {
    if (this.held.has(name)) {
      await callback(null);
      return;
    }
    const release = () => this.held.delete(name);
    this.held.set(name, release);
    try {
      await callback({});
    } finally {
      this.held.delete(name);
    }
  };
}

describe("timer tab ownership", () => {
  it("gives one tab an owner lock, isolates UIDs, and allows explicit retry after release", async () => {
    const locks = new FakeLocks();
    const first = new TimerTabOwnership(locks.request);
    const second = new TimerTabOwnership(locks.request);
    expect((await first.acquire("nadula-uid")).status).toBe("owner");
    expect((await second.acquire("nadula-uid")).status).toBe("other");

    first.release();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect((await second.acquire("nadula-uid")).status).toBe("owner");

    const separate = new FakeLocks();
    const nadula = new TimerTabOwnership(separate.request);
    const hesara = new TimerTabOwnership(separate.request);
    expect((await nadula.acquire("nadula-uid")).status).toBe("owner");
    expect((await hesara.acquire("hesara-uid")).status).toBe("owner");
  });

  it("cancels a stale asynchronous acquisition after release", async () => {
    let callback!: Parameters<TimerLockRequest>[2];
    const request: TimerLockRequest = (_name, _options, next) => {
      callback = next;
      return Promise.resolve();
    };
    const owner = new TimerTabOwnership(request);
    const pending = owner.acquire("nadula-uid");
    owner.release();
    await callback({});
    expect((await pending).status).toBe("cancelled");
  });

  it("hydrates only after claim and blocks timer methods and storage writes without ownership", async () => {
    const values = new Map<string, string>();
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
        clear: () => values.clear(),
      },
    });
    const uid = "timer-ownership-fixture";
    const key = `studyforge-timer-${uid}`;
    localStorage.removeItem(key);
    const started = 1_800_000_000_000;
    const active = {
      track: "al-2028",
      subject: "al-2028-subject-0",
      goal: "",
      mode: "Stopwatch",
      focus: 60,
      rest: 5,
      id: "stable-frozen-session",
      workspace: uid,
      started,
      accumulated: 5_000,
      paused: 0,
      phase: "focus",
      roundStart: 0,
      runWall: null,
      runMono: null,
      pauseWall: started + 5_000,
      spans: [[started, started + 5_000]],
    };
    const finish = {
      sessionId: active.id,
      ended: new Date(started + 5_000).toISOString(),
      seconds: 5,
      paused: 0,
      studyIntervals: [
        {
          start: new Date(started).toISOString(),
          end: new Date(started + 5_000).toISOString(),
        },
      ],
    };
    localStorage.setItem(key, JSON.stringify({ state: { active, finish }, version: 0 }));

    const store = createTimer(uid, { requireOwnership: true });
    expect(store.getState().active).toBeNull();
    store.getState().setConfig({ goal: "stale tab" });
    store.getState().start(uid);
    expect(store.getState().active).toBeNull();
    expect(JSON.parse(localStorage.getItem(key)!).state.active.id).toBe(active.id);

    expect(await store.getState().claimOwnership(11, true)).toBe(true);
    expect(store.getState().active?.id).toBe(active.id);
    expect(store.getState().finish?.sessionId).toBe(active.id);

    const saved = localStorage.getItem(key);
    store.getState().releaseOwnership(11);
    store.getState().clear();
    store.getState().setConfig({ goal: "must not overwrite" });
    store.getState().updateFinish({ notes: "must not overwrite" });
    expect(localStorage.getItem(key)).toBe(saved);
    expect(store.getState().active?.id).toBe(active.id);
    localStorage.removeItem(key);
  });

  it("keeps single-tab behavior with a visible unsupported-lock mode", async () => {
    const owner = new TimerTabOwnership(null);
    const result = await owner.acquire("single-tab");
    expect(result.status).toBe("unsupported");
    const store = createTimer("unsupported-lock-fixture");
    expect(await store.getState().claimOwnership(result.generation, false)).toBe(true);
    store.getState().start("unsupported-lock-fixture");
    expect(store.getState().active).not.toBeNull();
    store.getState().releaseOwnership(result.generation);
  });
});
