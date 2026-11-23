import { openDB } from "idb";
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import {
  collection,
  doc,
  getDocs,
  initializeFirestore,
  limit,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  setDoc,
  startAfter,
  writeBatch,
} from "firebase/firestore";
import {
  defaultSubjects,
  itemSchema,
  itemsOf,
  validateHierarchy,
  type Item,
} from "./domain";
export interface Repository {
  load(): Promise<Item[]>;
  put(item: Item): Promise<void>;
  batch(items: Item[]): Promise<void>;
  remove(ids: string[]): Promise<void>;
}
const env = import.meta.env;
export const owner = env.VITE_FIREBASE_OWNER_UID as string | undefined;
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

let database: ReturnType<typeof openDB> | undefined;
function localDatabase() {
  return (database ??= openDB("studyforge", 1, {
    upgrade(db) {
      const store = db.createObjectStore("records", { keyPath: "id" });
      for (const item of defaultSubjects()) store.put(item);
    },
  }));
}
export const localRepository: Repository = {
  async load() {
    return (await localDatabase()).getAll("records");
  },
  async put(item) {
    await (await localDatabase()).put("records", itemSchema.parse(item));
  },
  async batch(items) {
    const tx = (await localDatabase()).transaction("records", "readwrite");
    await Promise.all([
      ...items.map((item) => tx.store.add(itemSchema.parse(item))),
      tx.done,
    ]);
  },
  async remove(ids) {
    const tx = (await localDatabase()).transaction("records", "readwrite");
    await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
  },
};
export const cloudRepository = (uid: string): Repository => {
  if (!firestore || !owner || uid !== owner)
    throw new Error("Only the configured owner can open the cloud workspace.");
  const db = firestore;
  const records = collection(db, "users", uid, "records");
  return {
    async load() {
      const pageQuery = query(records, orderBy("created"), limit(300));
      let page = await getDocs(pageQuery);
      const all = page.docs.map((d) => itemSchema.parse(d.data()));
      while (page.size === 300) {
        page = await getDocs(
          query(pageQuery, startAfter(page.docs[page.size - 1])),
        );
        all.push(...page.docs.map((d) => itemSchema.parse(d.data())));
      }
      if (all.length === 0 && !page.metadata.fromCache) {
        const batch = writeBatch(db);
        for (const item of defaultSubjects()) {
          batch.set(doc(records, item.id), item);
          all.push(item);
        }
        await batch.commit();
      }
      return all;
    },
    async put(item) {
      await setDoc(
        doc(records, item.id),
        JSON.parse(JSON.stringify(itemSchema.parse(item))),
      );
    },
    async batch(items) {
      for (let i = 0; i < items.length; i += 400) {
        const batch = writeBatch(db);
        for (const item of items.slice(i, i + 400))
          batch.set(
            doc(records, item.id),
            JSON.parse(JSON.stringify(itemSchema.parse(item))),
          );
        await batch.commit();
      }
    },
    async remove(ids) {
      if (ids.length > 500)
        throw new Error("Delete in groups of 500 or fewer.");
      const batch = writeBatch(db);
      for (const id of ids) batch.delete(doc(records, id));
      await batch.commit();
    },
  };
};
export function validateSave(item: Item, records: Item[]) {
  itemSchema.parse(item);
  if (item.kind === "topic" || item.kind === "subject")
    validateHierarchy([...records.filter((x) => x.id !== item.id), item]);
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
