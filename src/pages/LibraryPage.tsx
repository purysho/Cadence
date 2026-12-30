import { useMemo, useRef, useState } from "react";
import type { RubricRevision } from "../domain/types";
import { rubricMarkSheetHtml, safeFileSlug } from "../domain/reports";
import { formatBps, ticksToPointsString } from "../domain/score";
import { makeRubricFile } from "../domain/validate";
import { CadenceRepository } from "../persistence/repository";
import { useApp } from "../ui/AppContext";
import { EmptyState, ErrorList, Modal, cx, downloadText, formatDateOnly } from "../ui/common";
import { Icon } from "../ui/Icon";

type ImportState = { rubric: RubricRevision; conflict: boolean; errors: string[]; fileName: string };

export function LibraryPage() {
  const { repo, rubrics, refresh, navigate, notify } = useApp();
  const [query, setQuery] = useState("");
  const [modeFilter, setModeFilter] = useState<"all" | "points" | "weighted">("all");
  const [showArchived, setShowArchived] = useState(false);
  const [selected, setSelected] = useState<RubricRevision | null>(null);
  const [importState, setImportState] = useState<ImportState | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rubrics.filter((r) => {
      if (!showArchived && r.archived) return false;
      if (modeFilter !== "all" && r.mode !== modeFilter) return false;
      if (!q) return true;
      return `${r.title} ${r.subject} ${r.audience} ${r.logicalId} ${r.provenance} ${r.criteria.map((c) => `${c.title} ${c.description}`).join(" ")}`.toLowerCase().includes(q);
    }).sort((a, b) => {
      if (Boolean(a.archived) !== Boolean(b.archived)) return a.archived ? 1 : -1;
      if (a.review !== b.review) return a.review === "draft_review_pending" ? -1 : 1;
      return `${a.title}:${String(a.revision).padStart(4, "0")}`.localeCompare(`${b.title}:${String(b.revision).padStart(4, "0")}`);
    });
  }, [rubrics, query, modeFilter, showArchived]);

  const starterIds = useMemo(() => new Set(rubrics.filter((r) => r.starterId).map((r) => r.starterId!)), [rubrics]);

  async function toggleArchive(rubric: RubricRevision) {
    setBusyId(rubric.id);
    try {
      await repo.archiveRubric(rubric.id, !rubric.archived);
      await refresh();
      notify(rubric.archived ? "Rubric revision restored to the active library." : "Rubric revision archived. Existing sessions keep their frozen snapshot.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "The rubric could not be updated.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > 1024 * 1024) throw new Error("Rubric file exceeds 1 MiB.");
      const raw: unknown = JSON.parse(await file.text());
      const inspected = CadenceRepository.inspectRubricFile(raw, rubrics);
      if (!inspected.valid || !inspected.rubric) {
        notify(inspected.errors[0] ?? "That file is not a valid Cadence rubric.", "error");
        setImportState(null);
        return;
      }
      setImportState({ rubric: inspected.rubric, conflict: inspected.conflict, errors: inspected.errors, fileName: file.name });
    } catch (error) {
      notify(error instanceof Error ? error.message : "The rubric file could not be read.", "error");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function confirmImport() {
    if (!importState || importState.conflict) return;
    try {
      await repo.saveRubric(importState.rubric);
      await refresh();
      setImportState(null);
      notify(`Saved rubric revision ${importState.rubric.revision} of “${importState.rubric.title}”.`, "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "The rubric could not be saved.", "error");
    }
  }

  function revise(rubric: RubricRevision) {
    navigate(`/rubrics/new?from=${encodeURIComponent(rubric.id)}`);
  }

  function duplicateAsNew(rubric: RubricRevision) {
    navigate(`/rubrics/new?duplicate=${encodeURIComponent(rubric.id)}`);
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="kicker">Rubric library</p>
          <h1 className="display display--sm">Sheets you can defend</h1>
          <p className="lede lede--tight">Every revision is immutable once saved. Starter drafts are marked clearly and stay review-pending until you approve your own copy.</p>
        </div>
        <div className="page-head__actions">
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(event) => onFile(event.target.files?.[0])} aria-label="Choose rubric file to import" />
          <button type="button" className="btn btn--ghost" onClick={() => fileRef.current?.click()}>
            <Icon name="upload" size={18} /> Import rubric file
          </button>
          <button type="button" className="btn btn--primary" onClick={() => navigate("/rubrics/new")}>
            <Icon name="plus" size={18} /> New rubric
          </button>
        </div>
      </header>

      <section className="library-bar" aria-label="Filter rubrics">
        <label className="search-field">
          <Icon name="search" size={18} />
          <span className="sr-only">Search rubrics</span>
          <input type="search" placeholder="Search title, subject, criterion…" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <div className="segmented" role="group" aria-label="Scoring mode">
          {(["all", "points", "weighted"] as const).map((mode) => (
            <button key={mode} type="button" className={cx("segmented__btn", modeFilter === mode && "is-active")} aria-pressed={modeFilter === mode} onClick={() => setModeFilter(mode)}>
              {mode === "all" ? "All modes" : mode === "points" ? "Points total" : "Weighted"}
            </button>
          ))}
        </div>
        <label className="check">
          <input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />
          <span>Show archived</span>
        </label>
      </section>

      <div className="review-banner">
        <Icon name="alert" size={20} />
        <div>
          <strong>Starter content is a draft, not an endorsed standard.</strong>
          <p>The three built-in rubrics are original working drafts pending teacher and educator review. Check the subject fit, descriptors, accessibility and age appropriateness before using them for real decisions — or write your own.</p>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState title={rubrics.length === 0 ? "Your library is empty" : "No rubrics match these filters"} action={<button type="button" className="btn btn--primary" onClick={() => { setQuery(""); setModeFilter("all"); setShowArchived(true); }}>Clear filters</button>}>
          {rubrics.length === 0 ? "Create an original rubric or import a Cadence rubric file. Nothing is downloaded from the internet." : "Try a broader search, another scoring mode, or include archived revisions."}
        </EmptyState>
      ) : (
        <div className="rubric-grid">
          {visible.map((rubric) => (
            <article key={rubric.id} className={cx("rubric-card", rubric.archived && "is-archived", rubric.review === "draft_review_pending" && "is-draft")}>
              <div className="rubric-card__top">
                <span className="tag">Revision {rubric.revision}</span>
                <span className={cx("tag", rubric.mode === "weighted" ? "tag--amber" : "tag--teal")}>{rubric.mode === "weighted" ? "Weighted total" : "Points total"}</span>
                {rubric.isStarter || starterIds.has(rubric.starterId ?? "") ? <span className="tag tag--starter">Starter draft</span> : null}
                {rubric.archived ? <span className="tag tag--closed">Archived</span> : null}
              </div>
              <h2 className="rubric-card__title">
                <button type="button" className="link-plain" onClick={() => setSelected(rubric)}>{rubric.title}</button>
              </h2>
              <p className="rubric-card__meta">{rubric.subject} · for {rubric.audience}</p>
              <div className={cx("review-flag", rubric.review === "teacher_reviewed" ? "review-flag--ok" : "review-flag--pending")}>
                <Icon name={rubric.review === "teacher_reviewed" ? "check" : "alert"} size={16} />
                {rubric.review === "teacher_reviewed" ? `Teacher-reviewed${rubric.reviewedAt ? ` · ${formatDateOnly(rubric.reviewedAt)}` : ""}` : "Draft — teacher review pending"}
              </div>
              <dl className="rubric-card__facts">
                <div><dt>Criteria</dt><dd>{rubric.criteria.length}</dd></div>
                <div><dt>Possible</dt><dd>{rubric.mode === "points" ? `${rubric.criteria.reduce((sum, c) => sum + c.maxTicks, 0) / 4} pts` : rubric.criteria.map((c) => formatBps(c.weightBps ?? 0)).join(" / ")}</dd></div>
                <div><dt>Created</dt><dd>{formatDateOnly(rubric.createdAt)}</dd></div>
              </dl>
              <p className="rubric-card__objective">{rubric.objective}</p>
              <div className="rubric-card__actions">
                {!rubric.archived ? (
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => navigate(`/setup?rubric=${encodeURIComponent(rubric.id)}`)}>
                    <Icon name="play" size={16} /> Start session
                  </button>
                ) : null}
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => revise(rubric)}><Icon name="edit" size={16} /> Revise</button>
                <button type="button" className="btn btn--quiet btn--sm" onClick={() => setSelected(rubric)}>View criteria</button>
              </div>
              <details className="rubric-card__more">
                <summary>Export and manage</summary>
                <div className="rubric-card__morebody">
                  <button type="button" className="link-btn" onClick={() => downloadText(`cadence-rubric-${safeFileSlug(rubric.title)}-v${rubric.revision}.json`, JSON.stringify(makeRubricFile(rubric), null, 2), "application/json")}>Download rubric file (.json)</button>
                  <button type="button" className="link-btn" onClick={() => downloadText(`cadence-marksheet-${safeFileSlug(rubric.title)}-v${rubric.revision}.html`, rubricMarkSheetHtml(rubric), "text/html")}>Download blank mark sheet (.html)</button>
                  <button type="button" className="link-btn" onClick={() => duplicateAsNew(rubric)}>Duplicate as a new rubric</button>
                  <button type="button" className="link-btn" onClick={() => toggleArchive(rubric)} disabled={busyId === rubric.id}>{rubric.archived ? "Restore to active library" : "Archive this revision"}</button>
                </div>
              </details>
            </article>
          ))}
        </div>
      )}

      {selected ? (
        <Modal title={`${selected.title} · revision ${selected.revision}`} onClose={() => setSelected(null)} wide footer={
          <>
            <button type="button" className="btn btn--quiet" onClick={() => setSelected(null)}>Close</button>
            {!selected.archived ? <button type="button" className="btn btn--primary" onClick={() => navigate(`/setup?rubric=${encodeURIComponent(selected.id)}`)}>Start a session with this revision</button> : null}
          </>
        }>
          <div className="sheet-preview">
            <div className="sheet-preview__meta">
              <span className={cx("tag", selected.review === "teacher_reviewed" ? "tag--teal" : "tag--amber")}>{selected.review === "teacher_reviewed" ? "Teacher-reviewed" : "Draft — teacher review pending"}</span>
              <span className="tag">{selected.mode === "weighted" ? "Weighted total" : "Points total"}</span>
              <span className="tag">{selected.policy}</span>
            </div>
            <p><strong>{selected.subject}</strong> · {selected.audience}</p>
            <p>{selected.objective}</p>
            <p className="muted">Provenance: {selected.provenance} · Logical ID: {selected.logicalId}</p>
            {selected.criteria.map((c, index) => (
              <section key={c.id} className="sheet-criterion">
                <h3><span>{index + 1}</span>{c.title}<small>/{ticksToPointsString(c.maxTicks)}{selected.mode === "weighted" ? ` · weight ${formatBps(c.weightBps ?? 0)}` : ""}</small></h3>
                {c.description ? <p>{c.description}</p> : null}
                {c.anchors.length > 0 ? (
                  <ul className="anchor-list">
                    {c.anchors.map((a, i) => <li key={i}><strong>{ticksToPointsString(a.minTicks)}–{ticksToPointsString(a.maxTicks)} · {a.label}</strong> {a.descriptor}</li>)}
                  </ul>
                ) : <p className="muted">No anchors written for this criterion.</p>}
                {c.snippets.length > 0 ? <p className="muted">Feedback snippets: {c.snippets.map((s) => `“${s.text}”`).join(" ")}</p> : null}
              </section>
            ))}
            {selected.bands.length > 0 ? (
              <section className="sheet-criterion">
                <h3>Grade bands</h3>
                <ul className="anchor-list">{selected.bands.map((b) => <li key={b.id}><strong>{formatBps(b.minBps)} · {b.label}</strong> {b.description ?? ""}</li>)}</ul>
              </section>
            ) : null}
          </div>
        </Modal>
      ) : null}

      {importState ? (
        <Modal title="Import rubric file" onClose={() => setImportState(null)} footer={
          <>
            <button type="button" className="btn btn--quiet" onClick={() => setImportState(null)}>Cancel</button>
            <button type="button" className="btn btn--primary" disabled={importState.conflict || importState.errors.length > 0} onClick={confirmImport}>Save to library</button>
          </>
        }>
          <p><strong>{importState.rubric.title}</strong> · revision {importState.rubric.revision} · {importState.rubric.criteria.length} criteria</p>
          <p className="muted">From {importState.fileName}. Identity: {importState.rubric.logicalId} / {importState.rubric.id}.</p>
          <ErrorList errors={importState.errors} />
          {!importState.conflict && importState.errors.length === 0 ? <p className="notice notice--ok">The file passed strict validation. Saving adds a new immutable revision; it never overwrites an existing one.</p> : null}
        </Modal>
      ) : null}
    </div>
  );
}
