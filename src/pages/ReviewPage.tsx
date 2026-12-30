import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { randomId } from "../domain/ids";
import { buildClassCsv, buildStudentReportPayload, renderStudentReportHtml, reportFileName, rubricMarkSheetHtml, safeFileSlug } from "../domain/reports";
import { previewRoster } from "../domain/roster";
import { formatBps, ticksToPointsString } from "../domain/score";
import { candidateStatus, countStatuses, currentFinal, type Command } from "../domain/transitions";
import type { CandidateRecord, Participant, Session } from "../domain/types";
import type { StoredAudit } from "../persistence/db";
import { StaleRevisionError } from "../persistence/repository";
import { useApp } from "../ui/AppContext";
import { EmptyState, ErrorList, Modal, StatusBadge, cx, downloadText, formatDateTime } from "../ui/common";
import { Icon } from "../ui/Icon";

type Dialog =
  | { kind: "finalise"; participantId: string }
  | { kind: "beginAmendment"; participantId: string }
  | { kind: "cancelAmendment"; participantId: string }
  | { kind: "commitAmendment"; participantId: string }
  | { kind: "void"; participantId: string }
  | { kind: "nonGraded"; participantId: string; state: "absent" | "excused" }
  | { kind: "correctStatus"; participantId: string }
  | { kind: "add" }
  | { kind: "remove"; participantId: string }
  | { kind: "close" }
  | { kind: "reopen" };

export function ReviewPage({ sessionId }: { sessionId: string }) {
  const { repo, refresh, navigate, notify } = useApp();
  const [session, setSession] = useState<Session | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const [audit, setAudit] = useState<StoredAudit[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [reason, setReason] = useState("");
  const [statusReason, setStatusReason] = useState("");
  const [discardReason, setDiscardReason] = useState("");
  const [voidTarget, setVoidTarget] = useState<"unassessed" | "absent" | "excused">("unassessed");
  const [ackIncomplete, setAckIncomplete] = useState(false);
  const [rosterText, setRosterText] = useState("");
  const [includeLabel, setIncludeLabel] = useState(false);
  const [includeDescriptions, setIncludeDescriptions] = useState(true);
  const [includeDrafts, setIncludeDrafts] = useState(false);
  const [csvLabels, setCsvLabels] = useState(false);
  const [showAudit, setShowAudit] = useState(false);

  const adopt = useCallback((next: Session | null) => { sessionRef.current = next; setSession(next); }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const found = await repo.getSession(sessionId);
      adopt(found ?? null);
      setAudit(found ? await repo.getAudit(found.id) : []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The session could not be loaded.");
    } finally { setLoading(false); }
  }, [adopt, repo, sessionId]);

  useEffect(() => { void load(); }, [load]);

  async function commit(command: Command): Promise<boolean> {
    const current = sessionRef.current;
    if (!current || busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await repo.commitSession(current.id, current.stateRevision, randomId("op"), command, new Date().toISOString());
      adopt(result.session);
      setAudit(await repo.getAudit(result.session.id));
      void refresh();
      return true;
    } catch (caught) {
      if (caught instanceof StaleRevisionError) {
        adopt(caught.currentSession);
        setAudit(await repo.getAudit(caught.currentSession.id));
        setError("This session changed elsewhere. The latest saved version has been loaded; review it and try again. Nothing was overwritten.");
      } else {
        setError(caught instanceof Error ? caught.message : "The change could not be saved.");
      }
      return false;
    } finally { busyRef.current = false; setBusy(false); }
  }

  const counts = useMemo(() => session ? countStatuses(session) : null, [session]);
  const ordered = useMemo(() => session ? [...session.participants].sort((a, b) => a.rosterIndex - b.rosterIndex) : [], [session]);

  function openDialog(next: Dialog) {
    setError(null); setReason(""); setStatusReason(""); setDiscardReason(""); setVoidTarget("unassessed"); setAckIncomplete(false);
    if (next.kind === "nonGraded") setStatusReason("");
    if (next.kind === "add") setRosterText("");
    setDialog(next);
  }

  function participantOf(id: string): Participant | undefined { return session?.participants.find((p) => p.id === id); }

  async function confirmDialog() {
    if (!dialog || !session) return;
    let command: Command | null = null;
    if (dialog.kind === "finalise") command = { kind: "finalise", participantId: dialog.participantId };
    else if (dialog.kind === "beginAmendment") command = { kind: "beginAmendment", participantId: dialog.participantId, reason: reason.trim() };
    else if (dialog.kind === "cancelAmendment") command = { kind: "cancelAmendment", participantId: dialog.participantId };
    else if (dialog.kind === "commitAmendment") command = { kind: "commitAmendment", participantId: dialog.participantId };
    else if (dialog.kind === "void") command = { kind: "voidFinal", participantId: dialog.participantId, reason: reason.trim(), target: voidTarget, ...(voidTarget !== "unassessed" && statusReason.trim() ? { nonGradedReason: statusReason.trim() } : {}) };
    else if (dialog.kind === "nonGraded") {
      const record = session.records[dialog.participantId];
      const hasDraft = Boolean(record?.draft);
      command = { kind: "setNonGraded", participantId: dialog.participantId, state: dialog.state, reason: reason.trim(), ...(hasDraft ? { discardDraftReason: discardReason.trim() || reason.trim() } : {}) };
    } else if (dialog.kind === "correctStatus") command = { kind: "correctStatus", participantId: dialog.participantId, reason: reason.trim() };
    else if (dialog.kind === "remove") command = { kind: "removeParticipant", participantId: dialog.participantId };
    else if (dialog.kind === "close") command = { kind: "close", acknowledgeIncomplete: ackIncomplete };
    else if (dialog.kind === "reopen") command = { kind: "reopen" };
    else if (dialog.kind === "add") {
      const preview = previewRoster(rosterText, { mode: "list", existing: session.participants });
      if (!preview.valid) { setError(preview.errors[0] ?? "The roster is invalid."); return; }
      command = { kind: "addParticipants", participants: preview.participants };
    }
    if (!command) return;
    const ok = await commit(command);
    if (ok) {
      setDialog(null);
      if (dialog.kind === "beginAmendment") notify("Reasoned amendment started. Open the workbench to change marks or feedback, then return here to commit it.", "success");
      else if (dialog.kind === "commitAmendment") notify("Amendment committed as a new final revision. The earlier final stays in history.", "success");
      else if (dialog.kind === "void") notify("Final voided. The void reason and earlier revision remain in history.", "success");
      else if (dialog.kind === "close") notify("Session closed.", "success");
      else if (dialog.kind === "reopen") notify("Session reopened for correction.", "success");
      else notify("Saved.", "success");
    }
  }

  async function exportCsv() {
    if (!session) return;
    try {
      const csv = buildClassCsv(session, { includeLabels: csvLabels, includeDrafts });
      downloadText(`cadence-${safeFileSlug(session.title)}-class-results.csv`, csv, "text/csv;charset=utf-8");
      notify("Class CSV exported. It contains final records only for unvoided finals, plus optional drafts as labelled.", "success");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The CSV could not be exported."); }
  }

  function exportReport(participantId: string) {
    if (!session) return;
    try {
      const payload = buildStudentReportPayload(session, participantId, { includeLearnerLabel: includeLabel, includeCriterionDescriptions: includeDescriptions });
      downloadText(reportFileName(payload), renderStudentReportHtml(payload), "text/html;charset=utf-8");
      notify("Student report exported as a standalone HTML file.", "success");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The report could not be exported."); }
  }

  function exportRubric() {
    if (!session) return;
    downloadText(`cadence-${safeFileSlug(session.rubric.title)}-r${session.rubric.revision}-blank-mark-sheet.html`, rubricMarkSheetHtml(session.rubric), "text/html;charset=utf-8");
  }

  if (loading) return <div className="page"><div className="loading-block" role="status">Opening the review from this device…</div></div>;
  if (!session) return <div className="page"><EmptyState title="Session unavailable" action={<button type="button" className="btn btn--primary" onClick={() => navigate("/")}>Back to home</button>}>{error ?? "This session was not found on this device."}</EmptyState></div>;

  const target = dialog && "participantId" in dialog ? participantOf(dialog.participantId) : undefined;
  const targetRecord: CandidateRecord | undefined = target ? session.records[target.id] : undefined;
  const unresolved = counts ? counts.total - counts.finalised - counts.absent - counts.excused : 0;
  const closeNeedsAck = unresolved > 0 || (counts?.pendingAmendments ?? 0) > 0;

  return (
    <div className="page page--review">
      {session.isDemo ? <div className="demo-ribbon" role="status"><Icon name="spark" size={17} /><span><strong>Synthetic demo.</strong> Demo records are for rehearsal only and must not be used for real decisions.</span></div> : null}
      <header className="page-head review-head">
        <div>
          <button type="button" className="link-btn" onClick={() => navigate(`/session/${encodeURIComponent(session.id)}`)}><Icon name="back" size={16} /> Back to workbench</button>
          <span className="kicker">Review, finalise &amp; export</span>
          <h1 className="display display--sm">{session.title}</h1>
          <p className="lede lede--tight">{session.rubric.title} · rubric revision {session.rubric.revision} · {session.mode === "pair" ? "paired" : "individual"} session</p>
        </div>
        <div className="review-head__status">
          <span className={cx("tag", session.status === "open" ? "tag--open" : session.status === "closed" ? "tag--closed" : "tag--correction")}>{session.status === "open" ? "Open" : session.status === "closed" ? "Closed" : "Open for correction"}</span>
          <span className="muted">Updated {formatDateTime(session.updatedAt)}</span>
        </div>
      </header>

      {error ? <ErrorList errors={[error]} /> : null}

      <section className="review-stats" aria-label="Session totals">
        <div><strong>{counts?.total ?? 0}</strong><span>Candidates</span></div>
        <div><strong>{counts?.finalised ?? 0}</strong><span>Finalised</span></div>
        <div><strong>{counts?.ready ?? 0}</strong><span>Ready to finalise</span></div>
        <div><strong>{(counts?.in_progress ?? 0) + (counts?.unassessed ?? 0)}</strong><span>Unresolved</span></div>
        <div><strong>{counts?.pendingAmendments ?? 0}</strong><span>Amendments open</span></div>
        <div><strong>{counts?.historicalVoids ?? 0}</strong><span>Historical voids</span></div>
      </section>

      <section className="panel review-panel" aria-labelledby="candidates-title">
        <div className="panel__head">
          <div><h2 id="candidates-title">Candidates</h2><p className="muted">Finalise, correct or release each candidate deliberately. One candidate’s record never changes another’s.</p></div>
          <div className="panel__actions">
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => openDialog({ kind: "add" })} disabled={session.status === "closed" || busy}><Icon name="plus" size={16} /> Add candidates</button>
            {session.status === "closed"
              ? <button type="button" className="btn btn--primary btn--sm" onClick={() => openDialog({ kind: "reopen" })} disabled={busy}>Reopen for correction</button>
              : <button type="button" className="btn btn--primary btn--sm" onClick={() => openDialog({ kind: "close" })} disabled={busy}><Icon name="clipboard" size={16} /> Close session</button>}
          </div>
        </div>
        <div className="table-scroll">
          <table className="review-table">
            <thead><tr><th scope="col">Candidate</th><th scope="col">Status</th><th scope="col">Current final</th><th scope="col">Actions</th></tr></thead>
            <tbody>
              {ordered.map((p) => {
                const record = session.records[p.id];
                const status = candidateStatus(record, session.rubric);
                const final = record ? currentFinal(record) : undefined;
                const pending = record?.pendingAmendment;
                const removable = session.status !== "closed" && !session.turns.some((t) => t.participants.length > 0 && (Object.values(session.records).some((r) => r.finals.length > 0 || r.voids.length > 0 || r.pendingAmendment || (r.draft && Object.values(r.draft.marks).some((m) => m.state === "scored"))))) && !record?.draft;
                return (
                  <tr key={p.id}>
                    <td><strong>{p.ref}</strong><span className="cell-sub">{p.displayLabel}</span></td>
                    <td><StatusBadge status={status} pendingAmendment={Boolean(pending)} />{record?.nonGraded ? <span className="cell-sub">Reason: {record.nonGraded.reason}</span> : null}{pending ? <span className="cell-sub">Reason: {pending.reason}</span> : null}</td>
                    <td>
                      {final ? <><strong>{formatBps(final.result.displayBps)}</strong><span className="cell-sub">Rev {final.revision} · {formatDateTime(final.finalisedAt)}</span>{final.reason ? <span className="cell-sub">Reason: {final.reason}</span> : null}</> : <span className="muted">No current final</span>}
                      {(record?.voids.length ?? 0) > 0 ? <span className="cell-sub">{record!.voids.length} voided revision{record!.voids.length === 1 ? "" : "s"} kept in history</span> : null}
                      {!final && record?.draft ? <span className="cell-sub">{Object.values(record.draft.marks).filter((m) => m.state === "scored").length} of {session.rubric.criteria.length} criteria recorded</span> : null}
                    </td>
                    <td>
                      <div className="row-actions">
                        {session.status === "closed" ? <span className="muted">Reopen to make corrections</span> : (
                          <>
                            <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigate(`/session/${encodeURIComponent(session.id)}`)}>Open sheet</button>
                            {status === "ready" && !pending ? <button type="button" className="btn btn--primary btn--sm" onClick={() => openDialog({ kind: "finalise", participantId: p.id })} disabled={busy}>Finalise</button> : null}
                            {final && !pending ? <button type="button" className="btn btn--ghost btn--sm" onClick={() => openDialog({ kind: "beginAmendment", participantId: p.id })} disabled={busy}>Amend</button> : null}
                            {pending ? <>
                              <button type="button" className="btn btn--primary btn--sm" onClick={() => navigate(`/session/${encodeURIComponent(session.id)}`)}>Continue amendment</button>
                              <button type="button" className="btn btn--ghost btn--sm" onClick={() => openDialog({ kind: "commitAmendment", participantId: p.id })} disabled={busy}>Commit</button>
                              <button type="button" className="btn btn--quiet btn--sm" onClick={() => openDialog({ kind: "cancelAmendment", participantId: p.id })} disabled={busy}>Cancel</button>
                            </> : null}
                            {final && !pending ? <button type="button" className="btn btn--quiet btn--sm" onClick={() => openDialog({ kind: "void", participantId: p.id })} disabled={busy}>Void final</button> : null}
                            {!final && !pending && !record?.nonGraded ? <>
                              <button type="button" className="btn btn--quiet btn--sm" onClick={() => openDialog({ kind: "nonGraded", participantId: p.id, state: "absent" })} disabled={busy}>Absent</button>
                              <button type="button" className="btn btn--quiet btn--sm" onClick={() => openDialog({ kind: "nonGraded", participantId: p.id, state: "excused" })} disabled={busy}>Excused</button>
                            </> : null}
                            {!final && !pending && record?.nonGraded ? <button type="button" className="btn btn--ghost btn--sm" onClick={() => openDialog({ kind: "correctStatus", participantId: p.id })} disabled={busy}>Correct status</button> : null}
                            {removable ? <button type="button" className="btn btn--quiet btn--sm" onClick={() => openDialog({ kind: "remove", participantId: p.id })} disabled={busy}>Remove</button> : null}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel review-panel" aria-labelledby="export-title">
        <div className="panel__head"><div><h2 id="export-title">Exports</h2><p className="muted">Files are generated on this device. Nothing is uploaded.</p></div></div>
        <div className="export-grid">
          <div className="export-card">
            <h3>Class results CSV</h3>
            <p>One row per candidate, with final marks and exact totals. Cells that could be read as spreadsheet formulas are neutralised.</p>
            <label className="check"><input type="checkbox" checked={csvLabels} onChange={(e) => setCsvLabels(e.target.checked)} /><span>Include display labels (names)</span></label>
            <label className="check"><input type="checkbox" checked={includeDrafts} onChange={(e) => setIncludeDrafts(e.target.checked)} /><span>Include separately labelled draft marks for unfinalised records</span></label>
            <button type="button" className="btn btn--primary btn--sm" onClick={() => void exportCsv()}><Icon name="download" size={16} /> Export class CSV</button>
          </div>
          <div className="export-card">
            <h3>Student feedback reports</h3>
            <p>Only currently finalised, unvoided records can be exported. Reports never include private notes, partner information or the class table.</p>
            <label className="check"><input type="checkbox" checked={includeLabel} onChange={(e) => setIncludeLabel(e.target.checked)} /><span>Include display label alongside candidate reference</span></label>
            <label className="check"><input type="checkbox" checked={includeDescriptions} onChange={(e) => setIncludeDescriptions(e.target.checked)} /><span>Include criterion descriptions</span></label>
            <div className="report-list">
              {ordered.map((p) => {
                const r = session.records[p.id];
                const eligible = Boolean(r && currentFinal(r) && candidateStatus(r, session.rubric) === "finalised" && !r.pendingAmendment);
                return <button key={p.id} type="button" className="btn btn--ghost btn--sm" disabled={!eligible} onClick={() => exportReport(p.id)} title={eligible ? "Download standalone HTML report" : "Available only for the current, committed final"}><Icon name="download" size={15} /> {p.ref} report</button>;
              })}
            </div>
          </div>
          <div className="export-card">
            <h3>Rubric &amp; blank sheet</h3>
            <p>The frozen rubric for this session cannot change here. Download a printable blank mark sheet, or revise the rubric in the library for future sessions.</p>
            <button type="button" className="btn btn--ghost btn--sm" onClick={exportRubric}><Icon name="download" size={16} /> Blank mark sheet HTML</button>
            <button type="button" className="btn btn--quiet btn--sm" onClick={() => navigate(`/rubrics/new?from=${encodeURIComponent(session.rubric.id)}`)}>Revise for a future session</button>
          </div>
        </div>
      </section>

      <section className="panel review-panel" aria-labelledby="audit-title">
        <div className="panel__head">
          <div><h2 id="audit-title">Audit history</h2><p className="muted">{audit.length} event{audit.length === 1 ? "" : "s"} for this session, oldest first. History is append-only during normal use.</p></div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setShowAudit((v) => !v)} aria-expanded={showAudit}>{showAudit ? "Hide history" : "Show history"}</button>
        </div>
        {showAudit ? (
          <ol className="audit-list">
            {audit.map((event) => (
              <li key={event.id}>
                <span className="audit-list__seq">#{event.sequence}</span>
                <div><strong>{event.type.replace(/_/g, " ")}</strong>{event.participantId ? <span> · {participantOf(event.participantId)?.ref ?? "candidate"}</span> : null}<span className="cell-sub">{formatDateTime(event.at)}{event.reason ? ` · Reason: ${event.reason}` : ""}</span></div>
              </li>
            ))}
          </ol>
        ) : null}
      </section>

      {dialog ? (
        <Modal
          title={
            dialog.kind === "finalise" ? `Finalise ${target?.ref ?? "candidate"}?`
              : dialog.kind === "beginAmendment" ? `Start a reasoned amendment for ${target?.ref}?`
              : dialog.kind === "cancelAmendment" ? "Cancel this amendment?"
              : dialog.kind === "commitAmendment" ? `Commit amendment for ${target?.ref}?`
              : dialog.kind === "void" ? `Void the current final for ${target?.ref}?`
              : dialog.kind === "nonGraded" ? `Mark ${target?.ref} as ${dialog.state}?`
              : dialog.kind === "correctStatus" ? `Correct the status for ${target?.ref}?`
              : dialog.kind === "add" ? "Add candidates"
              : dialog.kind === "remove" ? `Remove ${target?.ref} from the roster?`
              : dialog.kind === "close" ? "Close this session?"
              : "Reopen for correction?"
          }
          onClose={() => { if (!busy) setDialog(null); }}
          tone={dialog.kind === "void" || dialog.kind === "remove" || dialog.kind === "close" ? "danger" : "default"}
          footer={<><button type="button" className="btn btn--quiet" onClick={() => setDialog(null)} disabled={busy}>Cancel</button><button type="button" className="btn btn--primary" onClick={() => void confirmDialog()} disabled={busy || (dialog.kind === "finalise" && !ackIncomplete) || (dialog.kind === "close" && closeNeedsAck && !ackIncomplete)}>{busy ? "Saving…" : (
            dialog.kind === "finalise" ? "Finalise and lock"
              : dialog.kind === "beginAmendment" ? "Start amendment"
              : dialog.kind === "cancelAmendment" ? "Discard proposed changes"
              : dialog.kind === "commitAmendment" ? "Commit new final revision"
              : dialog.kind === "void" ? "Void final with reason"
              : dialog.kind === "nonGraded" ? `Mark ${dialog.state}`
              : dialog.kind === "correctStatus" ? "Correct to not started"
              : dialog.kind === "add" ? "Add to roster"
              : dialog.kind === "remove" ? "Remove candidate"
              : dialog.kind === "close" ? "Close session"
              : "Reopen session"
          )}</button></>}
        >
          <ErrorList errors={error ? [error] : []} />
          {dialog.kind === "finalise" && targetRecord ? (() => {
            const marks = targetRecord.draft?.marks ?? {};
            return <><p><strong>{target?.displayLabel}</strong> · {target?.ref}. Finalising locks this record. Later changes need a reasoned amendment.</p><ul className="confirm-list">{session.rubric.criteria.map((c) => { const m = marks[c.id]; return <li key={c.id}><span>{c.title}</span><strong>{m && m.state === "scored" ? ticksToPointsString(m.ticks) : "—"} / {ticksToPointsString(c.maxTicks)}</strong></li>; })}</ul><label className="check check--ack"><input type="checkbox" checked={ackIncomplete} onChange={(e) => setAckIncomplete(e.target.checked)} /><span>I confirm these marks reflect observed evidence and are my professional judgement.</span></label></>;
          })() : null}
          {dialog.kind === "beginAmendment" ? <><p>The current final stays in force while you prepare a proposed revision in the workbench. You must give a reason; it will be stored with the new revision.</p><label className="field"><span>Reason for amendment</span><textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Re-checked criterion 2 against the recorded evidence" autoFocus /></label></> : null}
          {dialog.kind === "cancelAmendment" ? <p>This discards the proposed changes. The current final record stays unchanged. The cancellation is written to the audit history.</p> : null}
          {dialog.kind === "commitAmendment" ? (() => {
            const pending = targetRecord?.pendingAmendment;
            const done = pending ? session.rubric.criteria.every((c) => pending.draft.marks[c.id]?.state === "scored") : false;
            return <><p>This replaces the current final with a new revision for <strong>{target?.ref}</strong>. The previous final remains in history. Reason: “{pending?.reason}”.</p>{!done ? <div className="notice notice--warn">Every criterion needs a recorded mark before the amendment can be committed. Continue the amendment in the workbench first.</div> : <p className="muted">All criteria are recorded.</p>}</>;
          })() : null}
          {dialog.kind === "void" ? <><p>The current final is marked void and never appears in reports or final CSV columns. The final and this reason stay in history. This cannot be undone.</p><label className="field"><span>Void reason</span><textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this final being voided?" autoFocus /></label><label className="field"><span>Return the record to</span><select value={voidTarget} onChange={(e) => setVoidTarget(e.target.value as typeof voidTarget)}><option value="unassessed">Not started (no mark or status)</option><option value="absent">Absent</option><option value="excused">Excused</option></select></label>{voidTarget !== "unassessed" ? <label className="field"><span>Status reason (optional — defaults to void reason)</span><input maxLength={500} value={statusReason} onChange={(e) => setStatusReason(e.target.value)} /></label> : null}</> : null}
          {dialog.kind === "nonGraded" ? <><p>No score is calculated for an absent or excused candidate. Any draft, including marks and notes, is discarded. {targetRecord?.pendingAmendment ? "Cancel or commit the pending amendment first." : ""}</p><label className="field"><span>Status reason</span><textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Record the factual reason or approved arrangement" autoFocus /></label>{targetRecord?.draft ? <label className="field"><span>Reason for discarding the existing draft</span><input maxLength={500} value={discardReason} onChange={(e) => setDiscardReason(e.target.value)} placeholder="Defaults to the status reason if left blank" /></label> : null}</> : null}
          {dialog.kind === "correctStatus" ? <><p>This removes the absent/excused status and returns <strong>{target?.ref}</strong> to not started. The correction reason is stored in history.</p><label className="field"><span>Correction reason</span><textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus /></label></> : null}
          {dialog.kind === "add" ? <><p>Enter one display label per line. References are generated safely as C001, C002 and so on; duplicates are rejected. New candidates start as not started.</p><label className="field"><span>Candidate labels</span><textarea rows={6} maxLength={40000} value={rosterText} onChange={(e) => setRosterText(e.target.value)} /></label><p className="hint">To assign your own references, use strict CSV when creating a new session.</p></> : null}
          {dialog.kind === "remove" ? <p>Removing a candidate is possible only before any mark has been recorded anywhere in this session. The audit log records the removal.</p> : null}
          {dialog.kind === "close" ? <><p>Closing makes the session read-only until it is reopened for correction. It does not fill, change or finalise any record.</p>{closeNeedsAck ? <><div className="notice notice--warn">{unresolved} candidate{unresolved === 1 ? " is" : "s are"} not finalised, absent or excused, and {counts?.pendingAmendments ?? 0} amendment{(counts?.pendingAmendments ?? 0) === 1 ? " is" : "s are"} pending. Missing marks are not treated as zero.</div><label className="check check--ack"><input type="checkbox" checked={ackIncomplete} onChange={(e) => setAckIncomplete(e.target.checked)} /><span>I acknowledge this session is incomplete and want to close it without filling missing records.</span></label></> : <p className="muted">Every candidate is finalised, absent or excused and no amendments are pending.</p>}</> : null}
          {dialog.kind === "reopen" ? <p>The session reopens in correction mode. You can then amend, void or re-enter records with the usual reasons. Nothing changes until you make a specific correction.</p> : null}
        </Modal>
      ) : null}
    </div>
  );
}
