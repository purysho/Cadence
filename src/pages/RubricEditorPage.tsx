import { useMemo, useState } from "react";
import { randomId } from "../domain/ids";
import type { Anchor, Criterion, GradeBand, RubricRevision, ScoreMode, Snippet } from "../domain/types";
import { APP_VERSION, SCORE_POLICY } from "../domain/types";
import { validateRubric } from "../domain/validate";
import { useApp } from "../ui/AppContext";
import { ErrorList, cx } from "../ui/common";
import { Icon } from "../ui/Icon";

type EditorAnchor = { key: string; minPoints: string; maxPoints: string; label: string; descriptor: string };
type EditorSnippet = { key: string; id?: string; text: string };
type EditorCriterion = {
  key: string; id: string; title: string; description: string; maxPoints: string; step: "4" | "2" | "1"; weightPct: string;
  anchors: EditorAnchor[]; snippets: EditorSnippet[];
};
type EditorBand = { key: string; id: string; minPct: string; label: string; description: string };

type FormState = {
  title: string; subject: string; audience: string; objective: string; provenance: string;
  mode: ScoreMode; criteria: EditorCriterion[]; bands: EditorBand[]; reviewed: boolean;
};

function pointsValue(ticks: number): string {
  const whole = Math.floor(ticks / 4);
  const rem = ticks % 4;
  return rem === 0 ? String(whole) : `${whole}.${String(rem * 25).padStart(2, "0")}`;
}

function parseBps(text: string): number {
  const trimmed = text.trim();
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(trimmed)) return Number.NaN;
  const [whole = "0", frac = ""] = trimmed.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

function parseQuarterPoints(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole = "0", frac = ""] = trimmed.split(".");
  const ticks = Number(whole) * 4 + Number(frac.padEnd(2, "0")) / 25;
  return Number.isInteger(ticks) ? ticks : null;
}

function fromRubric(base: RubricRevision | undefined, variant: "blank" | "revise" | "duplicate"): FormState {
  if (!base) {
    return {
      title: "", subject: "", audience: "", objective: "", provenance: "Original rubric created in Cadence by the teacher. Not derived from an external examination board.",
      mode: "points",
      criteria: [{ key: randomId("crow"), id: "criterion_1", title: "", description: "", maxPoints: "10", step: "4", weightPct: "100", anchors: [], snippets: [] }],
      bands: [], reviewed: false,
    };
  }
  return {
    title: variant === "duplicate" ? `${base.title} (adapted)` : base.title,
    subject: base.subject,
    audience: base.audience,
    objective: base.objective,
    provenance: variant === "duplicate" ? `Adapted in Cadence from “${base.title}” revision ${base.revision} (${base.logicalId}). Confirm that adaptation is permitted and record changes in the objective.` : base.provenance,
    mode: base.mode,
    criteria: base.criteria.map((c) => ({
      key: randomId("crow"), id: c.id, title: c.title, description: c.description, maxPoints: pointsValue(c.maxTicks), step: String(c.stepTicks) as "4" | "2" | "1",
      weightPct: c.weightBps !== undefined ? (c.weightBps / 100).toFixed(2).replace(/\.?0+$/, "") : base.mode === "weighted" ? "" : "100",
      anchors: c.anchors.map((a) => ({ key: randomId("arow"), minPoints: pointsValue(a.minTicks), maxPoints: pointsValue(a.maxTicks), label: a.label, descriptor: a.descriptor })),
      snippets: c.snippets.map((s) => ({ key: randomId("srow"), id: s.id, text: s.text })),
    })),
    bands: base.bands.map((b) => ({ key: randomId("brow"), id: b.id, minPct: (b.minBps / 100).toFixed(2).replace(/\.?0+$/, ""), label: b.label, description: b.description ?? "" })),
    reviewed: false,
  };
}

export function RubricEditorPage({ query }: { query: URLSearchParams }) {
  const { repo, rubrics, refresh, navigate, notify } = useApp();
  const fromId = query.get("from");
  const duplicateId = query.get("duplicate");
  const base = rubrics.find((r) => r.id === (fromId ?? duplicateId));
  const variant: "blank" | "revise" | "duplicate" = fromId ? "revise" : duplicateId ? "duplicate" : "blank";
  const [form, setForm] = useState<FormState>(() => fromRubric(base, variant));
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const identity = useMemo(() => {
    if (variant === "revise" && base) {
      const latest = rubrics.filter((r) => r.logicalId === base.logicalId).reduce((max, r) => Math.max(max, r.revision), 0);
      const revision = latest + 1;
      return { logicalId: base.logicalId, revision, id: `${base.logicalId}_v${revision}` };
    }
    const logicalId = randomId("rub").replace("_", "-");
    return { logicalId, revision: 1, id: `${logicalId}_v1` };
  }, [base, rubrics, variant]);

  const weightSum = form.criteria.reduce((sum, c) => sum + (Number.isFinite(parseBps(c.weightPct)) ? parseBps(c.weightPct) : 0), 0);

  function patch(patchValue: Partial<FormState>) {
    setForm((current) => ({ ...current, ...patchValue }));
  }
  function patchCriterion(key: string, patchValue: Partial<EditorCriterion>) {
    setForm((current) => ({ ...current, criteria: current.criteria.map((c) => (c.key === key ? { ...c, ...patchValue } : c)) }));
  }
  function addCriterion() {
    setForm((current) => {
      if (current.criteria.length >= 12) return current;
      const nextIndex = current.criteria.length + 1;
      let id = `criterion_${nextIndex}`;
      let suffix = nextIndex;
      while (current.criteria.some((c) => c.id === id)) { suffix += 1; id = `criterion_${suffix}`; }
      return { ...current, criteria: [...current.criteria, { key: randomId("crow"), id, title: "", description: "", maxPoints: "10", step: "4", weightPct: current.mode === "weighted" ? "" : "100", anchors: [], snippets: [] }] };
    });
  }
  function removeCriterion(key: string) {
    setForm((current) => current.criteria.length <= 1 ? current : { ...current, criteria: current.criteria.filter((c) => c.key !== key) });
  }
  function addAnchor(criterionKey: string) {
    setForm((current) => ({ ...current, criteria: current.criteria.map((c) => c.key === criterionKey ? { ...c, anchors: [...c.anchors, { key: randomId("arow"), minPoints: "0", maxPoints: "1", label: "", descriptor: "" }] } : c) }));
  }
  function patchAnchor(criterionKey: string, anchorKey: string, patchValue: Partial<EditorAnchor>) {
    setForm((current) => ({ ...current, criteria: current.criteria.map((c) => c.key === criterionKey ? { ...c, anchors: c.anchors.map((a) => a.key === anchorKey ? { ...a, ...patchValue } : a) } : c) }));
  }
  function removeAnchor(criterionKey: string, anchorKey: string) {
    setForm((current) => ({ ...current, criteria: current.criteria.map((c) => c.key === criterionKey ? { ...c, anchors: c.anchors.filter((a) => a.key !== anchorKey) } : c) }));
  }
  function addSnippet(criterionKey: string) {
    setForm((current) => ({ ...current, criteria: current.criteria.map((c) => c.key === criterionKey ? { ...c, snippets: [...c.snippets, { key: randomId("srow"), text: "" }] } : c) }));
  }
  function patchSnippet(criterionKey: string, snippetKey: string, text: string) {
    setForm((current) => ({ ...current, criteria: current.criteria.map((c) => c.key === criterionKey ? { ...c, snippets: c.snippets.map((s) => s.key === snippetKey ? { ...s, text } : s) } : c) }));
  }
  function removeSnippet(criterionKey: string, snippetKey: string) {
    setForm((current) => ({ ...current, criteria: current.criteria.map((c) => c.key === criterionKey ? { ...c, snippets: c.snippets.filter((s) => s.key !== snippetKey) } : c) }));
  }
  function patchBand(key: string, patchValue: Partial<EditorBand>) {
    setForm((current) => ({ ...current, bands: current.bands.map((b) => (b.key === key ? { ...b, ...patchValue } : b)) }));
  }
  function addBand() {
    setForm((current) => ({ ...current, bands: [...current.bands, { key: randomId("brow"), id: `band_${current.bands.length + 1}`, minPct: current.bands.length === 0 ? "0" : "", label: "", description: "" }] }));
  }
  function removeBand(key: string) {
    setForm((current) => ({ ...current, bands: current.bands.filter((b) => b.key !== key) }));
  }

  function buildCandidate(): { candidate: RubricRevision; errors: string[] } {
    const errors: string[] = [];
    const criteria: Criterion[] = form.criteria.map((c, index) => {
      const maxTicks = parseQuarterPoints(c.maxPoints);
      if (maxTicks === null || maxTicks % 4 !== 0) errors.push(`Criterion ${index + 1}: maximum must be a whole number of points from 1 to 100.`);
      const anchors: Anchor[] = [];
      c.anchors.forEach((a, ai) => {
        const minTicks = parseQuarterPoints(a.minPoints);
        const maxTicksA = parseQuarterPoints(a.maxPoints);
        if (minTicks === null || maxTicksA === null) errors.push(`Criterion ${index + 1}, anchor ${ai + 1}: enter marks in quarter-point steps, such as 0, 2.5 or 7.25.`);
        else anchors.push({ minTicks, maxTicks: maxTicksA, label: a.label.trim(), descriptor: a.descriptor.trim() });
      });
      const snippets: Snippet[] = [];
      c.snippets.forEach((s, si) => {
        if (s.text.trim()) snippets.push({ id: s.id ?? `snip_${randomId("x").slice(2, 10)}_${si + 1}`, text: s.text.trim() });
      });
      const weightBps = parseBps(c.weightPct);
      if (form.mode === "weighted" && (c.weightPct.trim() === "" || Number.isNaN(weightBps))) errors.push(`Criterion ${index + 1}: enter a weight such as 20 or 33.33.`);
      return {
        id: c.id.trim(), title: c.title.trim(), description: c.description.trim(),
        maxTicks: maxTicks ?? 0, stepTicks: Number(c.step) as 1 | 2 | 4,
        ...(form.mode === "weighted" ? { weightBps: Number.isFinite(weightBps) ? weightBps : 0 } : {}),
        anchors, snippets,
      };
    });
    const bands: GradeBand[] = [];
    form.bands.forEach((b, index) => {
      const minBps = parseBps(b.minPct);
      if (Number.isNaN(minBps)) errors.push(`Grade band ${index + 1}: enter a threshold such as 0 or 80.`);
      bands.push({ id: b.id, minBps: Number.isFinite(minBps) ? minBps : 0, label: b.label.trim(), ...(b.description.trim() ? { description: b.description.trim() } : {}) });
    });
    const now = new Date().toISOString();
    const candidate: RubricRevision = {
      id: identity.id, logicalId: identity.logicalId, revision: identity.revision,
      title: form.title.trim(), subject: form.subject.trim(), audience: form.audience.trim(), objective: form.objective.trim(),
      mode: form.mode, criteria, bands, policy: SCORE_POLICY,
      review: form.reviewed ? "teacher_reviewed" : "draft_review_pending",
      provenance: form.provenance.trim(),
      ...(form.reviewed ? { reviewedAt: now } : {}),
      createdAt: now,
    };
    return { candidate, errors };
  }

  async function save() {
    const built = buildCandidate();
    if (built.errors.length > 0) {
      setErrors(built.errors);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const validation = validateRubric(built.candidate);
    if (!validation.valid || !validation.rubric) {
      setErrors(validation.errors);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setErrors([]);
    setSaving(true);
    try {
      await repo.saveRubric(validation.rubric);
      await refresh();
      notify(`Saved “${validation.rubric.title}” as revision ${validation.rubric.revision} (${validation.rubric.review === "teacher_reviewed" ? "teacher-reviewed" : "draft, review pending"}).`, "success");
      navigate("/library");
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "The rubric could not be saved."]);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page page--editor">
      <header className="page-head">
        <div>
          <button type="button" className="link-btn" onClick={() => navigate("/library")}><Icon name="back" size={16} /> Rubric library</button>
          <h1 className="display display--sm">{variant === "blank" ? "Write a rubric" : variant === "duplicate" ? "Adapt this rubric" : "Create the next revision"}</h1>
          <p className="lede lede--tight">
            {variant === "revise" ? `This creates revision ${identity.revision} of ${identity.logicalId}. Revision ${base?.revision ?? ""} stays untouched, and existing sessions keep their frozen snapshot.` : "Saved revisions are immutable. Check the descriptors against your own subject, learners and accessibility arrangements."}
          </p>
        </div>
        <div className="editor-identity">
          <span className="tag">{identity.id}</span>
          <span className="tag">Revision {identity.revision}</span>
          <span className="tag">{SCORE_POLICY}</span>
        </div>
      </header>

      <ErrorList errors={errors} />

      <div className="editor-layout">
        <div className="editor-main">
          <section className="form-section" aria-labelledby="identity-heading">
            <div className="form-section__head"><h2 id="identity-heading">About this sheet</h2><p>Plain wording helps a colleague pick up the same sheet and reach a defensible judgement.</p></div>
            <div className="field-grid field-grid--2">
              <label className="field"><span>Title</span><input value={form.title} maxLength={200} onChange={(e) => patch({ title: e.target.value })} placeholder="e.g. Spoken explanation in science" /></label>
              <label className="field"><span>Subject or learning area</span><input value={form.subject} maxLength={100} onChange={(e) => patch({ subject: e.target.value })} placeholder="e.g. Key Stage 3 science" /></label>
              <label className="field"><span>Who is it for?</span><input value={form.audience} maxLength={100} onChange={(e) => patch({ audience: e.target.value })} placeholder="e.g. Teacher-selected classroom tasks" /></label>
              <label className="field"><span>Provenance and rights</span><input value={form.provenance} maxLength={1000} onChange={(e) => patch({ provenance: e.target.value })} placeholder="Where did this rubric come from?" /></label>
            </div>
            <label className="field"><span>Purpose and boundaries</span><textarea rows={3} maxLength={500} value={form.objective} onChange={(e) => patch({ objective: e.target.value })} placeholder="What should this rubric help you judge, and what must it not be used to claim?" /></label>
          </section>

          <section className="form-section" aria-labelledby="design-heading">
            <div className="form-section__head"><h2 id="design-heading">How the total is calculated</h2><p>Choose one policy for the whole sheet. Cadence never switches mode or rebalances weights automatically.</p></div>
            <div className="mode-choice" role="radiogroup" aria-label="Scoring mode">
              <button type="button" role="radio" aria-checked={form.mode === "points"} className={cx("mode-option", form.mode === "points" && "is-active")} onClick={() => patch({ mode: "points" })}>
                <strong>Points total</strong><span>Marks are added and divided by the total possible marks. A 10-mark criterion counts twice as much as a 5-mark one.</span>
              </button>
              <button type="button" role="radio" aria-checked={form.mode === "weighted"} className={cx("mode-option", form.mode === "weighted" && "is-active")} onClick={() => patch({ mode: "weighted" })}>
                <strong>Weighted total</strong><span>Each criterion contributes a fixed percentage. Weights must total exactly 100.00% — Cadence will not fix them for you.</span>
              </button>
            </div>
            {form.mode === "weighted" ? (
              <div className={cx("weight-meter", weightSum === 10000 && "is-ok")}>
                <span>Weights now total <strong>{(weightSum / 100).toFixed(2)}%</strong></span>
                <span>{weightSum === 10000 ? "Balanced exactly." : `${((10000 - weightSum) / 100).toFixed(2)}% ${weightSum < 10000 ? "unassigned" : "over"}.`}</span>
              </div>
            ) : null}
            <div className="criteria-editor">
              {form.criteria.map((c, index) => (
                <article key={c.key} className="criterion-editor">
                  <header className="criterion-editor__head">
                    <h3><span className="criterion-no">{index + 1}</span>{c.title.trim() || "Untitled criterion"}</h3>
                    <button type="button" className="icon-btn icon-btn--danger" onClick={() => removeCriterion(c.key)} disabled={form.criteria.length <= 1} aria-label={`Remove criterion ${index + 1}`}><Icon name="trash" size={18} /></button>
                  </header>
                  <div className="field-grid field-grid--2">
                    <label className="field"><span>Criterion title</span><input value={c.title} maxLength={100} onChange={(e) => patchCriterion(c.key, { title: e.target.value })} placeholder="What are you judging?" /></label>
                    <label className="field"><span>Stable ID (letters, numbers, underscores)</span><input value={c.id} maxLength={100} onChange={(e) => patchCriterion(c.key, { id: e.target.value })} className="mono" /></label>
                  </div>
                  <label className="field"><span>What counts as evidence</span><textarea rows={2} maxLength={500} value={c.description} onChange={(e) => patchCriterion(c.key, { description: e.target.value })} /></label>
                  <div className="field-grid field-grid--4">
                    <label className="field"><span>Maximum points</span><input type="number" min={1} max={100} step={1} value={c.maxPoints} onChange={(e) => patchCriterion(c.key, { maxPoints: e.target.value })} /></label>
                    <label className="field"><span>Smallest mark step</span>
                      <select value={c.step} onChange={(e) => patchCriterion(c.key, { step: e.target.value as "4" | "2" | "1" })}>
                        <option value="4">Whole point</option><option value="2">Half point</option><option value="1">Quarter point</option>
                      </select>
                    </label>
                    {form.mode === "weighted" ? <label className="field"><span>Weight (%)</span><input inputMode="decimal" value={c.weightPct} onChange={(e) => patchCriterion(c.key, { weightPct: e.target.value })} placeholder="20 or 33.33" /></label> : null}
                    <div className="field field--note"><span>Scoring policy</span><p>{form.mode === "points" ? "Contributes its earned marks out of its maximum." : "Fixed share of the weighted total."}</p></div>
                  </div>

                  <div className="subeditor">
                    <div className="subeditor__head"><h4>Mark anchors</h4><button type="button" className="link-btn" onClick={() => addAnchor(c.key)} disabled={c.anchors.length >= 12}><Icon name="plus" size={15} /> Add anchor</button></div>
                    <p className="hint">Optional shared descriptions of what a mark range sounds or looks like. Ranges cannot overlap.</p>
                    {c.anchors.map((a, ai) => (
                      <div key={a.key} className="anchor-row">
                        <div className="anchor-row__nums">
                          <label className="field"><span>From</span><input value={a.minPoints} onChange={(e) => patchAnchor(c.key, a.key, { minPoints: e.target.value })} /></label>
                          <label className="field"><span>To</span><input value={a.maxPoints} onChange={(e) => patchAnchor(c.key, a.key, { maxPoints: e.target.value })} /></label>
                        </div>
                        <label className="field"><span>Short label</span><input value={a.label} maxLength={80} onChange={(e) => patchAnchor(c.key, a.key, { label: e.target.value })} placeholder="e.g. Secure" /></label>
                        <label className="field anchor-row__desc"><span>Descriptor</span><textarea rows={2} maxLength={300} value={a.descriptor} onChange={(e) => patchAnchor(c.key, a.key, { descriptor: e.target.value })} /></label>
                        <button type="button" className="icon-btn icon-btn--danger" onClick={() => removeAnchor(c.key, a.key)} aria-label={`Remove anchor ${ai + 1}`}><Icon name="trash" size={17} /></button>
                      </div>
                    ))}
                  </div>

                  <div className="subeditor">
                    <div className="subeditor__head"><h4>Optional feedback snippets</h4><button type="button" className="link-btn" onClick={() => addSnippet(c.key)} disabled={c.snippets.length >= 12}><Icon name="plus" size={15} /> Add snippet</button></div>
                    <p className="hint">Sentence starters the teacher may choose to insert. They are never added or sent automatically.</p>
                    {c.snippets.map((s, si) => (
                      <div key={s.key} className="snippet-row">
                        <input value={s.text} maxLength={300} onChange={(e) => patchSnippet(c.key, s.key, e.target.value)} placeholder="e.g. Support your main idea with one specific example." aria-label={`Snippet ${si + 1} text`} />
                        <button type="button" className="icon-btn icon-btn--danger" onClick={() => removeSnippet(c.key, s.key)} aria-label={`Remove snippet ${si + 1}`}><Icon name="trash" size={17} /></button>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
            <button type="button" className="btn btn--ghost btn--full" onClick={addCriterion} disabled={form.criteria.length >= 12}><Icon name="plus" size={18} /> Add another criterion ({form.criteria.length}/12)</button>
          </section>

          <section className="form-section" aria-labelledby="bands-heading">
            <div className="form-section__head"><h2 id="bands-heading">Grade bands <span className="optional">optional</span></h2><p>Bands describe the unrounded exact score. If two bands would display the same rounded percentage, the report tells the reader that the unrounded value decided it.</p></div>
            {form.bands.map((b, index) => (
              <div key={b.key} className="band-row">
                <label className="field"><span>From (%)</span><input value={b.minPct} onChange={(e) => patchBand(b.key, { minPct: e.target.value })} placeholder={index === 0 ? "0" : "80"} /></label>
                <label className="field"><span>Label</span><input value={b.label} maxLength={40} onChange={(e) => patchBand(b.key, { label: e.target.value })} placeholder="e.g. Secure" /></label>
                <label className="field band-row__desc"><span>Description (optional)</span><input value={b.description} maxLength={300} onChange={(e) => patchBand(b.key, { description: e.target.value })} /></label>
                <button type="button" className="icon-btn icon-btn--danger" onClick={() => removeBand(b.key)} aria-label={`Remove band ${index + 1}`}><Icon name="trash" size={17} /></button>
              </div>
            ))}
            <button type="button" className="btn btn--ghost btn--sm" onClick={addBand} disabled={form.bands.length >= 12}><Icon name="plus" size={16} /> Add grade band</button>
            {form.bands.length > 0 ? <p className="hint">The first band must start at 0%. Thresholds must increase strictly.</p> : null}
          </section>
        </div>

        <aside className="editor-aside">
          <div className="aside-card">
            <h2>Review and save</h2>
            <label className="check check--card">
              <input type="checkbox" checked={form.reviewed} onChange={(e) => patch({ reviewed: e.target.checked })} />
              <span><strong>I have reviewed this rubric.</strong> I adopt its descriptors, marks and bands as my own teacher-reviewed version.</span>
            </label>
            <p className={cx("review-state", form.reviewed ? "review-state--ok" : "review-state--pending")}>
              <Icon name={form.reviewed ? "check" : "alert"} size={16} />
              {form.reviewed ? "Will be saved as teacher-reviewed." : "Will be saved as a draft. Real sessions will ask you to acknowledge that review is pending."}
            </p>
            <div className="aside-card__summary">
              <p><span>Criteria</span><strong>{form.criteria.length}</strong></p>
              <p><span>Maximum</span><strong>{form.mode === "points" ? `${form.criteria.reduce((sum, c) => sum + (Number(c.maxPoints) || 0), 0)} pts` : "Weighted"}</strong></p>
              <p><span>Weights</span><strong>{form.mode === "weighted" ? `${(weightSum / 100).toFixed(2)}%` : "Not used"}</strong></p>
            </div>
            <button type="button" className="btn btn--primary btn--lg btn--full" onClick={save} disabled={saving}>
              <Icon name="check" size={18} /> {saving ? "Saving…" : `Save revision ${identity.revision}`}
            </button>
            <button type="button" className="btn btn--quiet btn--full" onClick={() => navigate("/library")}>Cancel</button>
            <p className="hint">Cadence {APP_VERSION} · stored only in this browser. Export a backup from Data &amp; backups to keep a copy.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
