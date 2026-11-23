import { useState } from "react";
import { Download, Upload } from "lucide-react";
import { backupSchema, prepareImport, type Item } from "./domain";
import { dayKey } from "./calculations";
import { download } from "./records";
import { PageHeader } from "./dashboard";
import { useOnline, useWorkspace } from "./workspace";
import { auth } from "./store";

export type Theme = "dark" | "light" | "system";
export function Settings({
  theme,
  setTheme,
}: {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}) {
  const { items, cloud, user, logout, importItems } = useWorkspace();
  const online = useOnline();
  const [preview, setPreview] = useState<{
      fresh: Item[];
      duplicates: number;
    } | null>(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <>
      <PageHeader
        title="Settings"
        description="Manage the look, account, and data of your workspace."
      />
      <div className="dashboard-grid">
        <section className="panel inset">
          <div className="section-head">
            <div>
              <h2>Appearance</h2>
              <p>Choose a theme for your study lab.</p>
            </div>
          </div>
          <div className="segmented">
            {(["dark", "light", "system"] as const).map((x) => (
              <button
                key={x}
                className={theme === x ? "selected" : ""}
                onClick={() => setTheme(x)}
              >
                {x[0].toUpperCase() + x.slice(1)}
              </button>
            ))}
          </div>
        </section>
        <section className="panel inset">
          <div className="section-head">
            <div>
              <h2>Storage & account</h2>
              <p>
                {cloud
                  ? online
                    ? "Firestore · Browser online"
                    : "Firestore · Browser offline"
                  : "Local demo · Stored in this browser"}
              </p>
            </div>
          </div>
          {cloud && <p>{user?.email}</p>}
          {auth && (
            <button
              className="secondary"
              onClick={() => void logout().catch((e) => setMessage(String(e)))}
            >
              {cloud ? "Sign out" : "Return to cloud sign-in"}
            </button>
          )}
        </section>
      </div>
      <section className="panel inset">
        <div className="section-head">
          <div>
            <h2>Backups</h2>
            <p>
              Export your records as JSON or import a backup. Existing record
              IDs are skipped.
            </p>
          </div>
        </div>
        <div className="actions">
          <button
            className="primary"
            onClick={() =>
              download(
                "studyforge-" + dayKey() + ".json",
                JSON.stringify(
                  backupSchema.parse({ version: 1, records: items }),
                  null,
                  2,
                ),
              )
            }
          >
            <Download size={16} /> Export backup
          </button>
          <label className="secondary file-button">
            <Upload size={16} /> Choose backup
            <input
              type="file"
              accept=".json,application/json"
              aria-label="Choose backup"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                setPreview(null);
                setMessage("");
                if (file)
                  try {
                    if (file.size > 30_000_000)
                      throw new Error("Backup exceeds 30 MB.");
                    setPreview(
                      prepareImport(JSON.parse(await file.text()), items),
                    );
                  } catch (err) {
                    setMessage(String(err));
                  }
              }}
            />
          </label>
        </div>
        {preview && (
          <div className="recovery">
            <p>
              {preview.fresh.length} new records · {preview.duplicates}{" "}
              duplicates skipped
            </p>
            <button
              className="primary"
              disabled={busy || !preview.fresh.length}
              onClick={async () => {
                setBusy(true);
                try {
                  await importItems(preview.fresh);
                  setMessage("Imported " + preview.fresh.length + " records.");
                  setPreview(null);
                } catch (err) {
                  setMessage(String(err));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Confirm import
            </button>{" "}
            <button
              className="secondary"
              disabled={busy}
              onClick={() => setPreview(null)}
            >
              Cancel
            </button>
          </div>
        )}
        {message && <p role="status">{message}</p>}
      </section>
    </>
  );
}
