import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { CadenceRepository, OperationConflictError, StaleRevisionError, StorageConflictError } from "../../src/persistence/repository";
import type { Command } from "../../src/domain/transitions";
import type { RubricRevision, Session } from "../../src/domain/types";
import { canonicalEqual } from "../../src/persistence/backup";
import { makeRubric, participants } from "../unit/helpers";

const at = "2026-12-30T10:00:00.000Z";
let sequence = 0;
const opened: CadenceRepository[] = [];

function uniqueName(): string {
  sequence += 1;
  return `cadence-test-${sequence}-${Math.random().toString(36).slice(2)}`;
}

async function open(): Promise<CadenceRepository> {
  const repo = await CadenceRepository.open(uniqueName());
  opened.push(repo);
  return repo;
}

afterEach(() => {
  for (const repo of opened.splice(0)) { try { repo.close(); } catch { /* noop */ } }
});

function sessionInput(rubric: RubricRevision, id = "ses_repo", count = 3) {
  return { id, title: "Repository assessment", mode: "pair" as const, rubric, participants: participants(count), at, isDemo: true, timer: { mode: "down" as const, durationMs: 240_000 } };
}

async function commit(repo: CadenceRepository, session: Session, opId: string, command: Command) {
  return repo.commitSession(session.id, session.stateRevision, opId, command, at);
}

async function buildFinalSession(repo: CadenceRepository) {
  const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 40 }] });
  await repo.saveRubric(rubric);
  let result = await repo.createSession(sessionInput(rubric));
  let session = result.session;
  session = (await commit(repo, session, "op_turn", { kind: "setTurn", participants: ["par_001", "par_002"] })).session;
  session = (await commit(repo, session, "op_a1", { kind: "scoreSet", participantId: "par_001", criterionId: "a", ticks: 32 })).session;
  session = (await commit(repo, session, "op_b1", { kind: "scoreSet", participantId: "par_001", criterionId: "b", ticks: 28 })).session;
  session = (await commit(repo, session, "op_a2", { kind: "scoreSet", participantId: "par_002", criterionId: "a", ticks: 24 })).session;
  session = (await commit(repo, session, "op_note", { kind: "noteSet", participantId: "par_001", field: "privateNote", value: "PRIVATE_REPO_SENTINEL" })).session;
  session = (await commit(repo, session, "op_note_pub", { kind: "noteSet", participantId: "par_001", field: "publicFeedback", value: "Approved individual feedback." })).session;
  session = (await commit(repo, session, "op_final", { kind: "finalise", participantId: "par_001" })).session;
  session = (await commit(repo, session, "op_amend_start", { kind: "beginAmendment", participantId: "par_001", reason: "Clerical error." })).session;
  session = (await commit(repo, session, "op_amend_mark", { kind: "scoreSet", participantId: "par_001", criterionId: "b", ticks: 32, amendment: true })).session;
  session = (await commit(repo, session, "op_amend_commit", { kind: "commitAmendment", participantId: "par_001" })).session;
  return { rubric, session };
}

describe("transactional IndexedDB repository", () => {
  it("saves immutable rubric revisions idempotently and rejects conflicting identity or content", async () => {
    const repo = await open();
    const rubric = makeRubric();
    expect(await repo.saveRubric(rubric)).toEqual(rubric);
    expect(await repo.saveRubric(rubric)).toEqual(rubric);
    await expect(repo.saveRubric({ ...rubric, title: "Different" })).rejects.toBeInstanceOf(StorageConflictError);
    await expect(repo.saveRubric({ ...rubric, id: "rub_other" })).rejects.toThrow(/already exists/);
    await expect(repo.saveRubric({ ...rubric, title: "" })).rejects.toThrow(/title/);
    const revised = { ...rubric, id: "rub_test_v2", revision: 2, title: "Revised", review: "draft_review_pending" as const };
    delete (revised as Partial<RubricRevision>).reviewedAt;
    await repo.saveRubric(revised);
    const all = await repo.listRubrics();
    expect(all).toHaveLength(2);
    expect(all[0]).toEqual(rubric);
    expect((await repo.archiveRubric("rub_test_v2", true)).archived).toBe(true);
  });

  it("writes session snapshots and audit events atomically with monotonic sequences", async () => {
    const repo = await open();
    const { rubric, session } = await buildFinalSession(repo);
    const stored = await repo.getSession("ses_repo");
    expect(stored?.stateRevision).toBe(session.stateRevision);
    const audit = await repo.getAudit("ses_repo");
    expect(audit.map((e) => e.sequence)).toEqual(audit.map((_, i) => i + 1));
    expect(audit[0]?.type).toBe("session_started");
    expect(audit.at(-1)?.type).toBe("amendment_finalised");
    expect(audit.length + 1).toBe(stored?.nextAuditSequence);
    expect(stored?.records.par_001?.finals).toHaveLength(2);
    expect(stored?.records.par_001?.finals[0]?.revision).toBe(1);
    expect(stored?.records.par_001?.finals[1]?.revision).toBe(2);
    expect(stored?.records.par_001?.finals[1]?.result).toMatchObject({ fraction: { n: "4", d: "5" }, displayBps: 8000 });
    expect(stored?.records.par_002?.finals).toHaveLength(0);
    expect((await repo.verifyIntegrity()).valid).toBe(true);
    expect(rubric.id).toBe("rub_test_v1");
  });

  it("deduplicates an identical operation ID and rejects reuse with a different payload", async () => {
    const repo = await open();
    const rubric = makeRubric();
    await repo.saveRubric(rubric);
    let session = (await repo.createSession(sessionInput(rubric))).session;
    session = (await commit(repo, session, "op_turn", { kind: "setTurn", participants: ["par_001", "par_002"] })).session;
    const before = await repo.getAudit(session.id);
    const command: Command = { kind: "scoreSet", participantId: "par_001", criterionId: "a", ticks: 20 };
    const first = await repo.commitSession(session.id, session.stateRevision, "op_same", command, at);
    const replay = await repo.commitSession(session.id, session.stateRevision, "op_same", command, at);
    expect(first.replayed).toBe(false);
    expect(replay.replayed).toBe(true);
    expect(replay.session.stateRevision).toBe(first.session.stateRevision);
    expect(replay.session.records.par_001?.draft?.marks.a).toEqual({ state: "scored", ticks: 20 });
    const after = await repo.getAudit(session.id);
    expect(after.length).toBe(before.length + 1);
    await expect(repo.commitSession(session.id, first.session.stateRevision, "op_same", { ...command, ticks: 24 }, at)).rejects.toBeInstanceOf(OperationConflictError);
    expect((await repo.getSession(session.id))?.records.par_001?.draft?.marks.a).toEqual({ state: "scored", ticks: 20 });
  });

  it("prevents lost updates with compare-and-set: concurrent edits on one revision allow exactly one commit", async () => {
    const repo = await open();
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 40 }] });
    await repo.saveRubric(rubric);
    let session = (await repo.createSession(sessionInput(rubric))).session;
    session = (await commit(repo, session, "op_turn", { kind: "setTurn", participants: ["par_001", "par_002"] })).session;
    const expected = session.stateRevision;
    const results = await Promise.allSettled([
      repo.commitSession(session.id, expected, "op_tab_a", { kind: "scoreSet", participantId: "par_001", criterionId: "a", ticks: 32 }, at),
      repo.commitSession(session.id, expected, "op_tab_b", { kind: "scoreSet", participantId: "par_002", criterionId: "a", ticks: 24 }, at),
    ]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(StaleRevisionError);
    const stored = await repo.getSession(session.id);
    const scored = [stored?.records.par_001?.draft?.marks.a?.state === "scored", stored?.records.par_002?.draft?.marks.a?.state === "scored"].filter(Boolean);
    expect(scored).toHaveLength(1);
    expect(stored?.stateRevision).toBe(expected + 1);
    const audit = await repo.getAudit(session.id);
    expect(audit.filter((e) => e.type === "score_set")).toHaveLength(1);
    // After rereading, a deliberate manual retry is accepted.
    const retry = await repo.commitSession(session.id, stored!.stateRevision, "op_tab_retry", { kind: "scoreSet", participantId: "par_002", criterionId: "a", ticks: 24 }, at);
    expect(retry.session.stateRevision).toBe(expected + 2);
  });

  it("leaves snapshot, audit and revision untouched when a domain command fails", async () => {
    const repo = await open();
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 40 }] });
    await repo.saveRubric(rubric);
    let session = (await repo.createSession(sessionInput(rubric))).session;
    session = (await commit(repo, session, "op_turn", { kind: "setTurn", participants: ["par_001", "par_002"] })).session;
    session = (await commit(repo, session, "op_a", { kind: "scoreSet", participantId: "par_001", criterionId: "a", ticks: 32 })).session;
    const snapshot = structuredClone(session);
    const auditBefore = await repo.getAudit(session.id);
    await expect(commit(repo, session, "op_bad_final", { kind: "finalise", participantId: "par_001" })).rejects.toThrow(/no recorded mark/);
    const after = await repo.getSession(session.id);
    expect(after).toEqual(snapshot);
    expect(await repo.getAudit(session.id)).toEqual(auditBefore);
    const valid = await commit(repo, after!, "op_b", { kind: "scoreSet", participantId: "par_001", criterionId: "b", ticks: 28 });
    expect(valid.session.stateRevision).toBe(snapshot.stateRevision + 1);
    expect(valid.event?.sequence).toBe(auditBefore.length + 1);
  });

  it("saves timer checkpoints without audit flooding or affecting marks", async () => {
    const repo = await open();
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 40 }] });
    await repo.saveRubric(rubric);
    let session = (await repo.createSession(sessionInput(rubric))).session;
    session = (await commit(repo, session, "op_turn", { kind: "setTurn", participants: ["par_001", "par_002"], timer: { mode: "down", durationMs: 240_000 } })).session;
    session = (await commit(repo, session, "op_a", { kind: "scoreSet", participantId: "par_001", criterionId: "a", ticks: 32 })).session;
    const auditBefore = await repo.getAudit(session.id);
    const timer = { ...session.timer!, status: "running" as const, elapsedMs: 30_000, checkpointAt: at };
    const first = await commit(repo, session, "timer_one", { kind: "timer", timer });
    expect(first.event).toBeUndefined();
    expect(first.session.records.par_001?.draft?.marks.a).toEqual({ state: "scored", ticks: 32 });
    expect(await repo.getAudit(session.id)).toEqual(auditBefore);
    expect(first.session.timer?.elapsedMs).toBe(30_000);
    const second = await commit(repo, first.session, "timer_two", { kind: "timer", timer: { ...timer, elapsedMs: 35_000 } });
    expect(second.session.stateRevision).toBe(first.session.stateRevision + 1);
    expect(second.session.nextAuditSequence).toBe(auditBefore.length + 1);
    expect((await repo.verifyIntegrity()).valid).toBe(true);
  });

  it("exports a full backup, restores into a fresh profile, and checks schema-level exact duplicates", async () => {
    const source = await open();
    await buildFinalSession(source);
    const backup = await source.exportBackup("2026-12-30T12:00:00.000Z");
    const serialised = JSON.stringify(backup);
    const raw = JSON.parse(serialised) as unknown;
    const target = await open();
    const result = await target.importBackup(raw, "replace");
    expect(result).toMatchObject({ decision: "replaced", importedRubrics: 1, importedSessions: 1 });
    const restored = (await target.getSession("ses_repo"))!;
    const original = (await source.getSession("ses_repo"))!;
    expect(canonicalEqual(restored, original)).toBe(true);
    expect((await target.getAudit("ses_repo")).length).toBe((await source.getAudit("ses_repo")).length);
    expect((await target.listRubrics())[0]).toEqual((await source.listRubrics())[0]);
    expect((await target.verifyIntegrity()).valid).toBe(true);
    expect(await target.exportBackup("2026-12-30T12:00:00.000Z")).toEqual(backup);

    const dedupe = await target.importBackup(raw, "merge");
    expect(dedupe).toMatchObject({ decision: "exact-duplicates", importedRubrics: 0, importedSessions: 0 });
    const divergent = JSON.parse(serialised) as any;
    divergent.sessions[0].title = "Divergent title";
    await expect(target.importBackup(divergent, "merge")).rejects.toBeInstanceOf(StorageConflictError);
    expect((await target.getSession("ses_repo"))?.title).toBe("Repository assessment");
    // Explicit replace succeeds only after the caller confirms it; it never merges divergent histories.
    const replaced = await target.importBackup(divergent, "replace");
    expect(replaced.decision).toBe("replaced");
    expect((await target.getSession("ses_repo"))?.title).toBe("Divergent title");
    expect((await target.verifyIntegrity()).valid).toBe(true);
  });

  it("rejects invalid backups before writing and preserves the existing store", async () => {
    const repo = await open();
    await buildFinalSession(repo);
    const before = await repo.exportBackup("2026-12-30T12:00:00.000Z");
    await expect(repo.importBackup({ format: "purysho-cadence-backup", schemaVersion: 2 }, "replace")).rejects.toThrow(/Unsupported backup schema/);
    await expect(repo.importBackup({ nonsense: true }, "merge")).rejects.toThrow(/Not a Cadence backup/);
    expect(await repo.exportBackup("2026-12-30T12:00:00.000Z")).toEqual(before);
  });

  it("deletes one session with its audit/operations while leaving rubrics and other sessions intact", async () => {
    const repo = await open();
    const { rubric, session } = await buildFinalSession(repo);
    let second = (await repo.createSession({ ...sessionInput(rubric, "ses_other", 1), mode: "individual" })).session;
    second = (await commit(repo, second, "op_other_turn", { kind: "setTurn", participants: ["par_001"] })).session;
    second = (await commit(repo, second, "op_other_mark", { kind: "scoreSet", participantId: "par_001", criterionId: "a", ticks: 20 })).session;
    await repo.deleteSession(session.id);
    expect(await repo.getSession(session.id)).toBeUndefined();
    expect(await repo.getAudit(session.id)).toEqual([]);
    expect((await repo.getSession("ses_other"))?.records.par_001?.draft?.marks.a).toEqual({ state: "scored", ticks: 20 });
    expect(await repo.listRubrics()).toHaveLength(1);
    expect((await repo.verifyIntegrity()).valid).toBe(true);
    await expect(repo.deleteSession(session.id)).rejects.toBeInstanceOf(StorageConflictError);

    await repo.deleteAllAppData();
    expect(await repo.listSessions()).toEqual([]);
    expect(await repo.listRubrics()).toEqual([]);
    expect(await repo.readAllData()).toEqual({ rubrics: [], sessions: [], events: [] });
    expect((await repo.verifyIntegrity()).valid).toBe(true);
  });
});
