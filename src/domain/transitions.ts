import { computeResultFromMarks, evaluateDraft, ticksToPointsString } from "./score";
import { createTimer } from "./timer";
import type {
  AuditEventDraft,
  CandidateRecord,
  CandidateStatus,
  CompleteScore,
  CriterionEntry,
  DraftRecord,
  FinalRecord,
  Id,
  JsonValue,
  MutationResult,
  Participant,
  RubricRevision,
  Session,
  SessionMode,
  TimerSnapshot,
} from "./types";
import { BPS_DENOMINATOR, LIMITS, emptyRecord } from "./types";
import { validateRubric, textError } from "./validate";

export class TransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TransitionError";
  }
}

export type CommandContext = { operationId: string; at: string; newId: (prefix: string) => Id };

export type Command =
  | { kind: "setTurn"; participants: Id[]; taskLabel?: string; timer?: { mode: "up" | "down"; durationMs?: number } | null }
  | { kind: "setFocus"; participantId?: Id; criterionId?: Id }
  | { kind: "scoreSet"; participantId: Id; criterionId: Id; ticks: number | null; amendment?: boolean }
  | { kind: "noteSet"; participantId: Id; field: "privateNote" | "publicFeedback"; value: string; selectedSnippetIds?: Id[]; amendment?: boolean }
  | { kind: "defer"; participantId: Id }
  | { kind: "finalise"; participantId: Id; reason?: string }
  | { kind: "beginAmendment"; participantId: Id; reason: string }
  | { kind: "cancelAmendment"; participantId: Id }
  | { kind: "commitAmendment"; participantId: Id }
  | { kind: "voidFinal"; participantId: Id; reason: string; target: "unassessed" | "absent" | "excused"; nonGradedReason?: string }
  | { kind: "setNonGraded"; participantId: Id; state: "absent" | "excused"; reason: string; discardDraftReason?: string }
  | { kind: "correctStatus"; participantId: Id; reason: string }
  | { kind: "addParticipants"; participants: Participant[] }
  | { kind: "removeParticipant"; participantId: Id }
  | { kind: "close"; acknowledgeIncomplete: boolean }
  | { kind: "reopen" }
  | { kind: "timer"; timer: TimerSnapshot | null; timerOnly?: boolean };

export type NewSessionInput = {
  id: Id;
  title: string;
  mode: SessionMode;
  taskLabel?: string;
  rubric: RubricRevision;
  participants: Participant[];
  isDemo?: boolean;
  starterAcknowledged?: boolean;
  timer?: { mode: "up" | "down"; durationMs?: number } | null;
  at: string;
  firstTurnId?: Id;
};

function clone<T>(value: T): T {
  return structuredClone(value);
}

function requireOpen(session: Session): void {
  if (session.status !== "open" && session.status !== "correction") {
    throw new TransitionError("This session is closed. Reopen it for correction before changing records.");
  }
}

function requireParticipant(session: Session, participantId: Id): Participant {
  const participant = session.participants.find((p) => p.id === participantId);
  if (!participant) throw new TransitionError("That candidate is not in this session roster.");
  return participant;
}

function recordFor(session: Session, participantId: Id): CandidateRecord {
  requireParticipant(session, participantId);
  const existing = session.records[participantId];
  if (existing) return existing;
  const created = emptyRecord(participantId);
  session.records[participantId] = created;
  return created;
}

function activeTurn(session: Session) {
  return session.turns.find((t) => t.id === session.activeTurnId);
}

function inActiveTurn(session: Session, participantId: Id): boolean {
  return activeTurn(session)?.participants.includes(participantId) ?? false;
}

function makeDraft(session: Session, participantId: Id, at: string, source?: { marks: Record<Id, number>; privateNote: string; publicFeedback: string }): DraftRecord {
  const marks: Record<Id, CriterionEntry> = {};
  for (const criterion of session.rubric.criteria) {
    const tick = source?.marks[criterion.id];
    marks[criterion.id] = tick === undefined ? { state: "unassessed" } : { state: "scored", ticks: tick };
  }
  return {
    participantId,
    marks,
    privateNote: source?.privateNote ?? "",
    publicFeedback: source?.publicFeedback ?? "",
    selectedSnippetIds: [],
    updatedAt: at,
  };
}

function reasonError(reason: string, label = "A reason"): string | null {
  return textError(reason, label, 1, 500, { multiline: true }) ?? (reason.trim().length === 0 ? `${label} is required.` : null);
}

function event(type: AuditEventDraft["type"], before: JsonValue | undefined, after: JsonValue | undefined, extra: Partial<AuditEventDraft> = {}): AuditEventDraft {
  return {
    type,
    ...(before !== undefined ? { before } : {}),
    ...(after !== undefined ? { after } : {}),
    ...extra,
  };
}

function scoreAuditValue(entry: CriterionEntry | undefined): JsonValue {
  return entry && entry.state === "scored" ? entry.ticks : null;
}

function cloneDraftForAmendment(draft: DraftRecord, participantId: Id, at: string): DraftRecord {
  const next = clone(draft);
  next.participantId = participantId;
  next.updatedAt = at;
  return next;
}

export function createSession(input: NewSessionInput): { session: Session; events: AuditEventDraft[] } {
  const errors: string[] = [];
  const titleErr = textError(input.title, "Session title", 1, 150);
  if (titleErr) errors.push(titleErr);
  if (input.taskLabel !== undefined) {
    const taskErr = textError(input.taskLabel, "Task label", 0, 150);
    if (taskErr) errors.push(taskErr);
  }
  if (input.mode !== "individual" && input.mode !== "pair") errors.push("Session mode must be individual or pair.");
  const validation = validateRubric(input.rubric);
  if (!validation.valid) errors.push(...validation.errors);
  if (input.participants.length < 1 || input.participants.length > LIMITS.participantsPerSession) errors.push(`A session needs 1–${LIMITS.participantsPerSession} candidates.`);
  const refs = new Set<string>();
  const ids = new Set<string>();
  for (const p of input.participants) {
    const refErr = textError(p.ref, "Candidate reference", 1, 64);
    const labelErr = textError(p.displayLabel, "Candidate display label", 1, 80);
    if (refErr) errors.push(refErr);
    if (labelErr) errors.push(labelErr);
    const folded = p.ref.trim().toLocaleLowerCase("en-GB");
    if (refs.has(folded)) errors.push(`Duplicate candidate reference “${p.ref}”.`);
    if (ids.has(p.id)) errors.push("Participant IDs must be unique.");
    refs.add(folded);
    ids.add(p.id);
  }
  if (input.rubric.review === "draft_review_pending" && !input.starterAcknowledged && !input.isDemo) {
    errors.push("Acknowledge that the draft rubric needs teacher review before starting a real assessment.");
  }
  if (input.timer && input.timer.mode === "down" && (!Number.isFinite(input.timer.durationMs) || (input.timer.durationMs ?? 0) <= 0 || (input.timer.durationMs ?? 0) > 24 * 60 * 60 * 1000)) {
    errors.push("Countdown duration must be greater than zero and no more than 24 hours.");
  }
  if (errors.length > 0) throw new TransitionError(errors[0]!);

  const participants = input.participants.map((p, index) => ({ ...p, ref: p.ref.trim(), displayLabel: p.displayLabel.trim(), rosterIndex: index }));
  const records: Record<Id, CandidateRecord> = {};
  for (const p of participants) records[p.id] = emptyRecord(p.id);
  const timer = input.timer ? createTimer(input.timer.mode, input.timer.durationMs, input.at) : undefined;
  const session: Session = {
    id: input.id,
    title: input.title.trim(),
    mode: input.mode,
    ...(input.taskLabel?.trim() ? { taskLabel: input.taskLabel.trim() } : {}),
    rubric: clone(input.rubric),
    status: "open",
    stateRevision: 1,
    nextAuditSequence: 2,
    participants,
    records,
    turns: [],
    ...(timer ? { timer } : {}),
    createdAt: input.at,
    updatedAt: input.at,
    ...(input.isDemo ? { isDemo: true } : {}),
    ...(input.starterAcknowledged ? { starterAcknowledgedAt: input.at } : {}),
  };
  const events: AuditEventDraft[] = [
    event("session_started", undefined, { title: session.title, mode: session.mode, rubricRevisionId: session.rubric.id, participants: participants.length, isDemo: Boolean(session.isDemo) }),
  ];
  if (input.rubric.review === "draft_review_pending" && input.starterAcknowledged) {
    events.push(event("rubric_acknowledged", undefined, { rubricRevisionId: session.rubric.id, review: session.rubric.review }));
  }
  session.nextAuditSequence = events.length + 1;
  return { session, events };
}

function applySetTurn(session: Session, command: Extract<Command, { kind: "setTurn" }>, ctx: CommandContext): MutationResult {
  requireOpen(session);
  const ids = command.participants;
  const max = session.mode === "individual" ? 1 : 2;
  if (ids.length < 1 || ids.length > max) {
    throw new TransitionError(session.mode === "individual" ? "Select one candidate for an individual turn." : "Select one candidate (individual fallback) or two distinct candidates.");
  }
  if (new Set(ids).size !== ids.length) throw new TransitionError("The same candidate cannot occupy both pair panels.");
  for (const id of ids) requireParticipant(session, id);
  const taskLabel = command.taskLabel?.trim() ?? "";
  const taskErr = textError(taskLabel, "Task label", 0, 150);
  if (taskErr) throw new TransitionError(taskErr);
  const existingTurn = activeTurn(session);
  if (existingTurn && !existingTurn.endedAt) {
    existingTurn.endedAt = ctx.at;
    if (existingTurn.timer) existingTurn.timer = { ...existingTurn.timer, status: existingTurn.timer.status === "running" ? "paused" : existingTurn.timer.status, checkpointAt: ctx.at };
  }
  const timer = command.timer ? createTimer(command.timer.mode, command.timer.durationMs, ctx.at) : undefined;
  const turnId = ctx.newId("turn");
  if (command.timer?.mode === "down" && (!Number.isFinite(command.timer.durationMs) || (command.timer.durationMs ?? 0) <= 0)) throw new TransitionError("Countdown duration must be greater than zero.");
  const participants: [Id] | [Id, Id] = ids.length === 2 ? [ids[0]!, ids[1]!] : [ids[0]!];
  session.turns.push({ id: turnId, participants, ...(taskLabel ? { taskLabel } : {}), startedAt: ctx.at, ...(timer ? { timer } : {}) });
  // The session-level task label mirrors the current turn so reports and exports can show it.
  if (taskLabel) session.taskLabel = taskLabel;
  else delete session.taskLabel;
  session.activeTurnId = turnId;
  session.focusParticipantId = participants[0];
  session.activeCriterionId = session.rubric.criteria[0]?.id;
  session.timer = timer;
  return {
    session,
    event: event("turn_started", existingTurn && existingTurn.participants.length > 0 ? { turnId: existingTurn.id, participants: existingTurn.participants } : undefined, { turnId, participants, ...(taskLabel ? { taskLabel } : {}) }, {}),
  };
}

function applyScore(session: Session, participantId: Id, criterionId: Id, ticks: number | null, amendment: boolean, ctx: CommandContext): MutationResult {
  requireOpen(session);
  const criterion = session.rubric.criteria.find((c) => c.id === criterionId);
  if (!criterion) throw new TransitionError("That criterion does not belong to the frozen rubric.");
  const record = recordFor(session, participantId);
  if (ticks !== null) {
    if (!Number.isInteger(ticks) || ticks < 0 || ticks > criterion.maxTicks || ticks % criterion.stepTicks !== 0) {
      const step = criterion.stepTicks === 4 ? "whole" : criterion.stepTicks === 2 ? "half" : "quarter";
      throw new TransitionError(`Enter a mark from 0 to ${ticksToPointsString(criterion.maxTicks)} in ${step}-point steps.`);
    }
  }
  let draft: DraftRecord;
  if (amendment) {
    if (!record.pendingAmendment) throw new TransitionError("There is no pending amendment for this candidate.");
    draft = record.pendingAmendment.draft;
  } else {
    if (record.pendingAmendment) throw new TransitionError("An amendment is pending. Continue it from the amendment review.");
    if (record.latestFinalId) throw new TransitionError("This record is finalised and locked. Start a reasoned amendment to change it.");
    if (record.nonGraded) throw new TransitionError("This candidate is marked absent or excused. Correct that status before adding marks.");
    if (!inActiveTurn(session, participantId)) throw new TransitionError("Select this candidate in the active turn before entering a live mark.");
    draft = record.draft ?? (record.draft = makeDraft(session, participantId, ctx.at));
  }
  const before = draft.marks[criterionId];
  draft.marks[criterionId] = ticks === null ? { state: "unassessed" } : { state: "scored", ticks };
  draft.updatedAt = ctx.at;
  return {
    session,
    event: event(ticks === null ? "score_cleared" : "score_set", scoreAuditValue(before), ticks, { participantId, criterionId }),
  };
}

function applyNote(session: Session, command: Extract<Command, { kind: "noteSet" }>, ctx: CommandContext): MutationResult {
  requireOpen(session);
  const max = command.field === "privateNote" ? 1500 : 2000;
  const value = command.value.replace(/\r\n?/g, "\n");
  const err = textError(value, command.field === "privateNote" ? "Private evidence note" : "Student feedback", 0, max, { multiline: true });
  if (err) throw new TransitionError(err);
  const record = recordFor(session, command.participantId);
  let draft: DraftRecord;
  if (command.amendment) {
    if (!record.pendingAmendment) throw new TransitionError("There is no pending amendment for this candidate.");
    draft = record.pendingAmendment.draft;
  } else {
    if (record.pendingAmendment) throw new TransitionError("An amendment is pending. Continue it from the amendment review.");
    if (record.latestFinalId) throw new TransitionError("This record is finalised and locked. Start a reasoned amendment to change its feedback.");
    if (record.nonGraded) throw new TransitionError("This candidate is marked absent or excused. Correct that status before adding notes.");
    if (!inActiveTurn(session, command.participantId)) throw new TransitionError("Select this candidate in the active turn before editing notes.");
    draft = record.draft ?? (record.draft = makeDraft(session, command.participantId, ctx.at));
  }
  const beforeLength = draft[command.field].length;
  draft[command.field] = value;
  if (command.selectedSnippetIds) draft.selectedSnippetIds = [...new Set(command.selectedSnippetIds)];
  draft.updatedAt = ctx.at;
  return {
    session,
    event: event("note_updated", { field: command.field, length: beforeLength }, { field: command.field, length: value.length, ...(command.selectedSnippetIds ? { selectedSnippetIds: draft.selectedSnippetIds } : {}) }, { participantId: command.participantId }),
  };
}

function latestFinal(record: CandidateRecord): FinalRecord | undefined {
  return record.latestFinalId ? record.finals.find((f) => f.id === record.latestFinalId) : undefined;
}

export function currentFinal(record: CandidateRecord): FinalRecord | undefined {
  return latestFinal(record);
}

function applyFinalise(session: Session, command: Extract<Command, { kind: "finalise" }>, ctx: CommandContext): MutationResult {
  requireOpen(session);
  const record = recordFor(session, command.participantId);
  if (record.pendingAmendment) throw new TransitionError("Commit or cancel the pending amendment before finalising.");
  if (record.latestFinalId) throw new TransitionError("This record is already finalised. Start a reasoned amendment to change it.");
  if (record.nonGraded) throw new TransitionError("Absent or excused candidates do not receive a score.");
  if (!record.draft) throw new TransitionError("No draft marks exist for this candidate.");
  const outcome = evaluateDraft(session.rubric, record.draft.marks);
  if (!outcome.complete) throw new TransitionError(`${outcome.criteriaCount - outcome.assessedCount} criteria still have no recorded mark. Finalisation needs every criterion.`);
  const lastFinal = record.finals[record.finals.length - 1];
  if (lastFinal) {
    const err = reasonError(command.reason ?? "", "A reason for the replacement final");
    if (err) throw new TransitionError(err);
  }
  const finalId = ctx.newId("final");
  const revision = record.finals.reduce((max, f) => Math.max(max, f.revision), 0) + 1;
  const final: FinalRecord = {
    id: finalId,
    participantId: command.participantId,
    rubricRevisionId: session.rubric.id,
    revision,
    ...(lastFinal ? { supersedes: lastFinal.id, reason: command.reason!.trim() } : {}),
    approvedMarks: Object.fromEntries(Object.entries(record.draft.marks).map(([id, entry]) => [id, entry.state === "scored" ? entry.ticks : -1])),
    result: outcome.result,
    privateNote: record.draft.privateNote,
    studentFeedback: record.draft.publicFeedback,
    finalisedAt: ctx.at,
  };
  const before: JsonValue = { draftMarks: Object.fromEntries(session.rubric.criteria.map((c) => [c.id, scoreAuditValue(record.draft!.marks[c.id])])) };
  record.finals.push(final);
  record.latestFinalId = finalId;
  delete record.draft;
  return {
    session,
    event: event("finalised", before, { finalId, revision, supersedes: lastFinal?.id ?? null, result: outcome.result as unknown as JsonValue, ...(command.reason ? { reason: command.reason.trim() } : {}) }, { participantId: command.participantId, ...(command.reason ? { reason: command.reason.trim() } : {}) }),
  };
}

function applyBeginAmendment(session: Session, command: Extract<Command, { kind: "beginAmendment" }>, ctx: CommandContext): MutationResult {
  requireOpen(session);
  const record = recordFor(session, command.participantId);
  if (record.pendingAmendment) throw new TransitionError("An amendment is already pending for this candidate.");
  const final = latestFinal(record);
  if (!final) throw new TransitionError("Only a currently finalised record can be amended. Void history is corrected by a new independent final.");
  const err = reasonError(command.reason, "An amendment reason");
  if (err) throw new TransitionError(err);
  const draft = makeDraft(session, command.participantId, ctx.at, { marks: final.approvedMarks, privateNote: final.privateNote, publicFeedback: final.studentFeedback });
  record.pendingAmendment = { basedOn: final.id, draft: cloneDraftForAmendment(draft, command.participantId, ctx.at), reason: command.reason.trim(), startedAt: ctx.at };
  return {
    session,
    event: event("amendment_started", { finalId: final.id, revision: final.revision }, { basedOn: final.id, reason: command.reason.trim() }, { participantId: command.participantId, reason: command.reason.trim() }),
  };
}

function applyCancelAmendment(session: Session, participantId: Id): MutationResult {
  requireOpen(session);
  const record = recordFor(session, participantId);
  const pending = record.pendingAmendment;
  if (!pending) throw new TransitionError("There is no pending amendment to cancel.");
  delete record.pendingAmendment;
  return {
    session,
    event: event("amendment_cancelled", { basedOn: pending.basedOn, reason: pending.reason }, { currentFinalUnchanged: pending.basedOn }, { participantId }),
  };
}

function applyCommitAmendment(session: Session, participantId: Id, ctx: CommandContext): MutationResult {
  requireOpen(session);
  const record = recordFor(session, participantId);
  const pending = record.pendingAmendment;
  if (!pending) throw new TransitionError("There is no pending amendment to commit.");
  const base = latestFinal(record);
  if (!base || base.id !== pending.basedOn) throw new TransitionError("The amendment no longer matches the current final record.");
  const outcome = evaluateDraft(session.rubric, pending.draft.marks);
  if (!outcome.complete) throw new TransitionError("Every criterion needs a mark before this amendment can be finalised.");
  const finalId = ctx.newId("final");
  const revision = record.finals.reduce((max, f) => Math.max(max, f.revision), 0) + 1;
  const final: FinalRecord = {
    id: finalId,
    participantId,
    rubricRevisionId: session.rubric.id,
    revision,
    supersedes: base.id,
    reason: pending.reason,
    approvedMarks: Object.fromEntries(Object.entries(pending.draft.marks).map(([id, entry]) => [id, entry.state === "scored" ? entry.ticks : -1])),
    result: outcome.result,
    privateNote: pending.draft.privateNote,
    studentFeedback: pending.draft.publicFeedback,
    finalisedAt: ctx.at,
  };
  record.finals.push(final);
  record.latestFinalId = finalId;
  delete record.pendingAmendment;
  return {
    session,
    event: event("amendment_finalised", { finalId: base.id, revision: base.revision, result: base.result as unknown as JsonValue }, { finalId, revision, supersedes: base.id, reason: pending.reason, result: outcome.result as unknown as JsonValue }, { participantId, reason: pending.reason }),
  };
}

function applyVoidFinal(session: Session, command: Extract<Command, { kind: "voidFinal" }>, ctx: CommandContext): MutationResult {
  requireOpen(session);
  const record = recordFor(session, command.participantId);
  if (record.pendingAmendment) throw new TransitionError("Cancel or commit the pending amendment before voiding this final.");
  const final = latestFinal(record);
  if (!final) throw new TransitionError("There is no current final to void.");
  const err = reasonError(command.reason, "A void reason");
  if (err) throw new TransitionError(err);
  if (command.target !== "unassessed" && command.target !== "absent" && command.target !== "excused") throw new TransitionError("Choose whether the record returns to unassessed, absent or excused.");
  const eventId = ctx.newId("void");
  record.voids.push({ finalId: final.id, at: ctx.at, reason: command.reason.trim(), eventId });
  delete record.latestFinalId;
  delete record.draft;
  if (command.target === "unassessed") {
    delete record.nonGraded;
  } else {
    const reason = command.nonGradedReason?.trim() || command.reason.trim();
    record.nonGraded = { state: command.target, reason, at: ctx.at };
  }
  return {
    session,
    event: event("final_voided", { finalId: final.id, revision: final.revision, result: final.result as unknown as JsonValue }, { finalId: final.id, currentState: command.target, ...(command.target !== "unassessed" ? { statusReason: record.nonGraded?.reason } : {}) }, { participantId: command.participantId, reason: command.reason.trim() }),
  };
}

function applySetNonGraded(session: Session, command: Extract<Command, { kind: "setNonGraded" }>, ctx: CommandContext): MutationResult {
  requireOpen(session);
  const record = recordFor(session, command.participantId);
  if (record.latestFinalId) throw new TransitionError("A finalised record cannot be marked absent or excused directly. Use Void final for correction with a reason.");
  if (record.pendingAmendment) throw new TransitionError("Cancel or commit the pending amendment first.");
  const statusBefore: JsonValue = record.nonGraded ? record.nonGraded.state : null;
  if (record.nonGraded) throw new TransitionError(`This candidate is already marked ${record.nonGraded.state}. Correct that status to unassessed with a reason before changing it.`);
  const err = reasonError(command.reason, "A status reason");
  if (err) throw new TransitionError(err);
  const hadDraft = Boolean(record.draft);
  if (hadDraft) {
    const discardErr = reasonError(command.discardDraftReason ?? "", "A reason for discarding the draft");
    if (discardErr) throw new TransitionError(discardErr);
  }
  const before: JsonValue = { nonGraded: statusBefore, hadDraft };
  delete record.draft;
  record.nonGraded = { state: command.state, reason: command.reason.trim(), at: ctx.at };
  return {
    session,
    event: event("status_set", before, { status: command.state, reason: command.reason.trim(), draftDiscarded: hadDraft, ...(hadDraft ? { discardReason: command.discardDraftReason?.trim() } : {}) }, { participantId: command.participantId, reason: command.reason.trim() }),
  };
}

function applyCorrectStatus(session: Session, command: Extract<Command, { kind: "correctStatus" }>): MutationResult {
  requireOpen(session);
  const record = recordFor(session, command.participantId);
  if (!record.nonGraded) throw new TransitionError("This candidate has no absent or excused status to correct.");
  const err = reasonError(command.reason, "A status correction reason");
  if (err) throw new TransitionError(err);
  const previous = record.nonGraded;
  delete record.nonGraded;
  return {
    session,
    event: event("status_corrected", { status: previous.state, reason: previous.reason }, { status: "unassessed", reason: command.reason.trim() }, { participantId: command.participantId, reason: command.reason.trim() }),
  };
}

function applyAddParticipants(session: Session, participants: Participant[]): MutationResult {
  requireOpen(session);
  if (participants.length === 0) throw new TransitionError("No candidates were supplied.");
  if (session.participants.length + participants.length > LIMITS.participantsPerSession) throw new TransitionError(`A session can hold at most ${LIMITS.participantsPerSession} candidates.`);
  const refs = new Set(session.participants.map((p) => p.ref.trim().toLocaleLowerCase("en-GB")));
  const ids = new Set(session.participants.map((p) => p.id));
  let rosterIndex = session.participants.reduce((max, p) => Math.max(max, p.rosterIndex), -1) + 1;
  for (const p of participants) {
    const refErr = textError(p.ref, "Candidate reference", 1, 64);
    const labelErr = textError(p.displayLabel, "Candidate display label", 1, 80);
    if (refErr || labelErr) throw new TransitionError(refErr ?? labelErr!);
    const folded = p.ref.trim().toLocaleLowerCase("en-GB");
    if (refs.has(folded)) throw new TransitionError(`Reference “${p.ref}” already exists.`);
    if (ids.has(p.id)) throw new TransitionError("Participant IDs must be unique.");
    refs.add(folded);
    ids.add(p.id);
  }
  const beforeCount = session.participants.length;
  for (const p of participants) {
    const next = { ...p, ref: p.ref.trim(), displayLabel: p.displayLabel.trim(), rosterIndex: rosterIndex++ };
    session.participants.push(next);
    session.records[next.id] = emptyRecord(next.id);
  }
  return { session, event: event("roster_added", { participantCount: beforeCount }, { participantCount: session.participants.length, addedRefs: participants.map((p) => p.ref.trim()) }) };
}

export function hasAnyScoring(session: Session): boolean {
  return Object.values(session.records).some((r) => r.finals.length > 0 || r.voids.length > 0 || r.pendingAmendment || (r.draft && Object.values(r.draft.marks).some((entry) => entry.state === "scored")));
}

function applyRemoveParticipant(session: Session, participantId: Id): MutationResult {
  requireOpen(session);
  requireParticipant(session, participantId);
  if (hasAnyScoring(session)) throw new TransitionError("Candidates can only be removed before the first mark is recorded. After that, use an explicit absent or excused status with a reason.");
  if (inActiveTurn(session, participantId)) throw new TransitionError("Change the active turn before removing a candidate from it.");
  const record = session.records[participantId];
  if (record && record.draft) throw new TransitionError("This candidate has a draft. Remove it only before any notes or marks are recorded.");
  const participant = session.participants.find((p) => p.id === participantId)!;
  session.participants = session.participants.filter((p) => p.id !== participantId);
  delete session.records[participantId];
  return { session, event: event("roster_removed", { ref: participant.ref, displayLabel: participant.displayLabel }, { participantCount: session.participants.length, ref: participant.ref }) };
}

export type StatusCounts = {
  total: number; unassessed: number; in_progress: number; ready: number; finalised: number; absent: number; excused: number; pendingAmendments: number; historicalVoids: number;
};

export function candidateStatus(record: CandidateRecord | undefined, rubric: RubricRevision): CandidateStatus {
  if (!record) return "unassessed";
  if (record.latestFinalId) return "finalised";
  if (record.nonGraded) return record.nonGraded.state;
  if (!record.draft) return "unassessed";
  const outcome = evaluateDraft(rubric, record.draft.marks);
  return outcome.complete ? "ready" : "in_progress";
}

export function countStatuses(session: Session): StatusCounts {
  const counts: StatusCounts = { total: session.participants.length, unassessed: 0, in_progress: 0, ready: 0, finalised: 0, absent: 0, excused: 0, pendingAmendments: 0, historicalVoids: 0 };
  for (const p of session.participants) {
    const record = session.records[p.id];
    counts[candidateStatus(record, session.rubric)] += 1;
    if (record?.pendingAmendment) counts.pendingAmendments += 1;
    counts.historicalVoids += record?.voids.length ?? 0;
  }
  return counts;
}

function applyClose(session: Session, acknowledgeIncomplete: boolean, ctx: CommandContext): MutationResult {
  if (session.status !== "open" && session.status !== "correction") throw new TransitionError("This session is already closed.");
  const counts = countStatuses(session);
  const unresolved = counts.total - counts.finalised - counts.absent - counts.excused;
  if ((unresolved > 0 || counts.pendingAmendments > 0) && !acknowledgeIncomplete) {
    throw new TransitionError(`${unresolved} candidates are not finalised/absent/excused and ${counts.pendingAmendments} amendments are pending. Acknowledge incompleteness to close without filling values.`);
  }
  session.status = "closed";
  session.closedAt = ctx.at;
  session.closeAcknowledgedIncomplete = unresolved > 0 || counts.pendingAmendments > 0;
  return {
    session,
    event: event("session_closed", undefined, { counts: counts as unknown as JsonValue, acknowledgedIncomplete: session.closeAcknowledgedIncomplete }),
  };
}

function applyReopen(session: Session): MutationResult {
  if (session.status !== "closed") throw new TransitionError("Only a closed session can be reopened for correction.");
  session.status = "correction";
  delete session.closedAt;
  return { session, event: event("session_reopened", undefined, { status: "correction" }) };
}

function applyTimer(session: Session, timer: TimerSnapshot | null): MutationResult {
  requireOpen(session);
  if (timer === null) {
    delete session.timer;
    const turn = activeTurn(session);
    if (turn) delete turn.timer;
  } else {
    validateTimerSnapshot(timer);
    session.timer = clone(timer);
    const turn = activeTurn(session);
    if (turn) turn.timer = clone(timer);
  }
  if (!session.timer) return { session };
  return { session };
}

export function validateTimerSnapshot(timer: TimerSnapshot): void {
  if (timer.mode !== "up" && timer.mode !== "down") throw new TransitionError("Timer mode is invalid.");
  if (timer.mode === "down" && (!Number.isFinite(timer.durationMs) || (timer.durationMs ?? 0) <= 0)) throw new TransitionError("A countdown timer needs a positive duration.");
  if (!Number.isFinite(timer.elapsedMs) || timer.elapsedMs < 0) throw new TransitionError("Timer elapsed time is invalid.");
  if (timer.mode === "down" && timer.elapsedMs > (timer.durationMs ?? 0) + 1) throw new TransitionError("Timer elapsed time exceeds its duration.");
  if (!["idle", "running", "paused", "interrupted", "ended"].includes(timer.status)) throw new TransitionError("Timer status is invalid.");
}

/**
 * Applies one validated command to a cloned session. The caller commits the returned
 * session and event in one IndexedDB transaction after checking stateRevision.
 */
export function applyCommand(sessionInput: Session, command: Command, ctx: CommandContext): MutationResult {
  const session = clone(sessionInput);
  session.updatedAt = ctx.at;
  const next = ((): MutationResult => {
    switch (command.kind) {
      case "setTurn":
        return applySetTurn(session, command, ctx);
      case "setFocus": {
        if (command.participantId !== undefined) requireParticipant(session, command.participantId);
        if (command.participantId !== undefined) session.focusParticipantId = command.participantId;
        if (command.criterionId !== undefined) {
          if (!session.rubric.criteria.some((c) => c.id === command.criterionId)) throw new TransitionError("That criterion is not in the frozen rubric.");
          session.activeCriterionId = command.criterionId;
        }
        return { session };
      }
      case "scoreSet":
        return applyScore(session, command.participantId, command.criterionId, command.ticks, Boolean(command.amendment), ctx);
      case "noteSet":
        return applyNote(session, command, ctx);
      case "defer": {
        requireOpen(session);
        const record = recordFor(session, command.participantId);
        if (!record.draft) throw new TransitionError("There is no draft to defer.");
        return { session, event: event("draft_deferred", undefined, { status: candidateStatus(record, session.rubric), updatedAt: record.draft.updatedAt }, { participantId: command.participantId }) };
      }
      case "finalise":
        return applyFinalise(session, command, ctx);
      case "beginAmendment":
        return applyBeginAmendment(session, command, ctx);
      case "cancelAmendment":
        return applyCancelAmendment(session, command.participantId);
      case "commitAmendment":
        return applyCommitAmendment(session, command.participantId, ctx);
      case "voidFinal":
        return applyVoidFinal(session, command, ctx);
      case "setNonGraded":
        return applySetNonGraded(session, command, ctx);
      case "correctStatus":
        return applyCorrectStatus(session, command);
      case "addParticipants":
        return applyAddParticipants(session, command.participants);
      case "removeParticipant":
        return applyRemoveParticipant(session, command.participantId);
      case "close":
        return applyClose(session, command.acknowledgeIncomplete, ctx);
      case "reopen":
        return applyReopen(session);
      case "timer":
        return applyTimer(session, command.timer);
    }
  })();
  if (next.event) session.nextAuditSequence = Math.max(session.nextAuditSequence, sessionInput.nextAuditSequence) + 1;
  return next;
}

/** A light command for UI amount entry that ensures exact tick values and criterion IDs are bound. */
export function isValidCompleteScore(score: CompleteScore): boolean {
  return score.fraction.n.length > 0 && score.fraction.d.length > 0 && score.displayBps >= 0 && score.displayBps <= BPS_DENOMINATOR && score.rawEarnedTicks >= 0 && score.rawEarnedTicks <= score.rawMaxTicks;
}

export function draftHasAnyContent(draft: DraftRecord | undefined): boolean {
  if (!draft) return false;
  return draft.privateNote.length > 0 || draft.publicFeedback.length > 0 || Object.values(draft.marks).some((m) => m.state === "scored");
}

export function recomputeFinal(rubric: RubricRevision, final: FinalRecord): CompleteScore {
  return computeResultFromMarks(rubric, final.approvedMarks);
}
