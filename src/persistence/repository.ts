import { evaluateDraft } from "../domain/score";
import { applyCommand, countStatuses, createSession, TransitionError, type Command } from "../domain/transitions";
import type { AuditEvent, BackupFile, Id, RubricRevision, Session } from "../domain/types";
import { APP_VERSION, LIMITS, SCHEMA_VERSION } from "../domain/types";
import { validateRubric, validateRubricFile } from "../domain/validate";
import { validateSession } from "../domain/invariants";
import { randomId } from "../domain/ids";
import {
  countInTx, deleteInTx, getInTx, openCadenceDatabase, putInTx, requestToPromise, transactionDone,
  type CadenceDatabase, type MetaCounters, type StoredAudit, type StoredMeta, type StoredOperation,
} from "./db";
import { buildReplacedBackup, canonicalEqual, canonicalStringify, makeBackupFile, planBackupMerge, validateBackup, type MergePlan } from "./backup";

export class StaleRevisionError extends Error {
  readonly currentRevision: number;
  readonly currentSession: Session;
  constructor(currentSession: Session, expected: number) {
    super(`Another tab or earlier action changed this session (saved revision ${currentSession.stateRevision}, expected ${expected}). Reload before applying your change.`);
    this.name = "StaleRevisionError";
    this.currentRevision = currentSession.stateRevision;
    this.currentSession = currentSession;
  }
}

export class OperationConflictError extends Error {
  constructor() { super("This operation ID was already used for a different change. Nothing was overwritten."); this.name = "OperationConflictError"; }
}

export class StorageConflictError extends Error {
  constructor(message: string) { super(message); this.name = "StorageConflictError"; }
}

export class StorageBudgetError extends Error {
  constructor(message: string) { super(message); this.name = "StorageBudgetError"; }
}

/** Aborts a transaction and waits for its completion/abort without masking the original error. */
async function abortTransaction(tx: IDBTransaction, done: Promise<void>): Promise<void> {
  try { tx.abort(); } catch { /* already aborted or finished */ }
  try { await done; } catch { /* the caller reports the original cause */ }
}

export class CadenceRepository {
  readonly db: CadenceDatabase;

  private constructor(db: CadenceDatabase) {
    this.db = db;
  }

  static async open(name?: string, factory?: IDBFactory): Promise<CadenceRepository> {
    return new CadenceRepository(await openCadenceDatabase(name, undefined, factory));
  }

  close(): void {
    this.db.close();
  }

  private async ensureCounters(tx: IDBTransaction): Promise<MetaCounters> {
    const meta = await getInTx<StoredMeta>(tx, "meta", "counters");
    if (meta && typeof meta.value === "object" && meta.value !== null) return meta.value as MetaCounters;
    const sessions = await countInTx(tx, "sessions");
    const rubrics = await countInTx(tx, "rubrics");
    const audit = await countInTx(tx, "audit");
    const allSessions = await requestToPromise(tx.objectStore("sessions").getAll() as IDBRequest<Session[]>);
    const finals = allSessions.reduce((sum, s) => sum + Object.values(s.records).reduce((n, r) => n + r.finals.length, 0), 0);
    const counters: MetaCounters = { sessions, rubrics, audit, finals };
    await putInTx(tx, "meta", { key: "counters", value: counters } satisfies StoredMeta);
    return counters;
  }

  private async writeCounters(tx: IDBTransaction, counters: MetaCounters): Promise<void> {
    await putInTx(tx, "meta", { key: "counters", value: counters } satisfies StoredMeta);
  }

  async listRubrics(): Promise<RubricRevision[]> {
    const tx = this.db.transaction("rubrics", "readonly");
    const done = transactionDone(tx);
    const rows = await requestToPromise(tx.objectStore("rubrics").getAll() as IDBRequest<RubricRevision[]>);
    await done;
    return rows.sort((a, b) => `${a.logicalId}:${String(a.revision).padStart(4, "0")}`.localeCompare(`${b.logicalId}:${String(b.revision).padStart(4, "0")}`));
  }

  async listSessions(): Promise<Session[]> {
    const tx = this.db.transaction("sessions", "readonly");
    const done = transactionDone(tx);
    const rows = await requestToPromise(tx.objectStore("sessions").getAll() as IDBRequest<Session[]>);
    await done;
    return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getSession(sessionId: Id): Promise<Session | undefined> {
    const tx = this.db.transaction("sessions", "readonly");
    const done = transactionDone(tx);
    const row = await getInTx<Session>(tx, "sessions", sessionId);
    await done;
    return row;
  }

  async getAudit(sessionId: Id): Promise<StoredAudit[]> {
    const tx = this.db.transaction("audit", "readonly");
    const done = transactionDone(tx);
    // The audit store is bounded (LIMITS.events), so filtering the full ordered list is safe and avoids
    // compound-key range edge cases across IndexedDB implementations.
    const rows = await requestToPromise(tx.objectStore("audit").getAll() as IDBRequest<StoredAudit[]>);
    await done;
    return rows.filter((row) => row.sessionId === sessionId).sort((a, b) => a.sequence - b.sequence);
  }

  /** Saves a new immutable validated rubric revision. Exact replays are idempotent. */
  async saveRubric(input: unknown): Promise<RubricRevision> {
    const result = validateRubric(input);
    if (!result.valid || !result.rubric) throw new TransitionError(result.errors[0] ?? "The rubric is invalid.");
    const rubric = result.rubric;
    const tx = this.db.transaction(["rubrics", "sessions", "audit", "operations", "meta"], "readwrite");
    const done = transactionDone(tx);
    const counters = await this.ensureCounters(tx);
    const existing = await getInTx<RubricRevision>(tx, "rubrics", rubric.id);
    if (existing) {
      if (canonicalEqual(existing, rubric)) {
        await done;
        return existing;
      }
      await abortTransaction(tx, done);
      throw new StorageConflictError("A rubric with this revision ID already exists with different content. New content needs a new revision ID.");
    }
    const all = await requestToPromise(tx.objectStore("rubrics").getAll() as IDBRequest<RubricRevision[]>);
    const duplicateLogical = all.find((r) => r.logicalId === rubric.logicalId && r.revision === rubric.revision);
    if (duplicateLogical) {
      await abortTransaction(tx, done);
      throw new StorageConflictError(`Rubric ${rubric.logicalId} revision ${rubric.revision} already exists. Save a new revision number or start a new manual duplicate.`);
    }
    if (counters.rubrics >= LIMITS.rubricRevisions) {
      await abortTransaction(tx, done);
      throw new StorageBudgetError(`Rubric library limit reached (${LIMITS.rubricRevisions} revisions). Export a backup before removing old drafts.`);
    }
    await putInTx(tx, "rubrics", rubric);
    counters.rubrics += 1;
    await this.writeCounters(tx, counters);
    await done;
    return rubric;
  }

  async archiveRubric(rubricId: Id, archived: boolean): Promise<RubricRevision> {
    const tx = this.db.transaction("rubrics", "readwrite");
    // Archiving is a mutable flag on the stored revision only; rubric content stays byte-for-byte unchanged.
    const done = transactionDone(tx);
    const existing = await getInTx<RubricRevision>(tx, "rubrics", rubricId);
    if (!existing) {
      await abortTransaction(tx, done);
      throw new StorageConflictError("Rubric revision was not found.");
    }
    const next = { ...existing, archived };
    await putInTx(tx, "rubrics", next);
    await done;
    return next;
  }

  async createSession(input: Parameters<typeof createSession>[0]): Promise<{ session: Session; events: AuditEvent[] }> {
    const created = createSession(input);
    const session = created.session;
    const tx = this.db.transaction(["rubrics", "sessions", "audit", "operations", "meta"], "readwrite");
    const done = transactionDone(tx);
    const counters = await this.ensureCounters(tx);
    if (await getInTx<Session>(tx, "sessions", session.id)) {
      await abortTransaction(tx, done);
      throw new StorageConflictError("A session with this ID already exists.");
    }
    if (counters.sessions >= LIMITS.sessions) {
      await abortTransaction(tx, done);
      throw new StorageBudgetError(`Session limit reached (${LIMITS.sessions}). Export a backup and delete old sessions explicitly before creating another.`);
    }
    if (counters.audit + created.events.length > LIMITS.events) {
      await abortTransaction(tx, done);
      throw new StorageBudgetError(`Audit event limit reached (${LIMITS.events}). Export a backup before removing old sessions.`);
    }
    const opId = randomId("op");
    const nowEvents: AuditEvent[] = [];
    for (const [index, draft] of created.events.entries()) {
      const event: AuditEvent = {
        ...draft, id: randomId("evt"), operationId: index === 0 ? opId : `${opId}_${index + 1}`, sequence: index + 1, at: input.at,
      };
      nowEvents.push(event);
      await putInTx(tx, "audit", { ...event, sessionId: session.id } satisfies StoredAudit);
      await putInTx(tx, "operations", { operationId: event.operationId, sessionId: session.id, fingerprint: `create:${event.type}:${index}`, sequence: event.sequence, committedRevision: 1, at: input.at } satisfies StoredOperation);
    }
    session.nextAuditSequence = nowEvents.length + 1;
    await putInTx(tx, "sessions", session);
    counters.sessions += 1;
    counters.audit += nowEvents.length;
    await this.writeCounters(tx, counters);
    await done;
    return { session, events: nowEvents };
  }

  /**
   * Atomic compare-and-set: reads the committed snapshot, verifies stateRevision,
   * applies one pure domain command and writes the new snapshot + audit event together.
   */
  async commitSession(sessionId: Id, expectedRevision: number, operationId: string, command: Command, at = new Date().toISOString()): Promise<{ session: Session; event?: AuditEvent; replayed: boolean }> {
    const tx = this.db.transaction(["rubrics", "sessions", "audit", "operations", "meta"], "readwrite");
    const done = transactionDone(tx);
    try {
      const current = await getInTx<Session>(tx, "sessions", sessionId);
      if (!current) throw new StorageConflictError("This session no longer exists. It may have been deleted in another tab.");
      const fingerprint = canonicalStringify(command);
      if (command.kind !== "timer") {
        const prior = await getInTx<StoredOperation>(tx, "operations", operationId);
        if (prior) {
          if (prior.sessionId !== sessionId || prior.fingerprint !== fingerprint) throw new OperationConflictError();
          await done;
          return { session: current, replayed: true };
        }
      }
      if (current.stateRevision !== expectedRevision) throw new StaleRevisionError(current, expectedRevision);
      const result = applyCommand(current, command, { operationId, at, newId: (prefix) => randomId(prefix) });
      const next = result.session;
      next.stateRevision = current.stateRevision + 1;
      next.updatedAt = at;
      let event: AuditEvent | undefined;
      if (result.event) {
        const counters = await this.ensureCounters(tx);
        if (counters.audit + 1 > LIMITS.events) throw new StorageBudgetError(`Audit event limit reached (${LIMITS.events}). This change was not saved.`);
        const sequence = current.nextAuditSequence;
        event = { ...result.event, id: randomId("evt"), operationId, sequence, at };
        next.nextAuditSequence = sequence + 1;
        await putInTx(tx, "audit", { ...event, sessionId } satisfies StoredAudit);
        await putInTx(tx, "operations", { operationId, sessionId, fingerprint, sequence, committedRevision: next.stateRevision, at } satisfies StoredOperation);
        counters.audit += 1;
        if (result.event.type === "finalised" || result.event.type === "amendment_finalised") {
          if (counters.finals + 1 > LIMITS.finalRecords) throw new StorageBudgetError(`Final-record limit reached (${LIMITS.finalRecords}). This finalisation was not saved.`);
          counters.finals += 1;
        }
        await this.writeCounters(tx, counters);
      }
      await putInTx(tx, "sessions", next);
      await done;
      return { session: next, ...(event ? { event } : {}), replayed: false };
    } catch (error) {
      await abortTransaction(tx, done);
      throw error;
    }
  }

  /** Deletes one session, its audit trail and operation records only. Rubrics and other sessions remain. */
  async deleteSession(sessionId: Id): Promise<void> {
    const tx = this.db.transaction(["rubrics", "sessions", "audit", "operations", "meta"], "readwrite");
    const done = transactionDone(tx);
    try {
      const current = await getInTx<Session>(tx, "sessions", sessionId);
      if (!current) throw new StorageConflictError("Session was not found.");
      const counters = await this.ensureCounters(tx);
      const allAudit = await requestToPromise(tx.objectStore("audit").getAll() as IDBRequest<StoredAudit[]>);
      const auditKeys: IDBValidKey[] = allAudit.filter((row) => row.sessionId === sessionId).map((row) => [row.sessionId, row.sequence]);
      for (const key of auditKeys) await deleteInTx(tx, "audit", key);
      const operationKeys = await requestToPromise(tx.objectStore("operations").index("sessionId").getAllKeys(sessionId) as IDBRequest<IDBValidKey[]>);
      for (const key of operationKeys) await deleteInTx(tx, "operations", key);
      await deleteInTx(tx, "sessions", sessionId);
      counters.sessions = Math.max(0, counters.sessions - 1);
      counters.audit = Math.max(0, counters.audit - auditKeys.length);
      counters.finals = Math.max(0, counters.finals - Object.values(current.records).reduce((sum, r) => sum + r.finals.length, 0));
      await this.writeCounters(tx, counters);
      await done;
    } catch (error) {
      await abortTransaction(tx, done);
      throw error;
    }
  }

  /** Scoped erase: clears only stores inside the Cadence database. */
  async deleteAllAppData(): Promise<void> {
    const stores = ["rubrics", "sessions", "audit", "operations", "meta"];
    const tx = this.db.transaction(stores, "readwrite");
    const done = transactionDone(tx);
    for (const store of stores) await requestToPromise(tx.objectStore(store).clear());
    await putInTx(tx, "meta", { key: "counters", value: { sessions: 0, rubrics: 0, audit: 0, finals: 0 } } satisfies StoredMeta);
    await done;
  }

  async getMeta<T>(key: string): Promise<T | undefined> {
    const tx = this.db.transaction("meta", "readonly");
    const done = transactionDone(tx);
    const row = await getInTx<StoredMeta>(tx, "meta", key);
    await done;
    return row?.value as T | undefined;
  }

  async setMeta(key: string, value: unknown): Promise<void> {
    const tx = this.db.transaction("meta", "readwrite");
    const done = transactionDone(tx);
    await putInTx(tx, "meta", { key, value } satisfies StoredMeta);
    await done;
  }

  async readAllData(): Promise<{ rubrics: RubricRevision[]; sessions: Session[]; events: StoredAudit[] }> {
    const tx = this.db.transaction(["rubrics", "sessions", "audit"], "readonly");
    const done = transactionDone(tx);
    const [rubrics, sessions, events] = await Promise.all([
      requestToPromise(tx.objectStore("rubrics").getAll() as IDBRequest<RubricRevision[]>),
      requestToPromise(tx.objectStore("sessions").getAll() as IDBRequest<Session[]>),
      requestToPromise(tx.objectStore("audit").getAll() as IDBRequest<StoredAudit[]>),
    ]);
    await done;
    return { rubrics, sessions, events };
  }

  async exportBackup(now = new Date().toISOString()): Promise<BackupFile> {
    const all = await this.readAllData();
    return makeBackupFile({ rubrics: all.rubrics, sessions: all.sessions, events: all.events.map(({ sessionId, ...event }) => ({ sessionId, event })), exportedAt: now });
  }

  async readStorageEstimate(): Promise<{ usage?: number; quota?: number; persisted?: boolean } | null> {
    if (typeof navigator === "undefined" || !navigator.storage) return null;
    try {
      const estimate = await navigator.storage.estimate();
      const persisted = typeof navigator.storage.persisted === "function" ? await navigator.storage.persisted() : undefined;
      return { usage: estimate.usage, quota: estimate.quota, persisted };
    } catch {
      return null;
    }
  }

  /** Full backup import. Replace is atomic; merge never overwrites divergent records. */
  async importBackup(raw: unknown, mode: "merge" | "replace"): Promise<{ decision: string; importedRubrics: number; importedSessions: number; conflicts: string[] }> {
    const validation = validateBackup(raw);
    if (!validation.valid || !validation.backup) throw new StorageConflictError(validation.errors[0] ?? "The backup is invalid.");
    const incoming = validation.backup;
    const tx = this.db.transaction(["rubrics", "sessions", "audit", "operations", "meta"], "readwrite");
    const done = transactionDone(tx);
    try {
      const existingRubrics = await requestToPromise(tx.objectStore("rubrics").getAll() as IDBRequest<RubricRevision[]>);
      const existingSessions = await requestToPromise(tx.objectStore("sessions").getAll() as IDBRequest<Session[]>);
      const existingAudit = await requestToPromise(tx.objectStore("audit").getAll() as IDBRequest<StoredAudit[]>);
      if (mode === "merge") {
        const plan: MergePlan = planBackupMerge({ rubrics: existingRubrics, sessions: existingSessions, events: existingAudit.map(({ sessionId, ...event }) => ({ sessionId, event })) }, incoming);
        if (plan.decision === "conflict") {
          await abortTransaction(tx, done);
          throw new StorageConflictError(plan.conflicts[0] ?? "The backup conflicts with records already on this device.");
        }
        const finalRubrics = [...existingRubrics, ...plan.newRubrics];
        const finalSessions = [...existingSessions, ...plan.newSessions];
        const finalEvents = [...existingAudit.map(({ sessionId, ...event }) => ({ sessionId, event })), ...plan.newEvents];
        if (finalRubrics.length > LIMITS.rubricRevisions) throw new StorageBudgetError(`Merged library would exceed ${LIMITS.rubricRevisions} rubric revisions.`);
        if (finalSessions.length > LIMITS.sessions) throw new StorageBudgetError(`Merged data would exceed ${LIMITS.sessions} sessions.`);
        if (finalEvents.length > LIMITS.events) throw new StorageBudgetError(`Merged data would exceed ${LIMITS.events} events.`);
        const finals = finalSessions.reduce((sum, s) => sum + Object.values(s.records).reduce((n, r) => n + r.finals.length, 0), 0);
        if (finals > LIMITS.finalRecords) throw new StorageBudgetError(`Merged data would exceed ${LIMITS.finalRecords} final records.`);
        // Validate the complete combined picture, including audit sequence rules.
        const candidate = makeBackupFile({ rubrics: finalRubrics, sessions: finalSessions, events: finalEvents, exportedAt: incoming.exportedAt });
        const recheck = validateBackup(candidate);
        if (!recheck.valid) throw new StorageConflictError(recheck.errors[0] ?? "Merged data failed validation.");
        for (const r of plan.newRubrics) await putInTx(tx, "rubrics", r);
        for (const s of plan.newSessions) await putInTx(tx, "sessions", s);
        for (const { sessionId, event } of plan.newEvents) {
          await putInTx(tx, "audit", { ...event, sessionId } satisfies StoredAudit);
          await putInTx(tx, "operations", { operationId: event.operationId, sessionId, fingerprint: `imported:${event.operationId}`, sequence: event.sequence, committedRevision: 1, at: event.at } satisfies StoredOperation);
        }
        const allSessions = finalSessions;
        await this.writeCounters(tx, {
          sessions: allSessions.length, rubrics: finalRubrics.length, audit: finalEvents.length,
          finals: allSessions.reduce((sum, s) => sum + Object.values(s.records).reduce((n, r) => n + r.finals.length, 0), 0),
        });
        await done;
        return { decision: plan.decision, importedRubrics: plan.newRubrics.length, importedSessions: plan.newSessions.length, conflicts: [] };
      }

      // Replace is an explicit destructive action confirmed in the UI after backup opportunity.
      for (const store of ["rubrics", "sessions", "audit", "operations"]) await requestToPromise(tx.objectStore(store).clear());
      for (const r of incoming.rubrics) await putInTx(tx, "rubrics", r);
      for (const s of incoming.sessions) await putInTx(tx, "sessions", s);
      for (const { sessionId, event } of incoming.events) {
        await putInTx(tx, "audit", { ...event, sessionId } satisfies StoredAudit);
        await putInTx(tx, "operations", { operationId: event.operationId, sessionId, fingerprint: `imported:${event.operationId}`, sequence: event.sequence, committedRevision: 1, at: event.at } satisfies StoredOperation);
      }
      const finals = incoming.sessions.reduce((sum, s) => sum + Object.values(s.records).reduce((n, r) => n + r.finals.length, 0), 0);
      const counters: MetaCounters = { sessions: incoming.sessions.length, rubrics: incoming.rubrics.length, audit: incoming.events.length, finals };
      await putInTx(tx, "meta", { key: "counters", value: counters } satisfies StoredMeta);
      await putInTx(tx, "meta", { key: "starterSeedDone", value: true } satisfies StoredMeta);
      await putInTx(tx, "meta", { key: "lastRestore", value: { at: new Date().toISOString(), appVersion: APP_VERSION, schemaVersion: SCHEMA_VERSION } } satisfies StoredMeta);
      await done;
      // Readback verification after commit.
      const readback = await this.readAllData();
      if (readback.sessions.length !== incoming.sessions.length || readback.rubrics.length !== incoming.rubrics.length || readback.events.length !== incoming.events.length) {
        throw new StorageConflictError("Readback counts after restore did not match the imported backup. Do not continue until the data is inspected.");
      }
      return { decision: "replaced", importedRubrics: incoming.rubrics.length, importedSessions: incoming.sessions.length, conflicts: [] };
    } catch (error) {
      await abortTransaction(tx, done);
      throw error;
    }
  }

  /** Validates a standalone rubric file and reports conflict status before an explicit save. */
  static inspectRubricFile(raw: unknown, existing: RubricRevision[]): { valid: boolean; errors: string[]; conflict: boolean; rubric?: RubricRevision } {
    const result = validateRubricFile(raw);
    if (!result.valid || !result.rubric) return { valid: false, errors: result.errors, conflict: false };
    const rubric = result.rubric;
    const sameId = existing.find((r) => r.id === rubric.id);
    const sameLogical = existing.find((r) => r.logicalId === rubric.logicalId && r.revision === rubric.revision);
    const conflict = Boolean((sameId && !canonicalEqual(sameId, rubric)) || (!sameId && sameLogical));
    return { valid: true, errors: conflict ? ["This rubric ID or logical revision already exists with different content. Nothing will be overwritten. Import is blocked; cancel and create a manual duplicate with a new identity if intended."] : [], conflict, rubric };
  }

  /** Diagnostic used by the settings integrity check and tests. */
  async verifyIntegrity(): Promise<{ valid: boolean; errors: string[] }> {
    const backup = await this.exportBackup();
    const parsed = JSON.parse(JSON.stringify(backup)) as unknown;
    return validateBackup(parsed);
  }

  /** Recomputes status counts as a lightweight UI helper. */
  async getSummary(sessionId: Id): Promise<ReturnType<typeof countStatuses> | null> {
    const session = await this.getSession(sessionId);
    return session ? countStatuses(session) : null;
  }
}

export { buildReplacedBackup, evaluateDraft, validateSession };
