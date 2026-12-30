import { useCallback, useEffect, useRef, useState } from "react";
import { countStatuses } from "../domain/transitions";
import { LIMITS, type BackupFile, type Session } from "../domain/types";
import { parseBoundedJson, planBackupMerge, serialiseBackup, validateBackup, type BackupPreview, type MergePlan } from "../persistence/backup";
import { useApp } from "../ui/AppContext";
import { EmptyState, ErrorList, Modal, cx, downloadText, formatDateTime } from "../ui/common";
import { Icon } from "../ui/Icon";

type ImportState = { fileName: string; bytes: number; preview: BackupPreview; plan?: MergePlan };
type Estimate = { usage?: number; quota?: number; persisted?: boolean } | null | undefined;

function formatBytes(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "Not reported";
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KiB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MiB`;
}

export function DataPage() {
  const { repo, rubrics, sessions, refresh, notify, online, install } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [importState, setImportState] = useState<ImportState | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [replaceConfirm, setReplaceConfirm] = useState(false);
  const [confirmImport, setConfirmImport] = useState(false);
  const [importing, setImporting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Session | null>(null);
  const [eraseOpen, setEraseOpen] = useState(false);
  const [eraseConfirm, setEraseConfirm] = useState(false);
  const [erasing, setErasing] = useState(false);
  const [integrity, setIntegrity] = useState<{ valid: boolean; errors: string[]; checkedAt: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [estimate, setEstimate] = useState<Estimate>(undefined);
  const [lastRestore, setLastRestore] = useState<{ at: string; appVersion?: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadEstimate = useCallback(async () => {
    setEstimate(await repo.readStorageEstimate());
    const restored = await repo.getMeta<{ at: string; appVersion?: string }>("lastRestore");
    setLastRestore(restored ?? null);
  }, [repo]);

  useEffect(() => { void loadEstimate(); }, [loadEstimate, sessions.length, rubrics.length]);

  async function exportBackup() {
    setActionError(null);
    try {
      const file = await repo.exportBackup();
      const serialised = serialiseBackup(file);
      downloadText(`cadence-backup-${file.exportedAt.replace(/[:.]/g, "-")}.json`, serialised.json, "application/json");
      notify(`Full backup exported (${formatBytes(serialised.bytes)}). Store it somewhere you can find again.`, "success");
    } catch (caught) { setActionError(caught instanceof Error ? caught.message : "The backup could not be exported."); }
  }

  async function chooseFile(file: File | undefined) {
    setImportErrors([]); setImportState(null); setReplaceConfirm(false); setMode("merge"); setActionError(null);
    if (!file) return;
    try {
      if (file.size > LIMITS.importBytes) { setImportErrors([`“${file.name}” is ${formatBytes(file.size)}. The import limit is ${formatBytes(LIMITS.importBytes)}. Nothing was read or imported.`]); return; }
      const text = await file.text();
      const parsed = parseBoundedJson(text, LIMITS.importBytes);
      if (!parsed.ok) { setImportErrors([parsed.error]); return; }
      const preview = validateBackup(parsed.value);
      if (!preview.valid || !preview.backup) { setImportErrors(preview.errors.slice(0, 20)); return; }
      const all = await repo.readAllData();
      const plan = planBackupMerge({ rubrics: all.rubrics, sessions: all.sessions, events: all.events.map(({ sessionId: sid, ...event }) => ({ sessionId: sid, event })) }, preview.backup);
      // The repository repeats this plan atomically inside the import transaction.
      setImportState({ fileName: file.name, bytes: file.size, preview, plan });
    } catch (caught) { setImportErrors([caught instanceof Error ? caught.message : "The file could not be read."]); }
    finally { if (fileRef.current) fileRef.current.value = ""; }
  }

  async function runImport() {
    if (!importState?.preview.backup) return;
    if (mode === "replace" && !replaceConfirm) return;
    setImporting(true); setActionError(null);
    try {
      const result = await repo.importBackup(importState.preview.backup, mode);
      setConfirmImport(false); setImportState(null); setReplaceConfirm(false);
      await refresh(); await loadEstimate();
      notify(mode === "replace"
        ? `Data replaced from backup: ${result.importedRubrics} rubric revisions and ${result.importedSessions} sessions restored.`
        : result.decision === "exact-duplicates" ? "Everything in that backup already exists identically on this device. Nothing needed importing."
        : `Merge complete: ${result.importedRubrics} rubric revisions and ${result.importedSessions} sessions added. Existing data was kept.`, "success");
    } catch (caught) {
      setConfirmImport(false);
      setImportErrors([caught instanceof Error ? caught.message : "The import failed. Nothing was changed."]);
    } finally { setImporting(false); }
  }

  async function checkIntegrity() {
    setChecking(true); setActionError(null);
    try {
      const result = await repo.verifyIntegrity();
      setIntegrity({ ...result, checkedAt: new Date().toISOString() });
    } catch (caught) {
      setIntegrity({ valid: false, errors: [caught instanceof Error ? caught.message : "The integrity check could not run."], checkedAt: new Date().toISOString() });
    } finally { setChecking(false); }
  }

  async function deleteSession() {
    if (!deleteTarget) return;
    setActionError(null);
    try {
      await repo.deleteSession(deleteTarget.id);
      const name = deleteTarget.title;
      setDeleteTarget(null); await refresh(); await loadEstimate();
      notify(`Deleted “${name}” and its audit history from this device.`, "success");
    } catch (caught) { setDeleteTarget(null); setActionError(caught instanceof Error ? caught.message : "The session could not be deleted."); }
  }

  async function eraseAll() {
    if (!eraseConfirm) return;
    setErasing(true); setActionError(null);
    try {
      await repo.deleteAllAppData();
      await repo.setMeta("starterSeedDone", true);
      setEraseOpen(false); setEraseConfirm(false); setIntegrity(null); setLastRestore(null);
      await refresh(); await loadEstimate();
      notify("All Cadence data on this device was erased. Starter rubrics will not be silently re-seeded.", "success");
    } catch (caught) { setActionError(caught instanceof Error ? caught.message : "Erase-all failed. Some data may remain."); }
    finally { setErasing(false); }
  }

  const backup: BackupFile | undefined = importState?.preview.backup;
  const counts = importState?.preview.counts;
  const plan = importState?.plan;

  return (
    <div className="page page--data">
      <header className="page-head">
        <div>
          <span className="kicker">Data, privacy &amp; backups</span>
          <h1 className="display display--sm">Your data stays on this device</h1>
          <p className="lede lede--tight">Cadence has no backend and sends nothing to a server. That also means a backup file is your only portable copy. Export one regularly and before clearing browser storage, changing device or troubleshooting.</p>
        </div>
      </header>

      {actionError ? <ErrorList errors={[actionError]} /> : null}

      <section className="data-stats" aria-label="Stored data summary">
        <div><strong>{sessions.length}</strong><span>sessions ({sessions.filter((s) => s.isDemo).length} demo)</span></div>
        <div><strong>{rubrics.length}</strong><span>rubric revisions</span></div>
        <div><strong>{sessions.reduce((sum, s) => sum + Object.values(s.records).reduce((n, r) => n + r.finals.length, 0), 0)}</strong><span>final records including history</span></div>
        <div><strong>{estimate === undefined ? "…" : formatBytes(estimate?.usage)}</strong><span>site storage used{estimate?.persisted ? " · persistent" : ""}</span></div>
      </section>

      <div className="data-grid">
        <section className="panel" aria-labelledby="backup-title">
          <div className="panel__head"><div><h2 id="backup-title">Export a full backup</h2><p className="muted">Everything needed to restore Cadence: rubrics, sessions, final revisions, void history and the audit trail.</p></div></div>
          <div className="notice notice--info"><Icon name="shield" size={18} /><span>Backups contain candidate references, display labels, marks, private evidence notes and feedback. Treat the file as sensitive personal data and store it under your school’s policy.</span></div>
          <button type="button" className="btn btn--primary" onClick={() => void exportBackup()}><Icon name="download" size={17} /> Download backup JSON</button>
          {lastRestore ? <p className="hint">Last full restore on this device: {formatDateTime(lastRestore.at)}{lastRestore.appVersion ? ` (backup app version ${lastRestore.appVersion})` : ""}.</p> : null}
        </section>

        <section className="panel" aria-labelledby="import-title">
          <div className="panel__head"><div><h2 id="import-title">Import a backup</h2><p className="muted">Strictly validated before anything changes. Files over {formatBytes(LIMITS.importBytes)} are rejected before reading.</p></div></div>
          <input ref={fileRef} id="backup-file" className="visually-hidden" type="file" accept="application/json,.json" onChange={(e) => void chooseFile(e.target.files?.[0])} />
          <label htmlFor="backup-file" className="btn btn--ghost file-btn"><Icon name="upload" size={17} /> Choose backup JSON…</label>
          <ErrorList errors={importErrors} />

          {importState && backup && counts ? (
            <div className="import-preview">
              <div className="import-preview__head"><strong>{importState.fileName}</strong><span>{formatBytes(importState.bytes)} · exported {formatDateTime(backup.exportedAt)} · app {backup.appVersion}</span></div>
              <ul className="import-facts">
                <li><span>Rubric revisions</span><strong>{counts.rubrics}</strong></li>
                <li><span>Sessions</span><strong>{counts.sessions} ({counts.demoFlaggedSessions} demo, {counts.realSessions} real)</strong></li>
                <li><span>Final records</span><strong>{counts.finals}</strong></li>
                <li><span>Audit events</span><strong>{counts.events}</strong></li>
              </ul>
              <fieldset className="choice-group">
                <legend>How should this backup be applied?</legend>
                <label className={cx("choice", mode === "merge" && "is-selected")}>
                  <input type="radio" name="import-mode" checked={mode === "merge"} onChange={() => { setMode("merge"); setReplaceConfirm(false); }} />
                  <span><strong>Merge with data on this device</strong><small>Adds only records that do not exist here. Exact duplicates are skipped. Any divergent record with the same identity blocks the whole merge; nothing is overwritten.</small></span>
                </label>
                <label className={cx("choice", mode === "replace" && "is-selected")}>
                  <input type="radio" name="import-mode" checked={mode === "replace"} onChange={() => setMode("replace")} />
                  <span><strong>Replace everything on this device</strong><small>Destructive: removes all current Cadence data here, then restores the backup atomically and verifies the counts by reading them back.</small></span>
                </label>
              </fieldset>
              {plan && plan.decision === "conflict" && mode === "merge" ? <div className="notice notice--warn"><strong>Merge will be blocked by conflicts.</strong><ul>{plan.conflicts.slice(0, 8).map((c) => <li key={c}>{c}</li>)}</ul><p>Nothing has been changed. Export your current data and resolve the conflict before trying again, or use replace only if you deliberately want the backup to overwrite this device.</p></div> : null}
              <div className="panel__actions">
                <button type="button" className="btn btn--quiet" onClick={() => setImportState(null)}>Cancel preview</button>
                <button type="button" className="btn btn--primary" onClick={() => { if (mode === "merge") void runImport(); else setConfirmImport(true); }} disabled={importing || (mode === "merge" && plan?.decision === "conflict")}>{mode === "merge" ? "Import and merge" : "Continue to replace confirmation"}</button>
              </div>
            </div>
          ) : null}
        </section>
      </div>

      <div className="data-grid">
        <section className="panel" aria-labelledby="integrity-title">
          <div className="panel__head"><div><h2 id="integrity-title">Integrity check</h2><p className="muted">Re-validates stored rubrics, sessions, frozen finals and audit sequences against the backup schema. It is read-only and changes nothing.</p></div></div>
          <button type="button" className="btn btn--ghost" onClick={() => void checkIntegrity()} disabled={checking}>{checking ? "Checking…" : "Run integrity check"}</button>
          {integrity ? (
            <div className={cx("notice", integrity.valid ? "notice--info" : "notice--error")} role="status">
              <Icon name={integrity.valid ? "check" : "alert"} size={18} />
              <div><strong>{integrity.valid ? "Integrity check passed" : `${integrity.errors.length} problem${integrity.errors.length === 1 ? "" : "s"} found`}</strong><p>Checked {formatDateTime(integrity.checkedAt)}. {integrity.valid ? "Stored data is internally consistent." : "Export a backup immediately and inspect before making further changes."}</p>{!integrity.valid ? <ul>{integrity.errors.slice(0, 12).map((e, i) => <li key={i}>{e}</li>)}</ul> : null}</div>
            </div>
          ) : null}
        </section>

        <section className="panel" aria-labelledby="device-title">
          <div className="panel__head"><div><h2 id="device-title">This device &amp; app</h2><p className="muted">A technical snapshot, not a guarantee against device loss.</p></div></div>
          <ul className="import-facts">
            <li><span>Network</span><strong>{online ? "Online" : "Offline — local features still work"}</strong></li>
            <li><span>Install state</span><strong>{install.installed ? "Installed app" : install.canInstall ? "Install prompt available" : "Browser tab"}</strong></li>
            <li><span>Offline cache</span><strong>{install.offlineReady ? "Ready" : "Not active"}</strong></li>
            <li><span>Estimated storage used</span><strong>{estimate === undefined ? "Checking…" : formatBytes(estimate?.usage)}</strong></li>
            <li><span>Browser quota estimate</span><strong>{estimate === undefined ? "Checking…" : formatBytes(estimate?.quota)}</strong></li>
          </ul>
          <p className="hint">Clearing site data in browser settings erases Cadence data even if the app is installed. Installation makes the app available offline; it is not a backup.</p>
          <button type="button" className="btn btn--quiet btn--sm" onClick={() => navigateHelp()}><Icon name="help" size={16} /> Installation and privacy help</button>
        </section>
      </div>

      <section className="panel" aria-labelledby="sessions-data-title">
        <div className="panel__head"><div><h2 id="sessions-data-title">Sessions on this device</h2><p className="muted">Deleting a session removes its marks, final revisions, void history and audit trail permanently. Export a backup first.</p></div></div>
        {sessions.length === 0 ? <EmptyState title="No sessions stored">Create a session from the library or open the synthetic demo from Home.</EmptyState> : (
          <div className="table-scroll"><table className="review-table"><thead><tr><th scope="col">Session</th><th scope="col">Status</th><th scope="col">Records</th><th scope="col">Updated</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr></thead><tbody>
            {sessions.map((s) => { const c = countStatuses(s); return <tr key={s.id}><td><strong>{s.title}</strong><span className="cell-sub">{s.isDemo ? "Demo · synthetic" : "Real session"} · {s.mode === "pair" ? "Paired" : "Individual"}</span></td><td><span className={cx("tag", s.status === "open" ? "tag--open" : s.status === "closed" ? "tag--closed" : "tag--correction")}>{s.status === "open" ? "Open" : s.status === "closed" ? "Closed" : "Correction"}</span></td><td>{c.finalised} finalised / {c.total} candidates</td><td>{formatDateTime(s.updatedAt)}</td><td><button type="button" className="btn btn--quiet btn--sm" onClick={() => setDeleteTarget(s)}><Icon name="trash" size={15} /> Delete</button></td></tr>; })}
          </tbody></table></div>
        )}
      </section>

      <section className="panel danger-zone" aria-labelledby="erase-title">
        <div><h2 id="erase-title">Erase all Cadence data</h2><p>Clears only Cadence’s own IndexedDB database on this browser: all rubrics, sessions, audit history, operation records and settings. It does not clear other sites, browser history or files you already downloaded. Starter rubrics will not silently reappear.</p></div>
        <button type="button" className="btn btn--danger" onClick={() => { setEraseConfirm(false); setEraseOpen(true); }}><Icon name="trash" size={17} /> Erase all data…</button>
      </section>

      {confirmImport && importState && backup && counts ? (
        <Modal title="Replace everything on this device?" tone="danger" onClose={() => { if (!importing) setConfirmImport(false); }} footer={<><button type="button" className="btn btn--quiet" onClick={() => setConfirmImport(false)} disabled={importing}>Cancel</button><button type="button" className="btn btn--danger" onClick={() => void runImport()} disabled={!replaceConfirm || importing}>{importing ? "Restoring…" : "Replace all data and restore"}</button></>}>
          <p><strong>{sessions.length} sessions and {rubrics.length} rubric revisions</strong> currently on this device will be removed and replaced by the backup: {counts.sessions} sessions and {counts.rubrics} rubric revisions.</p>
          <div className="notice notice--warn">This cannot be undone from inside Cadence. If you have not exported your current data, cancel and do that first.</div>
          <label className="check check--ack"><input type="checkbox" checked={replaceConfirm} onChange={(e) => setReplaceConfirm(e.target.checked)} /><span><strong>I understand this permanently replaces all current Cadence data on this device with the contents of “{importState.fileName}”.</strong></span></label>
        </Modal>
      ) : null}

      {deleteTarget ? (
        <Modal title={`Delete “${deleteTarget.title}”?`} tone="danger" onClose={() => setDeleteTarget(null)} footer={<><button type="button" className="btn btn--quiet" onClick={() => setDeleteTarget(null)}>Keep session</button><button type="button" className="btn btn--danger" onClick={() => void deleteSession()}>Delete session permanently</button></>}>
          <p>This removes the session, every candidate’s marks and notes, all final and voided revisions, its audit trail and operation records.</p>
          <div className="notice notice--warn">This cannot be undone. Other sessions and the rubric library are not affected. Export a backup first if you may need this session again.</div>
        </Modal>
      ) : null}

      {eraseOpen ? (
        <Modal title="Erase all Cadence data on this device?" tone="danger" onClose={() => { if (!erasing) setEraseOpen(false); }} footer={<><button type="button" className="btn btn--quiet" onClick={() => setEraseOpen(false)} disabled={erasing}>Cancel</button><button type="button" className="btn btn--danger" onClick={() => void eraseAll()} disabled={!eraseConfirm || erasing}>{erasing ? "Erasing…" : "Erase everything permanently"}</button></>}>
          <p>All {sessions.length} sessions and {rubrics.length} rubric revisions, including the starter drafts, history and settings, will be removed from this browser. Downloaded files are not affected.</p>
          <div className="notice notice--warn"><strong>There is no undo and no server copy.</strong> If you might need anything, cancel, export a backup from this page, and then return.</div>
          <label className="check check--ack"><input type="checkbox" checked={eraseConfirm} onChange={(e) => setEraseConfirm(e.target.checked)} /><span><strong>I have been offered the chance to back up and I want to erase all Cadence data on this device.</strong></span></label>
        </Modal>
      ) : null}
    </div>
  );
}

function navigateHelp(): void { window.location.hash = "/help?section=install"; }
