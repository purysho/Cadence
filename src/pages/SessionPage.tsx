import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { randomId } from "../domain/ids";
import { evaluateDraft, formatBps, parseMarkToTicks, ticksToPointsString } from "../domain/score";
import { checkpointTimer, formatDuration, liveElapsed, pauseTimer, resetTimer, startTimer } from "../domain/timer";
import { candidateStatus, currentFinal, TransitionError, type Command } from "../domain/transitions";
import type { Criterion, DraftRecord, Participant, Session, TimerSnapshot } from "../domain/types";
import { StaleRevisionError } from "../persistence/repository";
import { useApp } from "../ui/AppContext";
import { EmptyState, ErrorList, Modal, StatusBadge, cx, formatDateTime, statusLabel } from "../ui/common";
import { Icon } from "../ui/Icon";

type SaveState = "idle" | "saving" | "saved" | "error";

function timerLive(timer: TimerSnapshot, anchor: { perf: number; wall: number }): number {
  const checkpoint = Date.parse(timer.checkpointAt);
  const catchUp = timer.status === "running" && Number.isFinite(checkpoint) ? Math.max(0, anchor.wall - checkpoint) : 0;
  return liveElapsed(timer, performance.now(), anchor.perf) + catchUp;
}

function timerRemaining(timer: TimerSnapshot, anchor: { perf: number; wall: number }): number {
  const live = timerLive(timer, anchor);
  return timer.mode === "down" ? Math.max(0, (timer.durationMs ?? 0) - live) : live;
}

export function SessionPage({ sessionId }: { sessionId: string }) {
  const { repo, refresh, navigate, notify } = useApp();
  const [session, setSession] = useState<Session | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{ current: Session; message: string } | null>(null);
  const [focusId, setFocusId] = useState<string>("");
  const [criterionId, setCriterionId] = useState<string>("");
  const [markInput, setMarkInput] = useState("");
  const [markError, setMarkError] = useState<string | null>(null);
  const [notePrivate, setNotePrivate] = useState("");
  const [notePublic, setNotePublic] = useState("");
  const [selectedSnippets, setSelectedSnippets] = useState<string[]>([]);
  const [turnModal, setTurnModal] = useState<{ forParticipant?: string } | null>(null);
  const [finaliseOpen, setFinaliseOpen] = useState(false);
  const [finaliseReason, setFinaliseReason] = useState("");
  const [finaliseConfirm, setFinaliseConfirm] = useState(false);
  const [anchor, setAnchor] = useState(() => ({ perf: performance.now(), wall: Date.now() }));
  const [, setTick] = useState(0);
  const endingRef = useRef(false);

  const adoptSession = useCallback((next: Session) => {
    sessionRef.current = next;
    setSession(next);
    setAnchor({ perf: performance.now(), wall: Date.now() });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const loaded = await repo.getSession(sessionId);
      if (!loaded) {
        setSession(null);
        sessionRef.current = null;
        setLoadError("This session was not found on this device. It may have been deleted or replaced by a backup restore.");
        return;
      }
      adoptSession(loaded);
      setFocusId((current) => loaded.participants.some((p) => p.id === current) ? current : (loaded.focusParticipantId ?? loaded.participants[0]?.id ?? ""));
      setCriterionId((current) => loaded.rubric.criteria.some((c) => c.id === current) ? current : (loaded.activeCriterionId ?? loaded.rubric.criteria[0]?.id ?? ""));
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught.message : "The session could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [adoptSession, repo, sessionId]);

  useEffect(() => { void load(); }, [load]);

  const commit = useCallback(async (command: Command): Promise<boolean> => {
    const current = sessionRef.current;
    if (!current || busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setSaveState("saving");
    setError(null);
    try {
      const result = await repo.commitSession(current.id, current.stateRevision, randomId("op"), command, new Date().toISOString());
      adoptSession(result.session);
      setSaveState("saved");
      void refresh();
      return true;
    } catch (caught) {
      if (caught instanceof StaleRevisionError) {
        setSaveState("error");
        setConflict({ current: caught.currentSession, message: caught.message });
        return false;
      }
      setSaveState("error");
      setError(caught instanceof Error ? caught.message : "The change could not be saved. Nothing was changed.");
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [adoptSession, refresh, repo]);

  const activeTurn = useMemo(() => session?.turns.find((turn) => turn.id === session.activeTurnId), [session]);
  const focusParticipant: Participant | undefined = session?.participants.find((p) => p.id === focusId) ?? session?.participants[0];
  const record = focusParticipant ? session?.records[focusParticipant.id] : undefined;
  const pending = record?.pendingAmendment;
  const latestFinal = record ? currentFinal(record) : undefined;
  const workingDraft: DraftRecord | undefined = pending ? pending.draft : record?.draft;
  const criterion: Criterion | undefined = session?.rubric.criteria.find((c) => c.id === criterionId) ?? session?.rubric.criteria[0];
  const activeCriterionId = criterion?.id ?? "";
  const entry = workingDraft?.marks[activeCriterionId];
  const status = session && focusParticipant ? candidateStatus(record, session.rubric) : "unassessed";
  const isOpen = session ? session.status !== "closed" : false;
  const inActiveTurn = Boolean(activeTurn && focusParticipant && activeTurn.participants.includes(focusParticipant.id));
  const canEdit = Boolean(isOpen && focusParticipant && (pending ? true : inActiveTurn && !latestFinal && !record?.nonGraded));
  const canFinalise = Boolean(isOpen && focusParticipant && !pending && !latestFinal && !record?.nonGraded && status === "ready");
  const amendmentMode = Boolean(pending);

  const outcome = useMemo(() => {
    if (!session || !workingDraft) return null;
    try { return evaluateDraft(session.rubric, workingDraft.marks); } catch { return null; }
  }, [session, workingDraft]);

  const syncKey = `${focusId}:${pending?.basedOn ?? "live"}:${latestFinal?.id ?? "none"}:${focusParticipant ? "p" : "none"}`;
  useEffect(() => {
    setNotePrivate(workingDraft?.privateNote ?? "");
    setNotePublic(workingDraft?.publicFeedback ?? "");
    setSelectedSnippets(workingDraft?.selectedSnippetIds ?? []);
    // workingDraft intentionally read only when the record/focus identity changes; unseen typing is preserved across mark saves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncKey]);

  useEffect(() => {
    setMarkInput(entry && entry.state === "scored" ? ticksToPointsString(entry.ticks) : "");
    setMarkError(null);
  }, [focusId, activeCriterionId, entry]);

  useEffect(() => {
    const timer = session?.timer;
    if (!timer || timer.status !== "running") return;
    const id = window.setInterval(() => setTick((value) => value + 1), 250);
    return () => window.clearInterval(id);
  }, [session?.timer]);

  const stepMark = useCallback(async (direction: 1 | -1) => {
    if (!canEdit || !criterion || !session || !focusParticipant || busyRef.current) return;
    const currentTicks = entry && entry.state === "scored" ? entry.ticks : null;
    let next: number;
    if (currentTicks === null) {
      if (direction < 0) return;
      next = Math.min(criterion.maxTicks, criterion.stepTicks);
    } else {
      next = currentTicks + direction * criterion.stepTicks;
      if (next < 0 || next > criterion.maxTicks) return;
    }
    setMarkError(null);
    await commit({ kind: "scoreSet", participantId: focusParticipant.id, criterionId: criterion.id, ticks: next, ...(amendmentMode ? { amendment: true } : {}) });
  }, [amendmentMode, canEdit, commit, criterion, entry, focusParticipant, session]);

  const setExplicitMark = useCallback(async (ticks: number | null) => {
    if (!canEdit || !criterion || !focusParticipant || busyRef.current) return;
    setMarkError(null);
    await commit({ kind: "scoreSet", participantId: focusParticipant.id, criterionId: criterion.id, ticks, ...(amendmentMode ? { amendment: true } : {}) });
  }, [amendmentMode, canEdit, commit, criterion, focusParticipant]);

  const submitMarkInput = useCallback(async () => {
    if (!canEdit || !criterion || !focusParticipant) return;
    try {
      const ticks = parseMarkToTicks(markInput, criterion.stepTicks, criterion.maxTicks);
      await setExplicitMark(ticks);
    } catch (caught) {
      setMarkError(caught instanceof Error ? caught.message : "Enter a valid mark.");
    }
  }, [canEdit, criterion, focusParticipant, markInput, setExplicitMark]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      if (event.altKey || event.ctrlKey || event.metaKey || conflict || turnModal || finaliseOpen) return;
      if (!sessionRef.current || busyRef.current || !canEdit) return;
      if (event.key === "ArrowUp" || event.key === "ArrowRight") { event.preventDefault(); void stepMark(1); }
      else if (event.key === "ArrowDown" || event.key === "ArrowLeft") { event.preventDefault(); void stepMark(-1); }
      else if (event.key === "0") { event.preventDefault(); void setExplicitMark(0); }
      else if (event.key === "Backspace" || event.key === "Delete") { event.preventDefault(); if (entry && entry.state === "scored") void setExplicitMark(null); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canEdit, conflict, entry, finaliseOpen, setExplicitMark, stepMark, turnModal]);

  // A countdown reaching zero is checkpointed once; it never touches marks or finalisation.
  useEffect(() => {
    const timer = session?.timer;
    if (!timer || timer.status !== "running" || timer.mode !== "down" || endingRef.current || busyRef.current) return;
    const duration = timer.durationMs ?? 0;
    if (duration > 0 && timerLive(timer, anchor) >= duration) {
      endingRef.current = true;
      const ended = checkpointTimer(timer, duration, new Date().toISOString());
      void commit({ kind: "timer", timer: ended }).finally(() => { endingRef.current = false; });
    }
  });

  function selectParticipant(participantId: string) {
    if (participantId === focusId || busyRef.current) return;
    setFocusId(participantId);
    if (session && session.participants.some((p) => p.id === participantId)) {
      void commit({ kind: "setFocus", participantId }).then((ok) => { if (!ok) void load(); });
    }
  }

  async function saveNotes() {
    if (!focusParticipant || !canEdit) return;
    const priv = notePrivate;
    const pub = notePublic.slice(0, 2000);
    const snippets = selectedSnippets;
    const first = await commit({ kind: "noteSet", participantId: focusParticipant.id, field: "privateNote", value: priv, ...(amendmentMode ? { amendment: true } : {}) });
    if (!first) return;
    const second = await commit({ kind: "noteSet", participantId: focusParticipant.id, field: "publicFeedback", value: pub, selectedSnippetIds: snippets, ...(amendmentMode ? { amendment: true } : {}) });
    if (second) notify("Notes saved on this device.", "success");
  }

  function addSnippet(snippetId: string, text: string) {
    if (!canEdit) return;
    const next = notePublic.trim().length === 0 ? text : `${notePublic.replace(/\s+$/, "")}\n${text}`;
    if (next.length > 2000) { setError("Feedback would exceed 2,000 characters. Shorten it before adding another snippet."); return; }
    setNotePublic(next);
    setSelectedSnippets((current) => current.includes(snippetId) ? current : [...current, snippetId]);
  }

  async function timerCommand(kind: "toggle" | "reset") {
    const timer = sessionRef.current?.timer;
    if (!timer || busyRef.current) return;
    const nowIso = new Date().toISOString();
    let next: TimerSnapshot;
    if (kind === "reset") next = resetTimer(timer, nowIso);
    else if (timer.status === "running") next = pauseTimer(timer, timerLive(timer, anchor), nowIso);
    else next = startTimer(timer, nowIso);
    await commit({ kind: "timer", timer: next });
  }

  async function confirmFinalise() {
    if (!focusParticipant || !finaliseConfirm) return;
    const ok = await commit({ kind: "finalise", participantId: focusParticipant.id, ...(finaliseReason.trim() ? { reason: finaliseReason.trim() } : {}) });
    if (ok) {
      setFinaliseOpen(false);
      setFinaliseConfirm(false);
      setFinaliseReason("");
      notify(`${focusParticipant.ref} finalised. The marks are now locked; later changes need a reasoned amendment.`, "success");
    } else {
      setFinaliseOpen(false);
    }
  }

  function acceptConflict() {
    if (!conflict) return;
    adoptSession(conflict.current);
    setConflict(null);
    setSaveState("idle");
    setError(null);
    setFocusId(conflict.current.focusParticipantId ?? conflict.current.participants[0]?.id ?? focusId);
    notify("Loaded the latest saved version. Review it before applying your change again.", "info");
  }

  if (loading) {
    return <div className="page"><div className="loading-block" role="status">Opening the session from this device…</div></div>;
  }
  if (loadError || !session || !focusParticipant) {
    return (
      <div className="page">
        <EmptyState title="Session unavailable" action={<button type="button" className="btn btn--primary" onClick={() => navigate("/")}>Back to home</button>}>
          {loadError ?? "This session is no longer available."}
        </EmptyState>
      </div>
    );
  }

  const timer = session.timer;
  const remaining = timer ? timerRemaining(timer, anchor) : 0;
  const anchorMatch = criterion && entry && entry.state === "scored" ? criterion.anchors.find((a) => entry.ticks >= a.minTicks && entry.ticks <= a.maxTicks) : undefined;
  const liveFinal = latestFinal && !pending ? latestFinal : undefined;
  const activeTurnIsCurrent = Boolean(activeTurn && !activeTurn.endedAt);
  const roles: string[] = activeTurn?.participants ?? [];
  const topError = error;

  return (
    <div className={cx("page page--session", session.isDemo && "is-demo")}>
      {session.isDemo ? (
        <div className="demo-ribbon" role="status"><Icon name="spark" size={17} /><span><strong>Synthetic demo.</strong> Every candidate and mark here is for rehearsal. Demo sessions are excluded from real totals and exports should not be used for decisions.</span></div>
      ) : null}

      <header className="session-head">
        <div className="session-head__title">
          <button type="button" className="icon-btn" onClick={() => navigate("/")} aria-label="Back to home"><Icon name="back" size={20} /></button>
          <div>
            <div className="session-head__tags">
              {session.isDemo ? <span className="tag tag--demo">Demo · synthetic</span> : null}
              {session.status === "open" ? <span className="tag tag--open">Open</span> : session.status === "correction" ? <span className="tag tag--correction">Correction</span> : <span className="tag tag--closed">Closed</span>}
              <span className="tag">{session.mode === "pair" ? "Paired" : "Individual"}</span>
              <span className="tag">Rubric rev {session.rubric.revision}</span>
            </div>
            <h1>{session.title}</h1>
          </div>
        </div>
        <div className="session-head__actions">
          <span className={cx("save-state", `save-state--${saveState}`)} role="status" aria-live="polite">
            <span className="save-state__dot" />
            {saveState === "saving" ? "Saving…" : saveState === "saved" ? "Saved on this device" : saveState === "error" ? "Not saved" : "Saved locally"}
          </span>
          <button type="button" className="btn btn--ghost" onClick={() => navigate(`/review/${encodeURIComponent(session.id)}`)}>
            <Icon name="clipboard" size={18} /> Review &amp; export
          </button>
        </div>
      </header>

      {session.status === "closed" ? (
        <div className="notice notice--warn notice--row"><Icon name="lock" size={18} /><span>This session is closed and read-only. Open Review &amp; export to reopen it for correction.</span></div>
      ) : null}
      {topError ? <ErrorList errors={[topError]} /> : null}

      <div className="workbench">
        <aside className="candidate-rail" aria-label="Session roster">
          <div className="candidate-rail__head">
            <h2>Candidates <span>{session.participants.length}</span></h2>
            <p>Choose a candidate to bring their sheet forward. Statuses update after every saved mark.</p>
          </div>
          <div className="candidate-list" role="list">
            {[...session.participants].sort((a, b) => a.rosterIndex - b.rosterIndex).map((p) => {
              const r = session.records[p.id];
              const s = candidateStatus(r, session.rubric);
              const roleIndex = roles.indexOf(p.id);
              return (
                <button
                  key={p.id} type="button" role="listitem"
                  className={cx("candidate-item", p.id === focusParticipant.id && "is-active")}
                  aria-current={p.id === focusParticipant.id ? "true" : undefined}
                  onClick={() => selectParticipant(p.id)}
                >
                  <span className={cx("candidate-item__dot", `status-dot--${s}`)} aria-hidden="true" />
                  <span className="candidate-item__body">
                    <strong>{roleIndex >= 0 ? `${roleIndex === 0 ? "A" : "B"} · ` : ""}{p.ref}</strong>
                    <span>{p.displayLabel}</span>
                  </span>
                  <span className="candidate-item__status">{r?.pendingAmendment ? "Amending" : statusLabel(s)}</span>
                </button>
              );
            })}
          </div>
        </aside>

        <main className="workbench__main">
          <section className="turn-bar" aria-label="Active turn">
            {activeTurn && activeTurnIsCurrent ? (
              <>
                <div className="turn-bar__info">
                  <span className="turn-bar__live"><span aria-hidden="true" />Active turn</span>
                  <strong>{activeTurn.participants.map((id) => session.participants.find((p) => p.id === id)?.ref ?? "?").join(" + ")}</strong>
                  {activeTurn.taskLabel ? <span className="turn-bar__task">{activeTurn.taskLabel}</span> : null}
                  <span className="turn-bar__since">since {formatDateTime(activeTurn.startedAt, { timeStyle: "short" })}</span>
                </div>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setTurnModal({ forParticipant: focusParticipant.id })} disabled={!isOpen && session.status !== "correction"}>
                  <Icon name="users" size={16} /> New turn
                </button>
              </>
            ) : (
              <div className="turn-bar__info">
                <span className="turn-bar__live turn-bar__live--idle">No active turn</span>
                <span>Live marks can only be entered for candidates in the active turn.</span>
                <button type="button" className="btn btn--primary btn--sm" onClick={() => setTurnModal({ forParticipant: focusParticipant.id })} disabled={session.status === "closed"}>
                  <Icon name="play" size={16} /> Start a turn
                </button>
              </div>
            )}
          </section>

          {pending ? (
            <div className="amendment-banner" role="status">
              <Icon name="edit" size={19} />
              <div>
                <strong>Amendment in progress · proposed revision</strong>
                <p>Reason: “{pending.reason}”. Changes here affect only the proposed revision. The current final record stays in force until you commit the amendment in Review &amp; export.</p>
              </div>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigate(`/review/${encodeURIComponent(session.id)}`)}>Open review</button>
            </div>
          ) : null}

          <section className="mark-sheet" aria-label={`Mark sheet for ${focusParticipant.ref}`}>
            <header className="mark-sheet__head">
              <div className="mark-sheet__who">
                <div className="mark-sheet__avatar" aria-hidden="true">{focusParticipant.ref.slice(0, 1).toUpperCase()}</div>
                <div>
                  <div className="mark-sheet__ref">{focusParticipant.ref}{roles.includes(focusParticipant.id) ? <span className="role-pill">{roles.indexOf(focusParticipant.id) === 0 ? "Panel A" : "Panel B"}</span> : null}</div>
                  <div className="mark-sheet__label">{focusParticipant.displayLabel}</div>
                </div>
              </div>
              <div className="mark-sheet__status">
                <StatusBadge status={status} pendingAmendment={Boolean(pending)} />
                {liveFinal ? <span className="final-stamp">Final r{liveFinal.revision} · {formatDateTime(liveFinal.finalisedAt)}</span> : null}
              </div>
            </header>

            {!canEdit && !liveFinal ? (
              <div className="sheet-lock">
                <Icon name={record?.nonGraded ? "info" : "users"} size={20} />
                <div>
                  <strong>{session.status === "closed" ? "Session closed" : record?.nonGraded ? `Marked ${record.nonGraded.state}` : inActiveTurn ? "Record locked" : "Not in the active turn"}</strong>
                  <p>
                    {session.status === "closed" ? "Reopen the session from Review & export before entering marks." : record?.nonGraded ? `Reason: ${record.nonGraded.reason}. Correct this status in Review & export before adding marks.` : inActiveTurn ? "This record cannot be edited in its current state." : "Start or join a turn with this candidate to enter live marks. Marks are never copied from their partner."}
                  </p>
                </div>
                {session.status !== "closed" && !record?.nonGraded && !inActiveTurn ? <button type="button" className="btn btn--primary btn--sm" onClick={() => setTurnModal({ forParticipant: focusParticipant.id })}>Start a turn</button> : null}
              </div>
            ) : null}

            {liveFinal ? (
              <div className="final-panel">
                <div className="final-panel__score">
                  <span className="tag">Locked final · revision {liveFinal.revision}</span>
                  <strong>{formatBps(liveFinal.result.displayBps)}</strong>
                  <span>{session.rubric.mode === "weighted" ? "Weighted total" : `${ticksToPointsString(liveFinal.result.rawEarnedTicks)} / ${ticksToPointsString(liveFinal.result.rawMaxTicks)} points`} · exact {liveFinal.result.fraction.n} / {liveFinal.result.fraction.d}</span>
                </div>
                <div className="final-panel__body">
                  <p><Icon name="lock" size={16} /> This record is finalised and locked. To change a mark, note or band outcome, start a reasoned amendment in Review.</p>
                  {liveFinal.reason ? <p className="muted">Latest revision reason: {liveFinal.reason}</p> : null}
                  <button type="button" className="btn btn--primary" onClick={() => navigate(`/review/${encodeURIComponent(session.id)}`)}><Icon name="edit" size={17} /> Open review to amend or export</button>
                </div>
              </div>
            ) : (
              <>
                <div className="criteria-rail" role="tablist" aria-label="Criteria">
                  {session.rubric.criteria.map((c, index) => {
                    const e = workingDraft?.marks[c.id];
                    return (
                      <button key={c.id} type="button" role="tab" aria-selected={c.id === activeCriterionId} className={cx("criterion-tab", c.id === activeCriterionId && "is-active")} onClick={() => setCriterionId(c.id)}>
                        <span className="criterion-tab__no">{index + 1}</span>
                        <span className="criterion-tab__text"><strong>{c.title}</strong><span>{e && e.state === "scored" ? `${ticksToPointsString(e.ticks)} / ${ticksToPointsString(c.maxTicks)}` : `— / ${ticksToPointsString(c.maxTicks)}`}</span></span>
                        <span className={cx("criterion-tab__tick", e && e.state === "scored" && "is-done")} aria-hidden="true">{e && e.state === "scored" ? "✓" : ""}</span>
                      </button>
                    );
                  })}
                </div>

                {criterion ? (
                  <>
                  <div className="criterion-focus">
                    <div className="criterion-focus__head">
                      <div>
                        <span className="kicker">Criterion {session.rubric.criteria.findIndex((c) => c.id === criterion.id) + 1} of {session.rubric.criteria.length}</span>
                        <h2>{criterion.title}</h2>
                        {criterion.description ? <p>{criterion.description}</p> : null}
                      </div>
                      <div className="criterion-focus__max">
                        <span>Maximum</span>
                        <strong>{ticksToPointsString(criterion.maxTicks)}</strong>
                        {session.rubric.mode === "weighted" ? <small>weight {formatBps(criterion.weightBps ?? 0)}</small> : null}
                      </div>
                    </div>

                    <div className="score-control" aria-label={`Mark for ${criterion.title}`}>
                      <button type="button" className="score-step" onClick={() => void stepMark(-1)} disabled={!canEdit || busy || !entry || entry.state !== "scored" || entry.ticks <= 0} aria-label={`Decrease ${criterion.title} by ${ticksToPointsString(criterion.stepTicks)} points`}>
                        <Icon name="arrowDown" size={24} />
                      </button>
                      <div className="score-readout" aria-live="polite">
                        <span className="score-readout__value">{entry && entry.state === "scored" ? ticksToPointsString(entry.ticks) : "—"}</span>
                        <span className="score-readout__max">/ {ticksToPointsString(criterion.maxTicks)}</span>
                        <span className="score-readout__state">{entry && entry.state === "scored" ? (anchorMatch ? anchorMatch.label : "Recorded") : "Not yet recorded"}</span>
                      </div>
                      <button type="button" className="score-step" onClick={() => void stepMark(1)} disabled={!canEdit || busy || (entry?.state === "scored" && entry.ticks >= criterion.maxTicks)} aria-label={`Increase ${criterion.title} by ${ticksToPointsString(criterion.stepTicks)} points`}>
                        <Icon name="arrowUp" size={24} />
                      </button>
                    </div>

                    <form className="score-entry" onSubmit={(e) => { e.preventDefault(); void submitMarkInput(); }}>
                      <label htmlFor="mark-input">Exact mark</label>
                      <div className="score-entry__row">
                        <input id="mark-input" inputMode="decimal" autoComplete="off" value={markInput} onChange={(e) => { setMarkInput(e.target.value); setMarkError(null); }} placeholder={`0–${ticksToPointsString(criterion.maxTicks)}`} disabled={!canEdit || busy} aria-invalid={markError ? "true" : undefined} aria-describedby="mark-help" />
                        <button type="submit" className="btn btn--primary" disabled={!canEdit || busy || markInput.trim() === ""}>Set mark</button>
                        <button type="button" className="btn btn--ghost" onClick={() => void setExplicitMark(0)} disabled={!canEdit || busy} title="Record an explicit judgement of zero">Zero</button>
                        <button type="button" className="btn btn--quiet" onClick={() => void setExplicitMark(null)} disabled={!canEdit || busy || !entry || entry.state !== "scored"}>Clear</button>
                      </div>
                      <p id="mark-help" className="hint">
                        Steps of {ticksToPointsString(criterion.stepTicks)} point{criterion.stepTicks === 1 ? "" : "s"}. “Clear” removes the mark and returns it to not yet recorded; “Zero” records a deliberate zero.
                      </p>
                      {markError ? <p className="field-error" role="alert">{markError}</p> : null}
                    </form>

                    <div className="shortcut-hint" aria-hidden="true">
                      <kbd>↑</kbd><kbd>→</kbd> add step <span>·</span> <kbd>↓</kbd><kbd>←</kbd> subtract step <span>·</span> <kbd>0</kbd> zero <span>·</span> <kbd>Del</kbd> clear
                    </div>
                  </div>

                  <div className="anchor-panel">
                    <h3>Anchor guidance</h3>
                    {criterion.anchors.length === 0 ? (
                      <p className="muted">No anchors were written for this criterion. Record your professional judgement using the description above.</p>
                    ) : (
                      <ul className="anchor-cards">
                        {criterion.anchors.map((a, i) => {
                          const selected = entry?.state === "scored" && entry.ticks >= a.minTicks && entry.ticks <= a.maxTicks;
                          return (
                            <li key={i} className={cx("anchor-card", selected && "is-current")}>
                              <div className="anchor-card__head"><strong>{ticksToPointsString(a.minTicks)}–{ticksToPointsString(a.maxTicks)}</strong><span>{a.label}</span>{selected ? <em>Current mark</em> : null}</div>
                              <p>{a.descriptor}</p>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {entry?.state === "scored" && criterion.anchors.length > 0 && !anchorMatch ? <p className="hint">The recorded mark falls between the written anchor ranges. That is allowed; use your professional judgement.</p> : null}
                  </div>

                  {criterion.snippets.length > 0 ? (
                    <div className="snippet-panel">
                      <h3>Feedback snippets for this criterion</h3>
                      <p className="hint">Choose one to add its text to the student feedback box. Nothing is inserted automatically.</p>
                      <div className="snippet-choices">
                        {criterion.snippets.map((s) => <button key={s.id} type="button" className="snippet-choice" onClick={() => addSnippet(s.id, s.text)} disabled={!canEdit || busy}>+ {s.text}</button>)}
                      </div>
                    </div>
                  ) : null}
                </>
              ) : null}

              <div className="totals-card" aria-live="polite">
                <div className="totals-card__head">
                  <span className="kicker">{pending ? "Proposed total" : "Exact total"}</span>
                  {outcome?.complete ? (
                    <strong className="totals-card__percent">{formatBps(outcome.displayBps)}</strong>
                  ) : (
                    <strong className="totals-card__pending">{outcome ? `${outcome.assessedCount} of ${outcome.criteriaCount} criteria recorded` : "No marks recorded"}</strong>
                  )}
                </div>
                {outcome?.complete ? (
                  <>
                    <p className="totals-card__line">
                      {session.rubric.mode === "weighted" ? `Weighted total · raw marks ${ticksToPointsString(outcome.rawEarnedTicks)} / ${ticksToPointsString(outcome.rawMaxTicks)} (not used for bands).` : `${ticksToPointsString(outcome.rawEarnedTicks)} / ${ticksToPointsString(outcome.rawMaxTicks)} points.`}
                      {" "}Exact fraction <strong>{outcome.fraction.n} / {outcome.fraction.d}</strong>.
                    </p>
                    {outcome.bandId ? (() => {
                      const band = session.rubric.bands.find((b) => b.id === outcome.bandId);
                      return band ? <p className="totals-card__band"><span>Current band</span><strong>{band.label}</strong>{band.description ? <small>{band.description}</small> : null}{outcome.bandUsesUnrounded ? <small>The band uses the unrounded fraction, not the rounded display percentage.</small> : null}</p> : null;
                    })() : null}
                    <p className="hint">Displayed percentage is rounded half-up to two decimal places. The exact fraction above is the authoritative value.</p>
                  </>
                ) : (
                  <p className="totals-card__line">
                    {outcome ? `${outcome.assessedCount} of ${outcome.criteriaCount} criteria recorded. No percentage is shown until every criterion has a recorded mark; unrecorded criteria are never counted as zero.` : "Record a mark on any criterion to begin. Cadence will not calculate a percentage from a partial sheet."}
                  </p>
                )}
                <div className="totals-card__actions">
                  {canFinalise ? <button type="button" className="btn btn--primary" onClick={() => { setFinaliseConfirm(false); setFinaliseReason(""); setFinaliseOpen(true); }}><Icon name="lock" size={17} /> Finalise {focusParticipant.ref}</button> : null}
                  {pending && focusParticipant ? (
                    <button type="button" className="btn btn--primary" onClick={() => navigate(`/review/${encodeURIComponent(session.id)}`)}>Review and commit amendment</button>
                  ) : null}
                </div>
              </div>
              </>
            )}
          </section>
        </main>

        <aside className="workbench__side">
          {timer ? (
            <section className="timer-card" aria-label="Session timer">
              <div className="timer-card__head"><span><Icon name="timer" size={16} /> {timer.mode === "down" ? "Countdown" : "Count up"}</span><span className="tag">{timer.status === "running" ? "Running" : timer.status === "ended" ? "Time reached" : timer.status}</span></div>
              <strong className="timer-card__display">{formatDuration(remaining)}</strong>
              <p className="hint">{timer.mode === "down" ? "Remaining" : "Elapsed"} · convenience only. It never locks the sheet or changes a mark.</p>
              <div className="timer-card__actions">
                {timer.status !== "ended" ? (
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => void timerCommand("toggle")} disabled={busy || !isOpen}>
                    <Icon name={timer.status === "running" ? "pause" : "play"} size={16} /> {timer.status === "running" ? "Pause" : timer.status === "idle" ? "Start" : "Resume"}
                  </button>
                ) : null}
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => void timerCommand("reset")} disabled={busy || !isOpen}><Icon name="reset" size={16} /> Reset</button>
              </div>
            </section>
          ) : (
            <section className="timer-card timer-card--off">
              <div className="timer-card__head"><span><Icon name="timer" size={16} /> No timer</span></div>
              <p className="hint">This session was created without a timer. Timers are optional and can be chosen when setting up another session.</p>
            </section>
          )}

          <section className="notes-card" aria-label="Notes and feedback">
            <div className="notes-card__head">
              <h2>Notes &amp; feedback</h2>
              <span className="tag">{pending ? "Amendment draft" : focusParticipant.ref}</span>
            </div>
            <label className="field">
              <span><Icon name="shield" size={14} /> Private evidence note</span>
              <textarea rows={4} maxLength={1500} value={notePrivate} onChange={(e) => setNotePrivate(e.target.value)} disabled={!canEdit} placeholder="What did you see or hear? Kept private — never in reports or class CSV." />
              <small className="hint">{notePrivate.length}/1500 · stays on this device and in full backups; excluded from student reports and class CSV.</small>
            </label>
            <label className="field">
              <span><Icon name="note" size={14} /> Feedback for the student</span>
              <textarea rows={6} maxLength={2000} value={notePublic} onChange={(e) => setNotePublic(e.target.value)} disabled={!canEdit} placeholder="Plain, specific feedback the learner can act on. Included only in a finalised student report." />
              <small className="hint">{notePublic.length}/2000 · appears in this candidate’s finalised HTML report only if you export it.</small>
            </label>
            <button type="button" className="btn btn--primary btn--full" onClick={() => void saveNotes()} disabled={!canEdit || busy}>
              <Icon name="check" size={17} /> {busy ? "Saving…" : "Save notes"}
            </button>
            <p className="hint">Notes are saved only when you press Save notes. Changing candidate before saving discards unsaved text in this box.</p>
          </section>
        </aside>
      </div>

      {turnModal ? (
        <TurnModal
          session={session}
          presetParticipantId={turnModal.forParticipant}
          busy={busy}
          onClose={() => setTurnModal(null)}
          onStart={async (command) => { const ok = await commit(command); if (ok) { setTurnModal(null); setFocusId(command.participants[0] ?? focusId); notify("Turn started. Only candidates in this turn can receive live marks.", "success"); } }}
        />
      ) : null}

      {finaliseOpen && focusParticipant && session ? (
        <Modal title={`Finalise ${focusParticipant.ref}?`} onClose={() => { if (!busy) setFinaliseOpen(false); }} footer={
          <>
            <button type="button" className="btn btn--quiet" onClick={() => setFinaliseOpen(false)} disabled={busy}>Not yet</button>
            <button type="button" className="btn btn--primary" onClick={() => void confirmFinalise()} disabled={!finaliseConfirm || busy}><Icon name="lock" size={17} /> {busy ? "Finalising…" : "Finalise and lock"}</button>
          </>
        }>
          <p><strong>{focusParticipant.displayLabel}</strong> · {focusParticipant.ref}</p>
          {outcome?.complete ? (
            <div className="finalise-summary">
              <div><span>Exact total</span><strong>{formatBps(outcome.displayBps)}</strong><small>{outcome.fraction.n} / {outcome.fraction.d}</small></div>
              <ul>
                {session.rubric.criteria.map((c) => {
                  const e = workingDraft?.marks[c.id];
                  return <li key={c.id}><span>{c.title}</span><strong>{e && e.state === "scored" ? ticksToPointsString(e.ticks) : "—"} / {ticksToPointsString(c.maxTicks)}</strong></li>;
                })}
              </ul>
            </div>
          ) : null}
          <label className="field"><span>Reason (only needed when replacing a voided final)</span>
            <input value={finaliseReason} maxLength={500} onChange={(e) => setFinaliseReason(e.target.value)} placeholder="e.g. Re-entered after voiding from observed evidence" />
          </label>
          <label className="check check--ack">
            <input type="checkbox" checked={finaliseConfirm} onChange={(e) => setFinaliseConfirm(e.target.checked)} />
            <span><strong>I confirm these marks reflect observed evidence and are my professional judgement.</strong> Finalising locks this record. A later change requires a reason and creates a new revision; the original stays in history.</span>
          </label>
          <p className="hint">Finalisation affects only {focusParticipant.ref}. It never fills missing marks, changes a partner’s sheet or closes the session.</p>
        </Modal>
      ) : null}

      {conflict ? (
        <Modal title="This session changed elsewhere" onClose={() => { /* must resolve explicitly */ }} footer={
          <>
            <button type="button" className="btn btn--quiet" onClick={() => navigate(`/review/${encodeURIComponent(session.id)}`)}>Go to review</button>
            <button type="button" className="btn btn--primary" onClick={acceptConflict}>Load latest saved version</button>
          </>
        } tone="danger">
          <p>{conflict.message}</p>
          <p>Your last change was <strong>not applied</strong>. Nothing was overwritten. Load the latest saved version, check the sheet, then enter the change again if it is still needed.</p>
          <p className="hint">Latest saved revision: {conflict.current.stateRevision} · updated {formatDateTime(conflict.current.updatedAt)}</p>
        </Modal>
      ) : null}
    </div>
  );
}

function TurnModal({ session, presetParticipantId, busy, onClose, onStart }: {
  session: Session;
  presetParticipantId?: string;
  busy: boolean;
  onClose: () => void;
  onStart: (command: Extract<Command, { kind: "setTurn" }>) => Promise<void>;
}) {
  const sorted = [...session.participants].sort((a, b) => a.rosterIndex - b.rosterIndex);
  const [firstId, setFirstId] = useState(presetParticipantId ?? session.focusParticipantId ?? sorted[0]?.id ?? "");
  const [secondId, setSecondId] = useState("");
  const [taskLabel, setTaskLabel] = useState(session.turns.find((t) => t.id === session.activeTurnId)?.taskLabel ?? session.taskLabel ?? "");
  const [localError, setLocalError] = useState<string | null>(null);
  const existingTurn = session.turns.find((t) => t.id === session.activeTurnId);

  async function start() {
    setLocalError(null);
    if (!firstId) { setLocalError("Choose the first candidate for this turn."); return; }
    if (secondId && secondId === firstId) { setLocalError("A candidate cannot occupy both panels."); return; }
    const participants = session.mode === "pair" && secondId ? [firstId, secondId] : [firstId];
    const command: Extract<Command, { kind: "setTurn" }> = {
      kind: "setTurn", participants,
      ...(taskLabel.trim() ? { taskLabel: taskLabel.trim() } : {}),
      ...(session.timer ? { timer: { mode: session.timer.mode, durationMs: session.timer.durationMs } } : {}),
    };
    try {
      // Validate locally with the pure transition first so the dialog can show the exact message.
      const { applyCommand } = await import("../domain/transitions");
      applyCommand(session, command, { operationId: "op_local_check", at: new Date().toISOString(), newId: (prefix) => `${prefix}_local` });
    } catch (caught) {
      setLocalError(caught instanceof TransitionError ? caught.message : caught instanceof Error ? caught.message : "The turn could not be started.");
      return;
    }
    await onStart(command);
  }

  return (
    <Modal title={existingTurn && !existingTurn.endedAt ? "Start a new turn?" : "Start a turn"} onClose={() => { if (!busy) onClose(); }} footer={
      <>
        <button type="button" className="btn btn--quiet" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="button" className="btn btn--primary" onClick={() => void start()} disabled={busy}><Icon name="play" size={17} /> {existingTurn && !existingTurn.endedAt ? "End current and start" : "Start turn"}</button>
      </>
    }>
      {existingTurn && !existingTurn.endedAt ? <p className="notice notice--info">The active turn will end and its timer will pause. No marks or notes are changed.</p> : null}
      <ErrorList errors={localError ? [localError] : []} />
      <div className="field-grid field-grid--2">
        <label className="field"><span>{session.mode === "pair" ? "Candidate A (panel A)" : "Candidate"}</span>
          <select value={firstId} onChange={(e) => setFirstId(e.target.value)}>
            {sorted.map((p) => <option key={p.id} value={p.id}>{p.ref} · {p.displayLabel} ({statusLabel(candidateStatus(session.records[p.id], session.rubric))})</option>)}
          </select>
        </label>
        {session.mode === "pair" ? (
          <label className="field"><span>Candidate B (panel B, optional)</span>
            <select value={secondId} onChange={(e) => setSecondId(e.target.value)}>
              <option value="">No second candidate — individual turn</option>
              {sorted.filter((p) => p.id !== firstId).map((p) => <option key={p.id} value={p.id}>{p.ref} · {p.displayLabel} ({statusLabel(candidateStatus(session.records[p.id], session.rubric))})</option>)}
            </select>
          </label>
        ) : null}
      </div>
      <label className="field"><span>Task label (optional)</span><input value={taskLabel} maxLength={150} onChange={(e) => setTaskLabel(e.target.value)} placeholder="What are these candidates being asked to do?" /></label>
      <p className="hint">Each panel keeps its own independent draft. You can switch between candidates freely; finalising one never finalises the other. {session.timer ? "The session timer will reset to zero for the new turn." : ""}</p>
    </Modal>
  );
}
