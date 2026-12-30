import { useMemo, useState } from "react";
import syntheticRoster from "../content/synthetic-roster.json";
import { randomId } from "../domain/ids";
import { previewRoster, type RosterInputMode, type RosterPreview } from "../domain/roster";
import { formatBps, ticksToPointsString } from "../domain/score";
import type { RubricRevision } from "../domain/types";
import { useApp } from "../ui/AppContext";
import { EmptyState, ErrorList, Modal, cx, formatDateOnly } from "../ui/common";
import { Icon } from "../ui/Icon";

type TimerChoice = "none" | "up" | "down";

export function SetupPage({ query }: { query: URLSearchParams }) {
  const { repo, rubrics, refresh, navigate, notify } = useApp();
  const active = useMemo(() => rubrics.filter((r) => !r.archived), [rubrics]);
  const requested = query.get("rubric");
  const initialRubric = active.find((r) => r.id === requested) ?? active[0];
  const [rubricId, setRubricId] = useState(initialRubric?.id ?? "");
  const rubric: RubricRevision | undefined = active.find((r) => r.id === rubricId) ?? initialRubric;

  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<"individual" | "pair">("pair");
  const [taskLabel, setTaskLabel] = useState("");
  const [timerChoice, setTimerChoice] = useState<TimerChoice>("none");
  const [timerMinutes, setTimerMinutes] = useState("4");
  const [rosterMode, setRosterMode] = useState<RosterInputMode>("csv");
  const [rosterText, setRosterText] = useState("");
  const [legacyHeaders, setLegacyHeaders] = useState(false);
  const [preview, setPreview] = useState<RosterPreview | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  function invalidateRoster() {
    setPreview(null);
  }

  function runPreview() {
    const result = previewRoster(rosterText, { mode: rosterMode, legacyHeaders });
    setPreview(result);
    if (!result.valid) setErrors([`Roster preview found ${result.errors.length} problem${result.errors.length === 1 ? "" : "s"}.`]);
    else setErrors([]);
  }

  function fillSynthetic() {
    setRosterMode("csv");
    setRosterText("ref,display_label\n" + (syntheticRoster as Array<{ ref: string; displayLabel: string }>).map((p) => `${p.ref},${p.displayLabel}`).join("\n") + "\n");
    setPreview(null);
    setErrors([]);
  }

  function validateBeforeConfirm(): string[] {
    const problems: string[] = [];
    if (!rubric) problems.push("Choose an active rubric revision.");
    if (!title.trim()) problems.push("Give this session a title so you can recognise it later.");
    if (!preview || !preview.valid) problems.push("Preview a valid roster before starting the session.");
    if (rubric?.review === "draft_review_pending" && !acknowledged) problems.push("Acknowledge that this rubric is a draft pending teacher review.");
    if (timerChoice === "down") {
      const minutes = Number(timerMinutes);
      if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 24 * 60) problems.push("Countdown length must be greater than 0 and no more than 1,440 minutes.");
    }
    return problems;
  }

  function openConfirm() {
    const problems = validateBeforeConfirm();
    setErrors(problems);
    if (problems.length === 0) setConfirmOpen(true);
  }

  async function create() {
    if (!rubric || !preview) return;
    setCreating(true);
    try {
      const minutes = Number(timerMinutes);
      const created = await repo.createSession({
        id: randomId("ses"), title: title.trim(), mode, rubric,
        ...(taskLabel.trim() ? { taskLabel: taskLabel.trim() } : {}),
        participants: preview.participants,
        starterAcknowledged: rubric.review === "draft_review_pending" ? acknowledged : false,
        timer: timerChoice === "none" ? null : timerChoice === "up" ? { mode: "up" } : { mode: "down", durationMs: Math.round(minutes * 60_000) },
        at: new Date().toISOString(),
      });
      setConfirmOpen(false);
      await refresh();
      notify("Session created. The rubric is now frozen for this session.", "success");
      navigate(`/session/${encodeURIComponent(created.session.id)}`);
    } catch (error) {
      setConfirmOpen(false);
      const message = error instanceof Error ? error.message : "The session could not be created.";
      setErrors([message]);
      notify(message, "error");
    } finally {
      setCreating(false);
    }
  }

  if (active.length === 0) {
    return (
      <div className="page">
        <EmptyState title="No active rubric is available" action={<button type="button" className="btn btn--primary" onClick={() => navigate("/library")}>Open the rubric library</button>}>
          A session needs one active rubric revision. Create one or restore an archived revision first.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="page page--setup">
      <header className="page-head">
        <div>
          <button type="button" className="link-btn" onClick={() => navigate("/library")}><Icon name="back" size={16} /> Rubric library</button>
          <h1 className="display display--sm">Set up a live session</h1>
          <p className="lede lede--tight">Choose the sheet, name the session and preview the roster. When you start, Cadence freezes a copy of the rubric for this session so later revisions cannot change it.</p>
        </div>
      </header>

      <ErrorList errors={errors} />

      <div className="setup-grid">
        <div className="setup-main">
          <section className="form-section" aria-labelledby="basics-heading">
            <div className="form-section__head"><h2 id="basics-heading">Session basics</h2></div>
            <label className="field"><span>Rubric revision</span>
              <select value={rubricId || initialRubric?.id || ""} onChange={(e) => { setRubricId(e.target.value); setAcknowledged(false); }}>
                {active.map((r) => <option key={r.id} value={r.id}>{r.title} · rev {r.revision} · {r.mode === "weighted" ? "weighted" : "points"}{r.review === "draft_review_pending" ? " · draft" : ""}</option>)}
              </select>
            </label>
            {rubric ? (
              <div className="picked-rubric">
                <div className="picked-rubric__head">
                  <span className={cx("tag", rubric.review === "teacher_reviewed" ? "tag--teal" : "tag--amber")}>{rubric.review === "teacher_reviewed" ? "Teacher-reviewed" : "Draft — review pending"}</span>
                  <span className="tag">{rubric.criteria.length} criteria</span>
                  <span className="tag">{rubric.mode === "weighted" ? "Weighted total" : "Points total"}</span>
                  <span className="tag">Created {formatDateOnly(rubric.createdAt)}</span>
                </div>
                <p>{rubric.objective}</p>
                <ul className="criteria-chips">
                  {rubric.criteria.map((c) => <li key={c.id}><strong>{c.title}</strong> /{ticksToPointsString(c.maxTicks)}{rubric.mode === "weighted" ? ` · ${formatBps(c.weightBps ?? 0)}` : ""}</li>)}
                </ul>
                <p className="hint">Provenance: {rubric.provenance}</p>
              </div>
            ) : null}
            {rubric?.review === "draft_review_pending" ? (
              <label className="check check--ack">
                <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
                <span><strong>I understand this is a draft pending review.</strong> I will check its criteria, descriptors, age appropriateness and accessibility before using it for real assessment decisions, and I record this acknowledgement in the session history.</span>
              </label>
            ) : null}
            <div className="field-grid field-grid--2">
              <label className="field"><span>Session title</span><input value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Year 8 paired conversation, Tuesday group" /></label>
              <label className="field"><span>Task label (optional)</span><input value={taskLabel} maxLength={150} onChange={(e) => setTaskLabel(e.target.value)} placeholder="e.g. Discuss the best solution" /></label>
            </div>
            <fieldset className="fieldset">
              <legend>How will you listen?</legend>
              <div className="mode-choice mode-choice--compact" role="radiogroup" aria-label="Session mode">
                <button type="button" role="radio" aria-checked={mode === "pair"} className={cx("mode-option", mode === "pair" && "is-active")} onClick={() => setMode("pair")}><strong>Paired or small-group turn</strong><span>Two independent candidate panels, meeting at a shared task. You may also start a one-candidate turn.</span></button>
                <button type="button" role="radio" aria-checked={mode === "individual"} className={cx("mode-option", mode === "individual" && "is-active")} onClick={() => setMode("individual")}><strong>Individual turn</strong><span>One candidate at a time, for presentations, reading aloud or demonstration tasks.</span></button>
              </div>
            </fieldset>
            <fieldset className="fieldset">
              <legend>Optional timer</legend>
              <div className="timer-choice">
                {(["none", "up", "down"] as const).map((choice) => (
                  <label key={choice} className={cx("radio-pill", timerChoice === choice && "is-active")}>
                    <input type="radio" name="timer-choice" checked={timerChoice === choice} onChange={() => setTimerChoice(choice)} />
                    <span>{choice === "none" ? "No timer" : choice === "up" ? "Count up" : "Count down"}</span>
                  </label>
                ))}
                {timerChoice === "down" ? (
                  <label className="inline-field"><span>Minutes</span><input type="number" min={1} max={1440} step={1} value={timerMinutes} onChange={(e) => setTimerMinutes(e.target.value)} /></label>
                ) : null}
              </div>
              <p className="hint">The timer is a convenience only. Reaching zero never finalises, locks, penalises or alters a mark.</p>
            </fieldset>
          </section>

          <section className="form-section" aria-labelledby="roster-heading">
            <div className="form-section__head"><h2 id="roster-heading">Roster</h2><p>References only are needed. Avoid adding email addresses, dates of birth or other identifying details. Use an anonymous reference and a display label your school permits.</p></div>
            <div className="roster-tabs" role="tablist" aria-label="Roster input format">
              <button type="button" role="tab" aria-selected={rosterMode === "csv"} className={cx("roster-tab", rosterMode === "csv" && "is-active")} onClick={() => { setRosterMode("csv"); invalidateRoster(); }}>CSV with header</button>
              <button type="button" role="tab" aria-selected={rosterMode === "list"} className={cx("roster-tab", rosterMode === "list" && "is-active")} onClick={() => { setRosterMode("list"); invalidateRoster(); }}>One label per line</button>
            </div>
            <p className="hint">
              {rosterMode === "csv" ? "Header must be exactly ref,display_label. Leave ref blank to generate C001-style anonymous references. Quote labels that contain commas or quotes." : "Each non-empty line becomes one candidate with a generated reference. Commas and quotes are rejected in this mode."}
            </p>
            <label className="field"><span>Roster text</span>
              <textarea
                className="roster-input" rows={8} spellCheck={false} value={rosterText}
                onChange={(e) => { setRosterText(e.target.value); invalidateRoster(); }}
                placeholder={rosterMode === "csv" ? "ref,display_label\nC001,\"Smith, Alex\"\nC002,李华" : "Learner label one\nLearner label two"}
              />
            </label>
            {rosterMode === "csv" ? (
              <label className="check">
                <input type="checkbox" checked={legacyHeaders} onChange={(e) => { setLegacyHeaders(e.target.checked); invalidateRoster(); }} />
                <span>Accept the older header <code>reference,name</code> for this import</span>
              </label>
            ) : null}
            <div className="row-actions">
              <button type="button" className="btn btn--primary" onClick={runPreview} disabled={!rosterText.trim()}><Icon name="search" size={17} /> Preview roster</button>
              <button type="button" className="btn btn--ghost" onClick={fillSynthetic}><Icon name="spark" size={17} /> Fill with synthetic roster</button>
              <span className="hint">Synthetic candidates are for rehearsal. Use the demo on Home if you do not want the session counted alongside real ones.</span>
            </div>

            {preview ? (
              <div className="roster-preview" aria-live="polite">
                <div className="roster-preview__head">
                  <h3>{preview.valid ? `${preview.participants.length} candidates ready` : "Roster needs attention"}</h3>
                  <span className="tag">{preview.errors.length} errors · {preview.warnings.length} warnings</span>
                </div>
                {preview.errors.length > 0 ? <ErrorList errors={preview.errors} /> : null}
                {preview.warnings.length > 0 ? (
                  <div className="notice notice--warn"><strong>Plain-text warnings</strong><ul>{preview.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>
                ) : null}
                {preview.rows.length > 0 ? (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead><tr><th scope="col">Line</th><th scope="col">Reference</th><th scope="col">Display label</th><th scope="col">Source</th></tr></thead>
                      <tbody>
                        {preview.rows.map((row) => (
                          <tr key={`${row.line}-${row.ref}`}><td>{row.line}</td><td className="mono">{row.ref}</td><td>{row.displayLabel}</td><td>{row.generatedRef ? "Generated reference" : "Supplied"}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>
        </div>

        <aside className="setup-aside">
          <div className="aside-card">
            <h2>Ready to start?</h2>
            <div className="aside-card__summary">
              <p><span>Rubric</span><strong>{rubric?.title ?? "—"}</strong></p>
              <p><span>Revision</span><strong>{rubric ? `${rubric.revision} · ${rubric.review === "teacher_reviewed" ? "reviewed" : "draft"}` : "—"}</strong></p>
              <p><span>Mode</span><strong>{mode === "pair" ? "Paired turns" : "Individual turns"}</strong></p>
              <p><span>Roster</span><strong>{preview?.valid ? `${preview.participants.length} candidates` : "Not previewed"}</strong></p>
              <p><span>Timer</span><strong>{timerChoice === "none" ? "None" : timerChoice === "up" ? "Count up" : `${timerMinutes || "0"} min countdown`}</strong></p>
            </div>
            <button type="button" className="btn btn--primary btn--lg btn--full" onClick={openConfirm}><Icon name="play" size={18} /> Review and start</button>
            <p className="hint">Starting creates an empty session. No marks are filled in automatically, and no candidate is treated as present or absent until you say so.</p>
          </div>
        </aside>
      </div>

      {confirmOpen && rubric && preview ? (
        <Modal title="Start this session?" onClose={() => { if (!creating) setConfirmOpen(false); }} footer={
          <>
            <button type="button" className="btn btn--quiet" onClick={() => setConfirmOpen(false)} disabled={creating}>Not yet</button>
            <button type="button" className="btn btn--primary" onClick={create} disabled={creating}><Icon name="play" size={17} /> {creating ? "Starting…" : "Start session"}</button>
          </>
        }>
          <p><strong>{title.trim()}</strong></p>
          <dl className="confirm-list">
            <div><dt>Rubric</dt><dd>{rubric.title} · revision {rubric.revision}</dd></div>
            <div><dt>Mode</dt><dd>{mode === "pair" ? "Paired or small-group turns" : "Individual turns"}</dd></div>
            <div><dt>Candidates</dt><dd>{preview.participants.length} · {preview.participants.slice(0, 3).map((p) => p.ref).join(", ")}{preview.participants.length > 3 ? "…" : ""}</dd></div>
            <div><dt>Rubric review</dt><dd>{rubric.review === "teacher_reviewed" ? "Teacher-reviewed" : "Draft acknowledged — review still needed"}</dd></div>
            <div><dt>Storage</dt><dd>Saved only in this browser on this device until you export a backup.</dd></div>
          </dl>
          <p className="notice notice--info">You can add or remove unassessed candidates later. Once the first mark is recorded, removal is blocked — use an explicit absent or excused status instead.</p>
        </Modal>
      ) : null}
    </div>
  );
}
