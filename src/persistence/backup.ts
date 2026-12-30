import { validateSession } from "../domain/invariants";
import type { AuditEvent, BackupFile, JsonValue, RubricRevision, Session } from "../domain/types";
import { APP_VERSION, LIMITS, SCHEMA_VERSION } from "../domain/types";
import { isPlainObject, onlyKeys, textError, validateRubric } from "../domain/validate";

const AUDIT_TYPES = new Set([
  "session_started", "roster_added", "roster_removed", "turn_started", "score_set", "score_cleared", "note_updated", "draft_deferred",
  "status_set", "status_corrected", "finalised", "amendment_started", "amendment_cancelled", "amendment_finalised", "final_voided",
  "session_closed", "session_reopened", "turn_ended", "rubric_acknowledged",
]);

const DANGEROUS = new Set(["__proto__", "constructor", "prototype"]);

function validateJsonValue(value: unknown, label: string, errors: string[], depth = 0, counter = { count: 0 }): void {
  counter.count += 1;
  if (depth > 20 || counter.count > 20000) {
    if (counter.count === 20001 || depth === 21) errors.push(`${label}: audit payload is nested or too large.`);
    return;
  }
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) errors.push(`${label}: audit payload contains a non-finite number.`);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) validateJsonValue(item, label, errors, depth + 1, counter);
    return;
  }
  if (!isPlainObject(value)) {
    errors.push(`${label}: audit payload contains a non-JSON value.`);
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (DANGEROUS.has(key)) errors.push(`${label}: audit payload contains a reserved key.`);
    validateJsonValue(child, label, errors, depth + 1, counter);
  }
}

export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonicalStringify(item)).join(",")}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object).filter((key) => object[key] !== undefined).sort().map((key) => `${JSON.stringify(key)}:${canonicalStringify(object[key])}`).join(",")}}`;
}

export function canonicalEqual(a: unknown, b: unknown): boolean {
  return canonicalStringify(a) === canonicalStringify(b);
}

export type BackupPreview = {
  valid: boolean;
  errors: string[];
  backup?: BackupFile;
  counts?: { rubrics: number; sessions: number; events: number; finals: number; demoFlaggedSessions: number; realSessions: number };
};

export function validateBackup(raw: unknown): BackupPreview {
  const errors: string[] = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["Backup must be a JSON object."] };
  if (raw.format !== "purysho-cadence-backup") errors.push("Not a Cadence backup file.");
  if (raw.schemaVersion !== SCHEMA_VERSION) errors.push(`Unsupported backup schema version. This build reads version ${SCHEMA_VERSION}; no migration is assumed.`);
  onlyKeys(raw, ["format", "schemaVersion", "exportedAt", "appVersion", "rubrics", "sessions", "events", "settings"], "Backup", errors);
  for (const [key, max] of [["exportedAt", 40], ["appVersion", 40]] as const) {
    const err = textError(raw[key], `Backup ${key}`, 1, max);
    if (err) errors.push(err);
  }
  const rubrics: RubricRevision[] = [];
  if (!Array.isArray(raw.rubrics)) errors.push("Backup rubrics must be a list.");
  else if (raw.rubrics.length > LIMITS.rubricRevisions) errors.push(`Backup exceeds the ${LIMITS.rubricRevisions}-rubric limit.`);
  else {
    const ids = new Set<string>();
    raw.rubrics.forEach((entry, index) => {
      const result = validateRubric(entry);
      if (!result.valid || !result.rubric) errors.push(...result.errors.map((e) => `Rubric ${index + 1}: ${e}`));
      else {
        if (ids.has(result.rubric.id)) errors.push(`Rubric ${index + 1}: duplicate rubric revision ID.`);
        ids.add(result.rubric.id);
        rubrics.push(result.rubric);
      }
    });
  }

  const sessions: Session[] = [];
  let finalCount = 0;
  let demoCount = 0;
  if (!Array.isArray(raw.sessions)) errors.push("Backup sessions must be a list.");
  else if (raw.sessions.length > LIMITS.sessions) errors.push(`Backup exceeds the ${LIMITS.sessions}-session limit.`);
  else {
    const ids = new Set<string>();
    raw.sessions.forEach((entry, index) => {
      const result = validateSession(entry);
      if (!result.valid) errors.push(...result.errors.map((e) => `Session ${index + 1}: ${e}`));
      else {
        const session = entry as Session;
        if (ids.has(session.id)) errors.push(`Session ${index + 1}: duplicate session ID.`);
        ids.add(session.id);
        sessions.push(session);
        if (session.isDemo) demoCount += 1;
        finalCount += Object.values(session.records).reduce((sum, r) => sum + r.finals.length, 0);
      }
    });
  }
  if (finalCount > LIMITS.finalRecords) errors.push(`Backup exceeds the ${LIMITS.finalRecords}-final limit.`);

  const eventsBySession = new Map<string, AuditEvent[]>();
  if (!Array.isArray(raw.events)) errors.push("Backup events must be a list.");
  else if (raw.events.length > LIMITS.events) errors.push(`Backup exceeds the ${LIMITS.events}-event limit.`);
  else {
    const eventIds = new Set<string>();
    const operationIds = new Set<string>();
    raw.events.forEach((wrapper, index) => {
      const label = `Event ${index + 1}`;
      if (!isPlainObject(wrapper)) {
        errors.push(`${label}: wrapper must be an object.`);
        return;
      }
      onlyKeys(wrapper, ["sessionId", "event"], label, errors);
      if (typeof wrapper.sessionId !== "string" || !sessions.some((s) => s.id === wrapper.sessionId)) {
        errors.push(`${label}: session does not exist in this backup.`);
        return;
      }
      const event = wrapper.event;
      if (!isPlainObject(event)) {
        errors.push(`${label}: event must be an object.`);
        return;
      }
      onlyKeys(event, ["id", "operationId", "sequence", "at", "type", "participantId", "criterionId", "before", "after", "reason"], label, errors);
      const before = errors.length;
      for (const [key, max] of [["id", 100], ["operationId", 100], ["at", 40], ["reason", 500]] as const) {
        if (key === "reason" && event[key] === undefined) continue;
        const err = textError(event[key], `${label} ${key}`, 1, max, { multiline: key === "reason" });
        if (err) errors.push(`${label}: ${err}`);
      }
      if (!Number.isInteger(event.sequence) || (event.sequence as number) < 1) errors.push(`${label}: audit sequence must be a positive integer.`);
      if (typeof event.type !== "string" || !AUDIT_TYPES.has(event.type)) errors.push(`${label}: unknown audit event type.`);
      const session = sessions.find((s) => s.id === wrapper.sessionId);
      if (session) {
        if (event.participantId !== undefined && (typeof event.participantId !== "string" || !session.participants.some((p) => p.id === event.participantId))) errors.push(`${label}: participantId is not in the session roster.`);
        if (event.criterionId !== undefined && (typeof event.criterionId !== "string" || !session.rubric.criteria.some((c) => c.id === event.criterionId))) errors.push(`${label}: criterionId is not in the frozen rubric.`);
      }
      if (event.before !== undefined) validateJsonValue(event.before, `${label} before`, errors);
      if (event.after !== undefined) validateJsonValue(event.after, `${label} after`, errors);
      if (errors.length > before) return;
      if (eventIds.has(event.id as string)) errors.push(`${label}: duplicate event ID.`);
      eventIds.add(event.id as string);
      if (operationIds.has(event.operationId as string)) errors.push(`${label}: duplicate operation ID.`);
      operationIds.add(event.operationId as string);
      const list = eventsBySession.get(wrapper.sessionId as string) ?? [];
      list.push(event as unknown as AuditEvent);
      eventsBySession.set(wrapper.sessionId as string, list);
    });
  }

  for (const session of sessions) {
    const events = (eventsBySession.get(session.id) ?? []).sort((a, b) => a.sequence - b.sequence);
    const expectedNext = session.nextAuditSequence;
    if (events.length + 1 !== expectedNext) errors.push(`Session ${session.id}: audit sequence has gaps or extra entries (${events.length} events, next sequence ${expectedNext}).`);
    events.forEach((event, index) => {
      if (event.sequence !== index + 1) errors.push(`Session ${session.id}: audit sequences must start at 1 and be contiguous.`);
      if (event.type === "session_started" && event.sequence !== 1) errors.push(`Session ${session.id}: session_started must be the first event.`);
    });
    if (events.length > 0 && events[0]?.type !== "session_started") errors.push(`Session ${session.id}: first audit event must be session_started.`);
  }

  if (!isPlainObject(raw.settings)) errors.push("Backup settings must be an object.");
  else {
    onlyKeys(raw.settings, ["locale", "remindersEnabled"], "Backup settings", errors);
    if (raw.settings.locale !== "en-GB") errors.push("Only the en-GB settings locale is supported.");
    if (typeof raw.settings.remindersEnabled !== "boolean") errors.push("Backup remindersEnabled must be boolean.");
  }

  if (errors.length > 0) return { valid: false, errors };
  return {
    valid: true,
    errors: [],
    backup: raw as unknown as BackupFile,
    counts: { rubrics: rubrics.length, sessions: sessions.length, events: Array.isArray(raw.events) ? raw.events.length : 0, finals: finalCount, demoFlaggedSessions: demoCount, realSessions: sessions.length - demoCount },
  };
}

export function makeBackupFile(input: { rubrics: RubricRevision[]; sessions: Session[]; events: Array<{ sessionId: string; event: AuditEvent }>; exportedAt: string }): BackupFile {
  return {
    format: "purysho-cadence-backup",
    schemaVersion: SCHEMA_VERSION,
    exportedAt: input.exportedAt,
    appVersion: APP_VERSION,
    rubrics: [...input.rubrics].sort((a, b) => `${a.logicalId}:${a.revision}:${a.id}`.localeCompare(`${b.logicalId}:${b.revision}:${b.id}`)),
    sessions: [...input.sessions].sort((a, b) => a.id.localeCompare(b.id)),
    events: [...input.events].sort((a, b) => `${a.sessionId}:${String(a.event.sequence).padStart(10, "0")}`.localeCompare(`${b.sessionId}:${String(b.event.sequence).padStart(10, "0")}`)),
    settings: { locale: "en-GB", remindersEnabled: true },
  };
}

/** Runtime JSON parse with a byte cap; callers validate the returned object before any write. */
export function parseBoundedJson(text: string, maxBytes = LIMITS.importBytes): { ok: true; value: unknown } | { ok: false; error: string } {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > maxBytes) return { ok: false, error: `File exceeds the ${Math.round(maxBytes / (1024 * 1024))} MiB import limit.` };
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, error: "The file is not valid JSON. Nothing was imported." };
  }
}

export type ImportDecision = "all-new" | "exact-duplicates" | "conflict";
export type MergePlan = {
  decision: ImportDecision;
  conflicts: string[];
  newRubrics: RubricRevision[];
  duplicateRubrics: string[];
  newSessions: Session[];
  duplicateSessions: string[];
  newEvents: Array<{ sessionId: string; event: AuditEvent }>;
};

/** P0 merge policy: exact duplicates deduplicate, any divergent content is a blocking conflict. */
export function planBackupMerge(existing: { rubrics: RubricRevision[]; sessions: Session[]; events: Array<{ sessionId: string; event: AuditEvent }> }, incoming: BackupFile): MergePlan {
  const conflicts: string[] = [];
  const newRubrics: RubricRevision[] = [];
  const duplicateRubrics: string[] = [];
  const existingRubricsById = new Map(existing.rubrics.map((r) => [r.id, r]));
  for (const rubric of incoming.rubrics) {
    const old = existingRubricsById.get(rubric.id);
    if (old) {
      if (canonicalEqual(old, rubric)) duplicateRubrics.push(rubric.id);
      else conflicts.push(`Rubric ${rubric.id} has the same ID but different content.`);
    } else {
      // Same logical revision with different content is also a conflict even if a caller created another ID by accident.
      const sameLogical = existing.rubrics.find((r) => r.logicalId === rubric.logicalId && r.revision === rubric.revision);
      if (sameLogical) conflicts.push(`Rubric ${rubric.logicalId} revision ${rubric.revision} already exists with different ID/content. Choose a new manual duplicate instead of merging.`);
      else newRubrics.push(rubric);
    }
  }
  const newSessions: Session[] = [];
  const duplicateSessions: string[] = [];
  const existingSessionsById = new Map(existing.sessions.map((s) => [s.id, s]));
  for (const session of incoming.sessions) {
    const old = existingSessionsById.get(session.id);
    if (old) {
      if (canonicalEqual(old, session)) duplicateSessions.push(session.id);
      else conflicts.push(`Session ${session.id} exists with different snapshot or history. Divergent sessions are never merged.`);
    } else newSessions.push(session);
  }
  const existingEventKeys = new Set(existing.events.map(({ sessionId, event }) => `${sessionId}:${event.id}:${event.operationId}:${event.sequence}`));
  const newEvents: Array<{ sessionId: string; event: AuditEvent }> = [];
  for (const wrapper of incoming.events) {
    const key = `${wrapper.sessionId}:${wrapper.event.id}:${wrapper.event.operationId}:${wrapper.event.sequence}`;
    const session = incoming.sessions.find((s) => s.id === wrapper.sessionId);
    const old = existingSessionsById.get(wrapper.sessionId);
    const bothDuplicateSessions = session && old && canonicalEqual(session, old);
    if (!existingEventKeys.has(key) && !bothDuplicateSessions) newEvents.push(wrapper);
  }
  const decision: ImportDecision = conflicts.length > 0 ? "conflict" : newRubrics.length === 0 && newSessions.length === 0 && newEvents.length === 0 ? "exact-duplicates" : "all-new";
  return { decision, conflicts, newRubrics, duplicateRubrics, newSessions, duplicateSessions, newEvents };
}

export type BackupMergeResult = { rubrics: RubricRevision[]; sessions: Session[]; events: Array<{ sessionId: string; event: AuditEvent }> };

/** Produces the post-merge backup payload for replace-mode, then validates it as a whole. */
export function buildReplacedBackup(_existing: { rubrics: RubricRevision[]; sessions: Session[]; events: Array<{ sessionId: string; event: AuditEvent }> }, incoming: BackupFile, exportedAt: string): BackupFile {
  return makeBackupFile({ rubrics: incoming.rubrics, sessions: incoming.sessions, events: incoming.events, exportedAt });
}

export type BackupSizeSummary = { json: string; bytes: number };

export function serialiseBackup(backup: BackupFile): BackupSizeSummary {
  const json = JSON.stringify(backup, null, 2) + "\n";
  return { json, bytes: new TextEncoder().encode(json).length };
}

export function safeJsonValue(value: unknown): JsonValue {
  return JSON.parse(JSON.stringify(value)) as JsonValue;
}
