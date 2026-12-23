import { describe, expect, it } from "vitest";
import { createTimer, initialTimer } from "../src/timer";
import { TimerTabOwnership, type TimerLockRequest } from "../src/timer-ownership";

function installStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  let failRead = false;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => {
        if (failRead) throw new Error("storage read blocked");
        return values.get(key) ?? null;
      },
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
    },
  });
  return {
    values,
    failReads: () => { failRead = true; },
  };
}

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
    const uid = "timer-ownership-fixture";
    const key = `studyforge-timer-${uid}`;
    installStorage();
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
    const serialized = JSON.stringify({ state: { config: initialTimer, active, finish }, version: 0 });
    localStorage.setItem(key, serialized);

    const store = createTimer(uid, { requireOwnership: true });
    await store.persist.clearStorage();
    expect(localStorage.getItem(key)).toBe(serialized);
    expect(store.getState().active).toBeNull();
    store.getState().setConfig({ goal: "stale tab" });
    store.setState({ config: { ...initialTimer, goal: "direct stale setState" } });
    store.getState().start(uid);
    expect(store.getState().active).toBeNull();
    expect(store.getState().config).toEqual(initialTimer);
    expect(localStorage.getItem(key)).toBe(serialized);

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

  it("resets stale in-memory state when an acquired owner's key is genuinely absent", async () => {
    const uid = "timer-missing-key-fixture";
    const storage = installStorage();
    const store = createTimer(uid);
    expect(await store.getState().claimOwnership(21, true)).toBe(true);
    store.getState().start(uid);
    expect(store.getState().active).not.toBeNull();
    store.getState().releaseOwnership(21);
    storage.values.delete(`studyforge-timer-${uid}`);
    expect(await store.getState().claimOwnership(22, true)).toBe(true);
    expect(store.getState().active).toBeNull();
    expect(store.getState().finish).toBeNull();
  });

  it("fails closed and preserves malformed or unreadable storage", async () => {
    for (const mode of ["malformed", "read-failure"] as const) {
      const uid = "timer-invalid-" + mode;
      const key = `studyforge-timer-${uid}`;
      const storage = installStorage({ [key]: "{not valid JSON" });
      if (mode === "read-failure") storage.failReads();
      const store = createTimer(uid);
      await expect(store.getState().claimOwnership(31, true)).rejects.toThrow(
        "could not be read safely",
      );
      expect(store.getState().timerWritable).toBe(false);
      expect(storage.values.get(key)).toBe("{not valid JSON");
    }
  });

  it("rejects a namespaced timer from another workspace and imports legacy data only for its UID", async () => {
    const foreignUid = "timer-foreign-owner";
    const foreignKey = `studyforge-timer-${foreignUid}`;
    const foreignActive = {
      id: "foreign-session",
      workspace: "another-uid",
    };
    const foreignSerialized = JSON.stringify({
      state: { config: initialTimer, active: foreignActive, finish: null },
      version: 0,
    });
    const storage = installStorage({ [foreignKey]: foreignSerialized });
    const foreignStore = createTimer(foreignUid);
    await expect(foreignStore.getState().claimOwnership(35, true)).rejects.toThrow(
      "different workspace",
    );
    expect(storage.values.get(foreignKey)).toBe(foreignSerialized);
    expect(foreignStore.getState().timerWritable).toBe(false);

    const legacyUid = "timer-legacy-owner";
    const legacyActive = {
      ...initialTimer,
      id: "legacy-session",
      workspace: legacyUid,
      started: 1000,
      accumulated: 1_000,
      paused: 0,
      phase: "focus",
      roundStart: 0,
      runWall: null,
      runMono: null,
      pauseWall: 2000,
      spans: [[1000, 2000]],
    };
    const legacyRaw = JSON.stringify({
      state: { config: initialTimer, active: legacyActive },
      version: 0,
    });
    storage.values.set("studyforge-timer", legacyRaw);
    const legacyStore = createTimer(legacyUid);
    expect(await legacyStore.getState().claimOwnership(36, true)).toBe(true);
    expect(legacyStore.getState().active?.id).toBe(legacyActive.id);
    expect(legacyStore.getState().finish).toBeNull();
    expect(storage.values.get("studyforge-timer")).toBe(legacyRaw);

    const otherLegacyStore = createTimer("timer-other-legacy");
    expect(await otherLegacyStore.getState().claimOwnership(37, true)).toBe(true);
    expect(otherLegacyStore.getState().active).toBeNull();
    expect(storage.values.get("studyforge-timer")).toBe(legacyRaw);
  });

  it("ignores an unattributable malformed global legacy key for a clean UID", async () => {
    const raw = "{not valid JSON";
    const storage = installStorage({ "studyforge-timer": raw });
    const store = createTimer("timer-clean-uid");
    expect(await store.getState().claimOwnership(38, true)).toBe(true);
    expect(store.getState().active).toBeNull();
    expect(storage.values.get("studyforge-timer")).toBe(raw);
  });

  it("fails closed for malformed legacy data attributable to the current UID", async () => {
    const uid = "timer-attributed-malformed";
    const raw = JSON.stringify({
      state: {
        config: initialTimer,
        active: { id: "malformed-owner-session", workspace: uid },
      },
      version: 0,
    });
    const storage = installStorage({ "studyforge-timer": raw });
    const store = createTimer(uid);
    await expect(store.getState().claimOwnership(39, true)).rejects.toThrow(
      "different workspace or is malformed",
    );
    expect(store.getState().timerWritable).toBe(false);
    expect(storage.values.get("studyforge-timer")).toBe(raw);
  });

  it("does not enable persistence when hydration resolves after ownership release", async () => {
    const uid = "timer-stale-claim-fixture";
    let finishRead!: (value: string | null) => void;
    const writes: string[] = [];
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: () => new Promise<string | null>((resolve) => { finishRead = resolve; }),
        setItem: (name: string) => writes.push(name),
        removeItem: () => undefined,
      },
    });
    const store = createTimer(uid);
    const claim = store.getState().claimOwnership(41, true);
    store.getState().releaseOwnership(41);
    finishRead(null);
    expect(await claim).toBe(false);
    store.getState().start(uid);
    expect(store.getState().timerWritable).toBe(false);
    expect(writes).toEqual([]);
  });

  it("keeps single-tab behavior with a visible unsupported-lock mode", async () => {
    installStorage();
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
