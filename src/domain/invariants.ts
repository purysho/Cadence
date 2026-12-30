import { computeResultFromMarks, resultMatches } from "./score";
import { validateTimerSnapshot } from "./transitions";
import type { CandidateRecord, CriterionEntry, DraftRecord, FinalRecord, Id, Participant, RubricRevision, Session, TaskTurn } from "./types";
import { LIMITS } from "./types";
import { isPlainObject, onlyKeys, textError, validateRubric } from "./validate";

export type ValidationOutcome = { valid: boolean; errors: string[] };

function check(condition: unknown, message: string, errors: string[]): void {
  if (!condition) errors.push(message);
}

function validateDraft(raw: unknown, label: string, participantId: Id, rubric: RubricRevision, errors: string[]): DraftRecord | null {
  if (!isPlainObject(raw)) {
    errors.push(`${label}: draft must be an object.`);
    return null;
  }
  onlyKeys(raw, ["participantId", "marks", "privateNote", "publicFeedback", "selectedSnippetIds", "updatedAt"], label, errors);
  const before = errors.length;
  check(raw.participantId === participantId, `${label}: participant ID mismatch.`, errors);
  check(typeof raw.updatedAt === "string" && raw.updatedAt.length > 0, `${label}: updatedAt is required.`, errors);
  for (const [key, max] of [["privateNote", 1500], ["publicFeedback", 2000]] as const) {
    const err = textError(raw[key], `${label} ${key}`, 0, max, { multiline: true });
    if (err) errors.push(`${label}: ${err}`);
  }
  if (!Array.isArray(raw.selectedSnippetIds) || raw.selectedSnippetIds.some((id) => typeof id !== "string")) {
    errors.push(`${label}: selectedSnippetIds must be a list of text IDs.`);
  }
  if (!isPlainObject(raw.marks)) {
    errors.push(`${label}: marks must be an object.`);
    return null;
  }
  const keys = Object.keys(raw.marks);
  const expected = rubric.criteria.map((c) => c.id);
  if (keys.length !== expected.length || expected.some((id) => !keys.includes(id))) errors.push(`${label}: marks must contain every frozen criterion exactly once.`);
  for (const criterion of rubric.criteria) {
    const entry = raw.marks[criterion.id];
    if (!isPlainObject(entry) || (entry.state !== "unassessed" && entry.state !== "scored")) {
      errors.push(`${label}: invalid mark state for “${criterion.title}”.`);
      continue;
    }
    if (entry.state === "scored") {
      check(typeof entry.ticks === "number" && Number.isInteger(entry.ticks) && entry.ticks >= 0 && entry.ticks <= criterion.maxTicks && entry.ticks % criterion.stepTicks === 0,
        `${label}: invalid mark for “${criterion.title}”.`, errors);
    }
  }
  if (errors.length > before) return null;
  return raw as unknown as DraftRecord;
}

function validateFinal(raw: unknown, label: string, participantId: Id, rubric: RubricRevision, errors: string[]): FinalRecord | null {
  if (!isPlainObject(raw)) {
    errors.push(`${label}: final must be an object.`);
    return null;
  }
  onlyKeys(raw, ["id", "participantId", "rubricRevisionId", "revision", "supersedes", "approvedMarks", "result", "privateNote", "studentFeedback", "finalisedAt", "reason"], label, errors);
  const before = errors.length;
  check(typeof raw.id === "string" && raw.id.length > 0, `${label}: final ID is required.`, errors);
  check(raw.participantId === participantId, `${label}: participant ID mismatch.`, errors);
  check(raw.rubricRevisionId === rubric.id, `${label}: rubric revision mismatch; historical finals must reference the frozen snapshot.`, errors);
  check(Number.isInteger(raw.revision) && (raw.revision as number) >= 1, `${label}: revision must be a positive integer.`, errors);
  check(raw.supersedes === undefined || typeof raw.supersedes === "string", `${label}: supersedes must be a final ID.`, errors);
  check((raw.revision !== 1) || raw.supersedes === undefined, `${label}: first revision cannot supersede another final.`, errors);
  if (raw.supersedes !== undefined) {
    const err = textError(raw.reason, `${label} reason`, 1, 500, { multiline: true });
    if (err) errors.push(`${label}: ${err}`);
  }
  const noteErr = textError(raw.privateNote, `${label} privateNote`, 0, 1500, { multiline: true });
  if (noteErr) errors.push(`${label}: ${noteErr}`);
  const feedbackErr = textError(raw.studentFeedback, `${label} studentFeedback`, 0, 2000, { multiline: true });
  if (feedbackErr) errors.push(`${label}: ${feedbackErr}`);
  check(typeof raw.finalisedAt === "string" && raw.finalisedAt.length > 0, `${label}: finalisedAt is required.`, errors);
  if (!isPlainObject(raw.approvedMarks)) {
    errors.push(`${label}: approvedMarks must be an object.`);
    return null;
  }
  const marks: Record<Id, number> = {};
  const keys = Object.keys(raw.approvedMarks);
  const expected = rubric.criteria.map((c) => c.id);
  if (keys.length !== expected.length || expected.some((id) => !keys.includes(id))) errors.push(`${label}: approvedMarks must contain every frozen criterion exactly once.`);
  for (const criterion of rubric.criteria) {
    const tick = raw.approvedMarks[criterion.id];
    if (typeof tick !== "number" || !Number.isInteger(tick) || tick < 0 || tick > criterion.maxTicks || tick % criterion.stepTicks !== 0) {
      errors.push(`${label}: invalid approved mark for “${criterion.title}”.`);
    } else {
      marks[criterion.id] = tick;
    }
  }
  if (errors.length > before) return null;
  try {
    const recomputed = computeResultFromMarks(rubric, marks);
    const cached = raw.result;
    if (!isPlainObject(cached) || !recomputed.complete) {
      errors.push(`${label}: result snapshot is missing.`);
    } else {
      const actual = cached as unknown as FinalRecord["result"];
      if (!resultMatches(recomputed.result, actual)) errors.push(`${label}: cached result does not match recomputation under cd-score-v1.`);
    }
  } catch (error) {
    errors.push(`${label}: result cannot be recomputed (${error instanceof Error ? error.message : "invalid data"}).`);
  }
  if (errors.length > before) return null;
  return raw as unknown as FinalRecord;
}

function validateRecord(raw: unknown, participantId: Id, rubric: RubricRevision, errors: string[]): CandidateRecord | null {
  const label = `Record ${participantId}`;
  if (!isPlainObject(raw)) {
    errors.push(`${label}: record must be an object.`);
    return null;
  }
  onlyKeys(raw, ["participantId", "draft", "finals", "latestFinalId", "voids", "nonGraded", "pendingAmendment"], label, errors);
  const before = errors.length;
  check(raw.participantId === participantId, `${label}: participant ID mismatch.`, errors);
  if (raw.draft !== undefined) validateDraft(raw.draft, `${label} draft`, participantId, rubric, errors);
  const finals: FinalRecord[] = [];
  if (!Array.isArray(raw.finals)) {
    errors.push(`${label}: finals must be a list.`);
  } else {
    const finalIds = new Set<string>();
    let previous: FinalRecord | undefined;
    raw.finals.forEach((f, index) => {
      const final = validateFinal(f, `${label} final ${index + 1}`, participantId, rubric, errors);
      if (!final) return;
      if (finalIds.has(final.id)) errors.push(`${label}: duplicate final ID “${final.id}”.`);
      finalIds.add(final.id);
      if (previous) {
        if (final.revision <= previous.revision) errors.push(`${label}: final revisions must increase in history order.`);
        if (final.supersedes !== previous.id) errors.push(`${label}: revision ${final.revision} must supersede the immediately preceding final.`);
      }
      previous = final;
      finals.push(final);
    });
  }
  if (raw.latestFinalId !== undefined) {
    if (typeof raw.latestFinalId !== "string" || !finals.some((f) => f.id === raw.latestFinalId)) errors.push(`${label}: latestFinalId does not reference a historical final.`);
    else if (finals[finals.length - 1]?.id !== raw.latestFinalId) errors.push(`${label}: latestFinalId must reference the newest final in the append-only history.`);
  }
  const voids: Array<{ finalId: string }> = [];
  if (!Array.isArray(raw.voids)) {
    errors.push(`${label}: voids must be a list.`);
  } else {
    const voided = new Set<string>();
    for (const [index, v] of raw.voids.entries()) {
      if (!isPlainObject(v)) {
        errors.push(`${label}: void ${index + 1} must be an object.`);
        continue;
      }
      onlyKeys(v, ["finalId", "at", "reason", "eventId"], `${label} void ${index + 1}`, errors);
      if (typeof v.finalId !== "string" || !finals.some((f) => f.id === v.finalId)) errors.push(`${label}: void ${index + 1} does not reference a historical final.`);
      if (typeof v.finalId === "string" && voided.has(v.finalId)) errors.push(`${label}: a final can only be voided once.`);
      if (typeof v.finalId === "string") voided.add(v.finalId);
      const err = textError(v.reason, `${label} void reason`, 1, 500, { multiline: true });
      if (err) errors.push(`${label}: ${err}`);
      check(typeof v.at === "string" && typeof v.eventId === "string" && v.eventId.length > 0, `${label}: void timestamp and event ID are required.`, errors);
      if (isPlainObject(v) && typeof v.finalId === "string") voids.push({ finalId: v.finalId });
    }
    if (typeof raw.latestFinalId === "string" && voided.has(raw.latestFinalId)) errors.push(`${label}: the current final cannot also be voided.`);
  }
  if (raw.nonGraded !== undefined) {
    if (!isPlainObject(raw.nonGraded)) errors.push(`${label}: nonGraded must be an object.`);
    else {
      onlyKeys(raw.nonGraded, ["state", "reason", "at"], `${label} nonGraded`, errors);
      if (raw.nonGraded.state !== "absent" && raw.nonGraded.state !== "excused") errors.push(`${label}: nonGraded state must be absent or excused.`);
      const err = textError(raw.nonGraded.reason, `${label} status reason`, 1, 500, { multiline: true });
      if (err) errors.push(`${label}: ${err}`);
      check(typeof raw.nonGraded.at === "string", `${label}: status timestamp is required.`, errors);
    }
    if (raw.latestFinalId !== undefined) errors.push(`${label}: absent/excused status cannot coexist with a current final.`);
  }
  if (raw.pendingAmendment !== undefined) {
    if (!isPlainObject(raw.pendingAmendment)) errors.push(`${label}: pendingAmendment must be an object.`);
    else {
      onlyKeys(raw.pendingAmendment, ["basedOn", "draft", "reason", "startedAt"], `${label} pendingAmendment`, errors);
      const base = raw.pendingAmendment.basedOn;
      if (typeof base !== "string" || base !== raw.latestFinalId) errors.push(`${label}: pending amendment must be based on the current final.`);
      const err = textError(raw.pendingAmendment.reason, `${label} amendment reason`, 1, 500, { multiline: true });
      if (err) errors.push(`${label}: ${err}`);
      validateDraft(raw.pendingAmendment.draft, `${label} amendment draft`, participantId, rubric, errors);
      check(typeof raw.pendingAmendment.startedAt === "string", `${label}: amendment start timestamp is required.`, errors);
      if (raw.latestFinalId === undefined) errors.push(`${label}: pending amendment cannot exist without a current final.`);
    }
    if (raw.draft !== undefined) errors.push(`${label}: a live draft and pending amendment cannot coexist.`);
  }
  if (errors.length > before) return null;
  return raw as unknown as CandidateRecord;
}

export function validateSession(raw: unknown, options: { requireDemoIsolation?: boolean } = {}): ValidationOutcome {
  const errors: string[] = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["Session must be an object."] };
  onlyKeys(raw, ["id", "title", "mode", "taskLabel", "rubric", "status", "stateRevision", "nextAuditSequence", "participants", "records", "turns", "activeTurnId", "focusParticipantId", "activeCriterionId", "timer", "createdAt", "updatedAt", "closedAt", "closeAcknowledgedIncomplete", "starterAcknowledgedAt", "isDemo"], "Session", errors);
  const before = errors.length;
  for (const key of ["id", "title"]) {
    const err = textError(raw[key], `Session ${key}`, 1, key === "title" ? 150 : 100);
    if (err) errors.push(err);
  }
  if (raw.taskLabel !== undefined) {
    const err = textError(raw.taskLabel, "Session taskLabel", 0, 150);
    if (err) errors.push(err);
  }
  if (raw.mode !== "individual" && raw.mode !== "pair") errors.push("Session mode must be individual or pair.");
  if (!["open", "closed", "correction"].includes(String(raw.status))) errors.push("Session status is invalid.");
  check(Number.isInteger(raw.stateRevision) && (raw.stateRevision as number) >= 1, "Session stateRevision must be a positive integer.", errors);
  check(Number.isInteger(raw.nextAuditSequence) && (raw.nextAuditSequence as number) >= 1, "Session nextAuditSequence must be a positive integer.", errors);
  check(typeof raw.createdAt === "string" && typeof raw.updatedAt === "string", "Session timestamps are required.", errors);
  if (raw.isDemo !== undefined) check(typeof raw.isDemo === "boolean", "Session isDemo must be boolean.", errors);
  if (raw.closeAcknowledgedIncomplete !== undefined) check(typeof raw.closeAcknowledgedIncomplete === "boolean", "Session close acknowledgement must be boolean.", errors);
  if (raw.closedAt !== undefined) check(typeof raw.closedAt === "string", "Session closedAt must be text.", errors);

  const rubricResult = validateRubric(raw.rubric);
  if (!rubricResult.valid || !rubricResult.rubric) {
    errors.push(...rubricResult.errors.map((e) => `Frozen rubric: ${e}`));
    return { valid: false, errors };
  }
  const rubric = rubricResult.rubric;

  const participants: Participant[] = [];
  if (!Array.isArray(raw.participants) || raw.participants.length < 1 || raw.participants.length > LIMITS.participantsPerSession) {
    errors.push(`Session must contain 1–${LIMITS.participantsPerSession} participants.`);
  } else {
    const ids = new Set<string>();
    const refs = new Set<string>();
    const indexes = new Set<number>();
    raw.participants.forEach((p, index) => {
      const label = `Participant ${index + 1}`;
      if (!isPlainObject(p)) {
        errors.push(`${label}: must be an object.`);
        return;
      }
      onlyKeys(p, ["id", "ref", "displayLabel", "rosterIndex"], label, errors);
      const idErr = textError(p.id, `${label} ID`, 1, 100);
      const refErr = textError(p.ref, `${label} reference`, 1, 64);
      const labelErr = textError(p.displayLabel, `${label} display label`, 1, 80);
      if (idErr) errors.push(idErr);
      if (refErr) errors.push(refErr);
      if (labelErr) errors.push(labelErr);
      if (typeof p.id === "string") {
        if (ids.has(p.id)) errors.push(`${label}: duplicate participant ID.`);
        ids.add(p.id);
      }
      if (typeof p.ref === "string") {
        const folded = p.ref.trim().toLocaleLowerCase("en-GB");
        if (refs.has(folded)) errors.push(`${label}: duplicate reference “${p.ref}”.`);
        refs.add(folded);
      }
      if (!Number.isInteger(p.rosterIndex) || (p.rosterIndex as number) < 0 || indexes.has(p.rosterIndex as number)) errors.push(`${label}: rosterIndex must be a unique non-negative integer.`);
      else indexes.add(p.rosterIndex as number);
      if (typeof p.id === "string" && typeof p.ref === "string" && typeof p.displayLabel === "string" && Number.isInteger(p.rosterIndex)) participants.push(p as unknown as Participant);
    });
  }

  const records = isPlainObject(raw.records) ? raw.records : null;
  if (!records) errors.push("Session records must be an object.");
  let finalCount = 0;
  const pendingByParticipant = new Map<string, boolean>();
  if (records) {
    for (const key of Object.keys(records)) {
      if (!participants.some((p) => p.id === key)) errors.push(`Record ${key}: participant is not in the roster.`);
    }
    for (const p of participants) {
      const recordRaw = records[p.id];
      if (!recordRaw) {
        errors.push(`Record ${p.id}: missing roster record.`);
        continue;
      }
      const record = validateRecord(recordRaw, p.id, rubric, errors);
      if (record) {
        finalCount += record.finals.length;
        if (record.latestFinalId && record.pendingAmendment) pendingByParticipant.set(p.id, true);
      }
    }
  }
  if (finalCount > LIMITS.finalRecords) errors.push(`Session exceeds the ${LIMITS.finalRecords}-final global budget.`);

  const turns: TaskTurn[] = [];
  if (!Array.isArray(raw.turns)) {
    errors.push("Session turns must be a list.");
  } else {
    const turnIds = new Set<string>();
    const participantIds = new Set(participants.map((p) => p.id));
    for (const [index, turn] of raw.turns.entries()) {
      const label = `Turn ${index + 1}`;
      if (!isPlainObject(turn)) {
        errors.push(`${label}: must be an object.`);
        continue;
      }
      onlyKeys(turn, ["id", "participants", "taskLabel", "startedAt", "endedAt", "timer"], label, errors);
      if (typeof turn.id !== "string" || turn.id.length === 0 || turnIds.has(turn.id)) errors.push(`${label}: unique ID is required.`);
      else turnIds.add(turn.id);
      const max = raw.mode === "individual" ? 1 : 2;
      if (!Array.isArray(turn.participants) || turn.participants.length < 1 || turn.participants.length > max || new Set(turn.participants).size !== turn.participants.length) {
        errors.push(`${label}: participants must be one or two distinct candidates allowed by the session mode.`);
      } else if (turn.participants.some((id) => typeof id !== "string" || !participantIds.has(id))) {
        errors.push(`${label}: participant is not in the roster.`);
      }
      if (turn.taskLabel !== undefined) {
        const err = textError(turn.taskLabel, `${label} taskLabel`, 0, 150);
        if (err) errors.push(`${label}: ${err}`);
      }
      if (typeof turn.startedAt !== "string" || (turn.endedAt !== undefined && typeof turn.endedAt !== "string")) errors.push(`${label}: timestamps are invalid.`);
      if (turn.timer !== undefined) validateTimer(turn.timer, `${label} timer`, errors);
      if (errors.length === before || errors.every((e) => !e.startsWith(label))) turns.push(turn as unknown as TaskTurn);
    }
  }
  if (raw.activeTurnId !== undefined) {
    if (typeof raw.activeTurnId !== "string" || !turns.some((t) => t.id === raw.activeTurnId)) errors.push("activeTurnId must reference an existing turn.");
    else {
      const active = turns.find((t) => t.id === raw.activeTurnId)!;
      if (raw.focusParticipantId !== undefined && !active.participants.includes(raw.focusParticipantId as Id)) errors.push("focusParticipantId must belong to the active turn.");
    }
  }
  if (raw.focusParticipantId !== undefined && !participants.some((p) => p.id === raw.focusParticipantId)) errors.push("focusParticipantId is not in the roster.");
  if (raw.activeCriterionId !== undefined && !rubric.criteria.some((c) => c.id === raw.activeCriterionId)) errors.push("activeCriterionId is not in the frozen rubric.");
  if (raw.timer !== undefined) validateTimer(raw.timer, "Session timer", errors);
  if (raw.status === "closed" && typeof raw.closedAt !== "string") errors.push("A closed session needs closedAt.");
  if (raw.status === "correction" && raw.closedAt !== undefined) errors.push("A reopened session should not retain closedAt.");
  if (options.requireDemoIsolation) {
    // Hook for callers that combine demo and real data; demo isolation is enforced by export selection.
  }
  return { valid: errors.length === 0, errors };
}

function validateTimer(raw: unknown, label: string, errors: string[]): void {
  if (!isPlainObject(raw)) {
    errors.push(`${label}: must be an object.`);
    return;
  }
  onlyKeys(raw, ["mode", "durationMs", "elapsedMs", "status", "checkpointAt"], label, errors);
  if (raw.mode !== "up" && raw.mode !== "down") errors.push(`${label}: mode must be up or down.`);
  if (typeof raw.elapsedMs !== "number" || typeof raw.durationMs === "number" && raw.mode === "up") errors.push(`${label}: duration and elapsed values are invalid.`);
  if (typeof raw.checkpointAt !== "string") errors.push(`${label}: checkpointAt is required.`);
  if (!["idle", "running", "paused", "interrupted", "ended"].includes(String(raw.status))) errors.push(`${label}: status is invalid.`);
  try {
    validateTimerSnapshot(raw as unknown as NonNullable<Session["timer"]>);
  } catch (error) {
    errors.push(`${label}: ${error instanceof Error ? error.message : "invalid timer"}`);
  }
}

export function assertValidSession(session: unknown): asserts session is Session {
  const result = validateSession(session);
  if (!result.valid) throw new Error(`Invalid session: ${result.errors.slice(0, 3).join(" ")}`);
}

export function entryIsScored(entry: CriterionEntry | undefined): boolean {
  return entry?.state === "scored";
}
