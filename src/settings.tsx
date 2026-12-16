import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { useLocation } from "react-router-dom";
import { Download, Upload } from "lucide-react";
import {
  backupSchema,
  intervalsSchema,
  itemsOf,
  prepareImport,
  type Item,
} from "./domain";
import { dayKey } from "./calculations";
import { isAlItem } from "./al";
import { download } from "./records";
import { PageHeader } from "./dashboard";
import { useWorkspace } from "./workspace";

export type Theme = "dark" | "light" | "system";
const legacyKinds = new Set<Item["kind"]>([
  "deck",
  "card",
  "review",
  "goal",
  "problem",
  "attempt",
]);
export function Settings({
  theme,
  setTheme,
}: {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}) {
  const {
    allRecords,
    invalid,
    username,
    logout,
    importItems,
    sync,
    syncError,
    marks,
    readBackupSnapshot,
  } = useWorkspace();
  const { hash } = useLocation();
  const [preview, setPreview] = useState<{
    fresh: Item[];
    duplicates: number;
  } | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(hash === "#legacy");
  const [archiveFilter, setArchiveFilter] = useState("All records");
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [backupInvalid, setBackupInvalid] = useState<
    { id: string; data: unknown }[] | null
  >(null);
  const exportLock = useRef(false);
  const markOperations = useSyncExternalStore(
    marks.subscribe,
    marks.snapshot,
    marks.snapshot,
  );
  const failedMarkCount = markOperations.filter(
    (operation) => operation.state === "failed",
  ).length;
  function downloadBackup(records: Item[]) {
    download(
      "studyforge-" + dayKey() + ".json",
      JSON.stringify(backupSchema.parse({ version: 2, records }), null, 2),
    );
  }
  async function exportServerBackup() {
    if (exportLock.current) return;

    exportLock.current = true;
    setExporting(true);
    setMessage("");

    try {
      const latest = await readBackupSnapshot();
      setBackupInvalid(latest.invalid);
      downloadBackup(latest.records);
      const result = latest.invalid.length
        ? "Exported valid synchronized records. " +
          latest.invalid.length +
          " unreadable records require a separate recovery export."
        : "Synchronized backup exported.";
      setMessage(
        failedMarkCount
          ? result +
              " Failed academic mark changes are not included in the server backup."
          : result,
      );
    } catch (failure) {
      setMessage(
        failure instanceof Error ? failure.message : String(failure),
      );
    } finally {
      exportLock.current = false;
      setExporting(false);
    }
  }
  function exportCachedBackup() {
    if (exportLock.current || exporting || busy) return;
    exportLock.current = true;
    try {
      setBackupInvalid(null);
      downloadBackup(allRecords);
      setMessage(
        "Cached backup exported. Some recent changes may be missing.",
      );
    } catch (failure) {
      setMessage(failure instanceof Error ? failure.message : String(failure));
    } finally {
      exportLock.current = false;
    }
  }
  const subjectIds = new Set(
    itemsOf(allRecords, "subject")
      .filter((item) => item.track === "al-2028")
      .map((item) => item.id),
  );
  const topicIds = new Set(
    itemsOf(allRecords, "topic")
      .filter((item) => item.track === "al-2028")
      .map((item) => item.id),
  );
  const archive = allRecords.filter(
    (item) =>
      !isAlItem(item) ||
      legacyKinds.has(item.kind) ||
      ((item.kind === "note" || item.kind === "mistake") &&
        (!subjectIds.has(item.subject ?? "") ||
          (!!item.topic && !topicIds.has(item.topic)))),
  );
  const categories = [
    "All records",
    "AI Olympiads",
    "Flashcards",
    "Goals",
    "Other records",
  ];
  const archived = archive.filter(
    (item) =>
      archiveFilter === "All records" ||
      (archiveFilter === "AI Olympiads"
        ? item.track === "ai-olympiads"
        : archiveFilter === "Flashcards"
          ? ["deck", "card", "review"].includes(item.kind)
          : archiveFilter === "Goals"
            ? item.kind === "goal"
            : item.track === "al-2028" &&
              !["deck", "card", "review", "goal"].includes(item.kind)),
  );
  const recoveryRecords = backupInvalid ?? invalid;
  useEffect(() => {
    if (hash === "#legacy") document.getElementById("legacy")?.scrollIntoView();
  }, [hash]);
  return (
    <>
      <PageHeader title="Settings" />
      <div className="sf-layout">
        <section className="panel inset sf-stack">
          <h2>Account</h2>
          <p>
            {username}
            {username !== "nadula" && " · " + sync}
          </p>
          {syncError && <p role="alert">{syncError}</p>}
          <p>
            {username === "nadula" ? "Trululu" : "StudyForge"} caches workspace
            data in this browser. Use a trusted device. To remove cached data
            after signing out, clear this site's data in your browser.
          </p>
          <p>
            Cached records are available offline. Saving records and reviews
            requires a connection. The timer can keep running locally.
          </p>
          <button
            className="secondary"
            onClick={() =>
              void logout().catch((error) => setMessage(String(error)))
            }
          >
            Sign out
          </button>
        </section>
        <section className="panel inset sf-stack">
          <h2>Appearance</h2>
          <div className="segmented">
            {(["dark", "light", "system"] as const).map((value) => (
              <button
                key={value}
                aria-pressed={theme === value}
                className={theme === value ? "selected" : ""}
                onClick={() => setTheme(value)}
              >
                {value[0].toUpperCase() + value.slice(1)}
              </button>
            ))}
          </div>
        </section>
      </div>
      <StudyPreferences />
      <section className="panel inset sf-stack">
        <h2>Backups</h2>
        <p>
          Version 2 exports include all valid records, including legacy history.
          Imports skip existing record IDs. Older builds may not recognise
          planner records.
        </p>
        <div className="actions">
          <button
            className="primary"
            disabled={
              exporting ||
              busy ||
              sync === "Offline" ||
              sync === "Cached" ||
              sync === "Saving"
            }
            onClick={() => void exportServerBackup()}
          >
            <Download size={16} /> {exporting ? "Exporting…" : "Export backup"}
          </button>
          <label className="secondary file-button">
            <Upload size={16} /> Choose backup
            <input
              type="file"
              accept=".json,application/json"
              aria-label="Choose backup"
              disabled={busy}
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                setPreview(null);
                setMessage("");
                if (!file) return;
                try {
                  if (file.size > 30_000_000)
                    throw new Error("Backup exceeds 30 MB.");
                  setPreview(
                    prepareImport(JSON.parse(await file.text()), allRecords),
                  );
                } catch (error) {
                  setMessage(String(error));
                }
              }}
            />
          </label>
        </div>
        {preview && (
          <div className="recovery sf-stack">
            <p>
              {preview.fresh.length} new records · {preview.duplicates}{" "}
              duplicates skipped
            </p>
            <div className="actions">
              <button
                className="primary"
                disabled={busy || !preview.fresh.length}
                onClick={async () => {
                  setBusy(true);
                  setMessage("");
                  try {
                    await importItems(preview.fresh);
                    setMessage(
                      "Imported " + preview.fresh.length + " records.",
                    );
                  } catch (error) {
                    setMessage(String(error));
                  } finally {
                    setPreview(null);
                    setBusy(false);
                  }
                }}
              >
                Confirm import
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => setPreview(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        {recoveryRecords.length > 0 && (
          <div className="recovery sf-stack">
            <p role="alert">
              {recoveryRecords.length} records could not be read. Export their
              original data for recovery.
            </p>
            <button
              className="secondary"
              onClick={() =>
                download(
                  "studyforge-recovery-" + dayKey() + ".json",
                  JSON.stringify(recoveryRecords, null, 2),
                )
              }
            >
              Export unreadable records
            </button>
          </div>
        )}
        {failedMarkCount > 0 && (
          <p role="alert">
            {failedMarkCount} failed academic mark change
            {failedMarkCount === 1 ? " is" : "s are"} unsaved and will not
            appear in a server backup.
          </p>
        )}
        {(sync === "Offline" || sync === "Cached" || sync === "Error") && (
          <>
            <p>Cached records may not include your latest changes.</p>
            <button
              className="secondary"
              disabled={exporting || busy}
              onClick={exportCachedBackup}
            >
              Export cached backup
            </button>
          </>
        )}
        {message && <p role="status">{message}</p>}
      </section>
      <details
        className="panel inset sf-stack"
        id="legacy"
        open={archiveOpen}
        onToggle={(event) => setArchiveOpen(event.currentTarget.open)}
      >
        <summary>Legacy archive · {archive.length} records</summary>
        <p>Historical data is available here and in the full backup.</p>
        <label>
          Archive filter
          <select
            value={archiveFilter}
            onChange={(event) => setArchiveFilter(event.target.value)}
          >
            {categories.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </label>
        <p>{archived.length} matching records</p>
        <div className="sf-checklist">
          {archived.map((item) => (
            <details key={item.id}>
              <summary>
                {"title" in item ? item.title : item.kind} ·{" "}
                {item.created.slice(0, 10)}
              </summary>
              <pre>{JSON.stringify(item, null, 2)}</pre>
            </details>
          ))}
        </div>
      </details>
    </>
  );
}
function StudyPreferences() {
  const { items, prefs, savePreferences } = useWorkspace();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const baseline = useRef(itemsOf(items, "preferences")[0]);
  const created = useRef<string | undefined>(undefined);
  const initial = useRef(prefs).current;
  const subjects = itemsOf(items, "subject").sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const tuitionEnabled = Object.fromEntries(
        subjects.flatMap(({ id }) => {
          const value = data.get(id);
          return value === "unknown" ? [] : [[id, value === "on"]];
        }),
      );
      const updated = {
        ...(baseline.current ?? initial),
        tuitionEnabled,
        created:
          baseline.current?.created ??
          (created.current ??= new Date().toISOString()),
        dailyTargetMinutes: Number(data.get("daily")),
        reviewBudgetMinutes: Number(data.get("budget")),
        reviewEstimateMinutes: Number(data.get("estimate")),
        intervals: intervalsSchema.parse(
          Array.from({ length: 7 }, (_, i) => Number(data.get("interval" + i))),
        ),
      };
      await savePreferences(updated, baseline.current ?? null);
      baseline.current = updated;
      setMessage("Preferences saved.");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel inset sf-stack">
      <h2>Study preferences</h2>
      <form className="sf-form" onSubmit={submit}>
        <div className="sf-fields">
          <label>
            Daily study target (minutes)
            <input
              type="number"
              name="daily"
              min={0}
              max={1440}
              required
              defaultValue={initial.dailyTargetMinutes}
            />
            <small>0 leaves the target unset.</small>
          </label>
          <label>
            Daily review budget (minutes)
            <input
              type="number"
              name="budget"
              min={0}
              max={240}
              required
              defaultValue={initial.reviewBudgetMinutes}
            />
          </label>
          <label>
            Default review estimate (minutes)
            <input
              type="number"
              name="estimate"
              min={1}
              max={120}
              required
              defaultValue={initial.reviewEstimateMinutes}
            />
          </label>
        </div>
        <h3>Class tracking</h3>
        <div className="sf-fields">
          {subjects.map(({ id, title }) => (
            <label key={id}>
              {title}
              <select
                name={id}
                defaultValue={
                  initial.tuitionEnabled[id] === undefined
                    ? "unknown"
                    : initial.tuitionEnabled[id]
                      ? "on"
                      : "off"
                }
              >
                <option value="unknown">Unknown</option>
                <option value="on">Enabled</option>
                <option value="off">Not applicable</option>
              </select>
            </label>
          ))}
        </div>
        <details>
          <summary>Advanced review intervals</summary>
          <p>
            Enter seven increasing intervals starting with one day. Saved
            changes apply to future reviews.
          </p>
          <div className="sf-fields">
            {initial.intervals.map((day, index) => (
              <label key={index}>
                Stage {index + 1} (days)
                <input
                  type="number"
                  name={"interval" + index}
                  min={1}
                  max={365}
                  required
                  defaultValue={day}
                />
              </label>
            ))}
          </div>
        </details>
        <button className="primary" disabled={busy}>
          Save preferences
        </button>
        {message && <p role="status">{message}</p>}
      </form>
    </section>
  );
}
