import { describe, expect, it } from "vitest";
import { validateSession } from "../../src/domain/invariants";
import { buildClassCsv, buildStudentReportPayload, ReportError, renderStudentReportHtml } from "../../src/domain/reports";
import { candidateStatus, countStatuses, TransitionError } from "../../src/domain/transitions";
import { checkpointTimer, createTimer, formatDuration, interruptTimer, liveElapsed, pauseTimer, resetTimer, resumeInterrupted, startTimer } from "../../src/domain/timer";
import { makeFinalisedBackup, SessionHarness } from "./session-fixture";
import { makeRubric, participants } from "./helpers";

function completePair(harness: SessionHarness): void {
  harness.command({ kind: "setTurn", participants: ["par_001", "par_002"] });
  for (const [criterionId, ticks] of [["a", 32], ["b", 28]] as const) harness.command({ kind: "scoreSet", participantId: "par_001", criterionId, ticks });
  for (const [criterionId, ticks] of [["a", 24], ["b", 24]] as const) harness.command({ kind: "scoreSet", participantId: "par_002", criterionId, ticks });
}

describe("session identity, pair isolation and finalisation", () => {
  it("keeps A/B marks independent, allows A to finalise while B is incomplete, and blocks post-final edits", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 40 }] });
    const h = new SessionHarness(rubric, 3, "pair");
    h.command({ kind: "setTurn", participants: ["par_001", "par_002"] });
    expect(h.session.focusParticipantId).toBe("par_001");
    h.command({ kind: "scoreSet", participantId: "par_001", criterionId: "a", ticks: 32 });
    h.command({ kind: "scoreSet", participantId: "par_002", criterionId: "a", ticks: 24 });
    h.command({ kind: "scoreSet", participantId: "par_001", criterionId: "b", ticks: 28 });

    const first = h.session.records.par_001!;
    const second = h.session.records.par_002!;
    expect(first.draft?.marks.a).toEqual({ state: "scored", ticks: 32 });
    expect(first.draft?.marks.b).toEqual({ state: "scored", ticks: 28 });
    expect(second.draft?.marks.a).toEqual({ state: "scored", ticks: 24 });
    expect(second.draft?.marks.b).toEqual({ state: "unassessed" });
    expect(candidateStatus(first, rubric)).toBe("ready");
    expect(candidateStatus(second, rubric)).toBe("in_progress");

    expect(() => h.command({ kind: "finalise", participantId: "par_002" })).toThrow(/no recorded mark|no recorded mark|still have no recorded mark/);
    h.command({ kind: "finalise", participantId: "par_001" });
    expect(candidateStatus(h.session.records.par_001, rubric)).toBe("finalised");
    expect(candidateStatus(h.session.records.par_002, rubric)).toBe("in_progress");
    expect(h.session.records.par_001?.finals[0]?.result).toMatchObject({ fraction: { n: "3", d: "4" }, displayBps: 7500 });
    expect(h.session.records.par_002?.finals).toHaveLength(0);
    expect(() => h.command({ kind: "scoreSet", participantId: "par_001", criterionId: "a", ticks: 40 })).toThrow(/finalised and locked/);
    expect(() => h.command({ kind: "finalise", participantId: "par_001" })).toThrow(/already finalised/);
    expect(validateSession(h.session).valid, validateSession(h.session).errors.join("; ")).toBe(true);
    expect(h.events.map((e) => e.sequence)).toEqual(h.events.map((_, i) => i + 1));
  });

  it("blocks pairing the same participant twice and enforces individual mode and distinct IDs", () => {
    const pair = new SessionHarness(makeRubric(), 3, "pair");
    expect(() => pair.command({ kind: "setTurn", participants: ["par_001", "par_001"] })).toThrow(/same candidate/);
    expect(() => pair.command({ kind: "setTurn", participants: ["par_001", "par_404"] })).toThrow(/not in this session roster/);
    pair.command({ kind: "setTurn", participants: ["par_001"] });
    expect(pair.session.turns[0]?.participants).toEqual(["par_001"]);
    pair.command({ kind: "setTurn", participants: ["par_001", "par_002"] });
    expect(pair.session.turns).toHaveLength(2);
    expect(pair.session.turns[0]?.endedAt).toBeDefined();

    const individual = new SessionHarness(makeRubric(), 3, "individual");
    expect(() => individual.command({ kind: "setTurn", participants: ["par_001", "par_002"] })).toThrow(/one candidate/);
  });

  it("requires a new participant to be in the active turn before live scoring", () => {
    const h = new SessionHarness(makeRubric(), 3, "pair");
    expect(() => h.command({ kind: "scoreSet", participantId: "par_003", criterionId: "a", ticks: 20 })).toThrow(/active turn/);
    h.command({ kind: "setTurn", participants: ["par_001", "par_002"] });
    expect(() => h.command({ kind: "scoreSet", participantId: "par_003", criterionId: "a", ticks: 20 })).toThrow(/active turn/);
    expect(h.session.records.par_003?.draft).toBeUndefined();
  });

  it("applies explicit zero while leaving the other criterion unassessed until entered", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 20 }, { id: "b", maxTicks: 20 }] });
    const h = new SessionHarness(rubric, 1, "individual");
    h.command({ kind: "setTurn", participants: ["par_001"] });
    h.command({ kind: "scoreSet", participantId: "par_001", criterionId: "a", ticks: 0 });
    expect(candidateStatus(h.session.records.par_001, rubric)).toBe("in_progress");
    expect(() => h.command({ kind: "finalise", participantId: "par_001" })).toThrow(/1 criteria|1 criterion/);
    h.command({ kind: "scoreSet", participantId: "par_001", criterionId: "b", ticks: 0 });
    expect(candidateStatus(h.session.records.par_001, rubric)).toBe("ready");
    h.command({ kind: "finalise", participantId: "par_001" });
    expect(h.session.records.par_001?.finals[0]?.result).toMatchObject({ fraction: { n: "0", d: "1" }, displayBps: 0 });
  });

  it("clears only the focused criterion and logs before/after values", () => {
    const h = new SessionHarness(makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 40 }] }), 1, "individual");
    h.command({ kind: "setTurn", participants: ["par_001"] });
    h.command({ kind: "scoreSet", participantId: "par_001", criterionId: "a", ticks: 20 });
    const event = h.command({ kind: "scoreSet", participantId: "par_001", criterionId: "a", ticks: null });
    expect(h.session.records.par_001?.draft?.marks.a).toEqual({ state: "unassessed" });
    expect(event).toMatchObject({ type: "score_cleared", participantId: "par_001", criterionId: "a", before: 20, after: null });
  });

  it("keeps public feedback, private notes and snippets as manual choices", () => {
    const h = new SessionHarness(makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 40 }] }), 2, "pair");
    h.command({ kind: "setTurn", participants: ["par_001", "par_002"] });
    h.command({ kind: "noteSet", participantId: "par_001", field: "privateNote", value: "PRIVATE_SENTINEL observed evidence" });
    h.command({ kind: "noteSet", participantId: "par_001", field: "publicFeedback", value: "PUBLIC_SENTINEL line one\nline two", selectedSnippetIds: ["s1"] });
    expect(h.session.records.par_001?.draft?.privateNote).toContain("PRIVATE_SENTINEL");
    expect(h.session.records.par_001?.draft?.publicFeedback).toContain("PUBLIC_SENTINEL");
    expect(h.session.records.par_001?.draft?.selectedSnippetIds).toEqual(["s1"]);
    expect(h.session.records.par_002?.draft).toBeUndefined();
    const noteEvent = h.events.filter((e) => e.type === "note_updated").at(-1);
    expect(JSON.stringify(noteEvent)).not.toContain("PRIVATE_SENTINEL");
    expect(JSON.stringify(noteEvent)).not.toContain("PUBLIC_SENTINEL");
  });
});

describe("amendments, voiding and non-graded statuses", () => {
  it("creates a new final revision and preserves the original; cancel leaves it untouched", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 40 }] });
    const h = new SessionHarness(rubric, 2, "pair");
    completePair(h);
    h.command({ kind: "finalise", participantId: "par_001" });
    const original = structuredClone(h.session.records.par_001!.finals[0]!);

    h.command({ kind: "beginAmendment", participantId: "par_001", reason: "Clerical recording error against approved evidence." });
    expect(h.session.records.par_001?.pendingAmendment?.draft.marks.b).toEqual({ state: "scored", ticks: 28 });
    expect(() => h.command({ kind: "beginAmendment", participantId: "par_001", reason: "Duplicate" })).toThrow(/already pending/);
    h.command({ kind: "cancelAmendment", participantId: "par_001" });
    expect(h.session.records.par_001?.finals).toHaveLength(1);
    expect(h.session.records.par_001?.pendingAmendment).toBeUndefined();
    expect(h.session.records.par_001?.finals[0]).toEqual(original);

    h.command({ kind: "beginAmendment", participantId: "par_001", reason: "Clerical recording error against approved evidence." });
    h.command({ kind: "scoreSet", participantId: "par_001", criterionId: "b", ticks: 32, amendment: true });
    expect(() => h.command({ kind: "scoreSet", participantId: "par_002", criterionId: "b", ticks: 20, amendment: true })).toThrow(/no pending amendment/);
    expect(buildClassCsv(h.session).split("\r\n")[1]).toContain('"finalised"');
    h.command({ kind: "commitAmendment", participantId: "par_001" });
    const finals = h.session.records.par_001!.finals;
    expect(finals).toHaveLength(2);
    expect(finals[0]).toEqual(original);
    expect(finals[1]).toMatchObject({ revision: 2, supersedes: original.id, reason: "Clerical recording error against approved evidence." });
    expect(finals[1]?.result).toMatchObject({ fraction: { n: "4", d: "5" }, displayBps: 8000 });
    expect(h.session.records.par_001?.latestFinalId).toBe(finals[1]?.id);
    expect(h.session.records.par_002?.finals).toHaveLength(0);
    expect(h.session.records.par_002?.draft?.marks.b).toEqual({ state: "scored", ticks: 24 });
    expect(validateSession(h.session).valid, validateSession(h.session).errors.join("; ")).toBe(true);
  });

  it("requires a reason for amendment, rejects empty changes from direct totals, and voids with retained history", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 40 }] });
    const h = new SessionHarness(rubric, 2, "pair");
    completePair(h);
    h.command({ kind: "finalise", participantId: "par_001" });
    expect(() => h.command({ kind: "beginAmendment", participantId: "par_001", reason: "   " })).toThrow(/reason/);
    expect(() => h.command({ kind: "voidFinal", participantId: "par_001", reason: "", target: "unassessed" })).toThrow(/reason/);

    h.command({ kind: "beginAmendment", participantId: "par_001", reason: "Check evidence" });
    expect(() => h.command({ kind: "voidFinal", participantId: "par_001", reason: "Wrong learner", target: "unassessed" })).toThrow(/pending amendment/);
    h.command({ kind: "cancelAmendment", participantId: "par_001" });

    const original = structuredClone(h.session.records.par_001!.finals[0]!);
    h.command({ kind: "voidFinal", participantId: "par_001", reason: "Wrong learner selected when finalising.", target: "unassessed" });
    const record = h.session.records.par_001!;
    expect(record.latestFinalId).toBeUndefined();
    expect(record.finals).toEqual([original]);
    expect(record.voids).toHaveLength(1);
    expect(record.voids[0]).toMatchObject({ finalId: original.id, reason: "Wrong learner selected when finalising." });
    expect(candidateStatus(record, rubric)).toBe("unassessed");
    expect(() => buildStudentReportPayload(h.session, "par_001")).toThrow(ReportError);
    const csv = buildClassCsv(h.session);
    const row = csv.split("\r\n").find((line) => line.includes("C001"))!;
    expect(row).toContain('"unassessed"');
    expect(row).not.toContain("75.00");
    expect(h.session.records.par_002?.draft?.marks.a).toEqual({ state: "scored", ticks: 24 });

    h.command({ kind: "setTurn", participants: ["par_001", "par_002"] });
    h.command({ kind: "scoreSet", participantId: "par_001", criterionId: "a", ticks: 36 });
    h.command({ kind: "scoreSet", participantId: "par_001", criterionId: "b", ticks: 36 });
    expect(() => h.command({ kind: "finalise", participantId: "par_001" })).toThrow(/reason/);
    h.command({ kind: "finalise", participantId: "par_001", reason: "Re-entered after voiding from observed evidence." });
    const reFinal = h.session.records.par_001!.finals.at(-1)!;
    expect(reFinal.revision).toBe(2);
    expect(reFinal.supersedes).toBe(original.id);
    expect(reFinal.result.displayBps).toBe(9000);
    expect(h.session.records.par_001!.voids).toHaveLength(1);
    expect(h.session.records.par_001!.finals[0]).toEqual(original);
    expect(validateSession(h.session).valid, validateSession(h.session).errors.join("; ")).toBe(true);
  });

  it("requires a real saved draft before a void is needed, and supports explicit absent/excused correction", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 40 }] });
    const h = new SessionHarness(rubric, 3, "pair");
    completePair(h);
    h.command({ kind: "finalise", participantId: "par_001" });
    expect(() => h.command({ kind: "setNonGraded", participantId: "par_001", state: "absent", reason: "Not present" })).toThrow(/Void final for correction/);

    h.command({ kind: "setTurn", participants: ["par_001", "par_002"] });
    h.command({ kind: "scoreSet", participantId: "par_002", criterionId: "a", ticks: 24 });
    expect(() => h.command({ kind: "setNonGraded", participantId: "par_003", state: "absent", reason: "" })).toThrow(/reason/);
    h.command({ kind: "setNonGraded", participantId: "par_003", state: "absent", reason: "Not present for this task." });
    expect(h.session.records.par_003?.nonGraded?.state).toBe("absent");
    expect(h.session.records.par_003?.draft).toBeUndefined();
    expect(candidateStatus(h.session.records.par_003, rubric)).toBe("absent");
    expect(() => h.command({ kind: "finalise", participantId: "par_003" })).toThrow(/Absent or excused/);
    expect(() => h.command({ kind: "setNonGraded", participantId: "par_003", state: "excused", reason: "Changed mind" })).toThrow(/already marked absent/);
    h.command({ kind: "correctStatus", participantId: "par_003", reason: "Added in error; candidate is in the wrong group." });
    expect(candidateStatus(h.session.records.par_003, rubric)).toBe("unassessed");

    h.command({ kind: "setTurn", participants: ["par_003"] });
    h.command({ kind: "scoreSet", participantId: "par_003", criterionId: "a", ticks: 28 });
    expect(() => h.command({ kind: "setNonGraded", participantId: "par_003", state: "excused", reason: "Approved absence", discardDraftReason: "" })).toThrow(/discarding the draft/);
    h.command({ kind: "setNonGraded", participantId: "par_003", state: "excused", reason: "Approved absence", discardDraftReason: "Observed the wrong candidate." });
    expect(h.session.records.par_003?.draft).toBeUndefined();
    expect(h.session.records.par_003?.nonGraded?.state).toBe("excused");
    expect(h.session.records.par_003?.finals).toHaveLength(0);

    h.command({ kind: "voidFinal", participantId: "par_001", reason: "Marked the wrong candidate.", target: "absent", nonGradedReason: "Candidate was not present." });
    expect(h.session.records.par_001?.latestFinalId).toBeUndefined();
    expect(h.session.records.par_001?.finals).toHaveLength(1);
    expect(h.session.records.par_001?.nonGraded?.state).toBe("absent");
    expect(candidateStatus(h.session.records.par_001, rubric)).toBe("absent");
    const statusCounts = countStatuses(h.session);
    expect(statusCounts).toMatchObject({ total: 3, absent: 1, excused: 1, finalised: 0, pendingAmendments: 0 });
    expect(validateSession(h.session).valid, validateSession(h.session).errors.join("; ")).toBe(true);
  });
});

describe("session review, roster additions and timer state", () => {
  it("tracks exclusive status counts and requires acknowledgement to close with unresolved records", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 40 }] });
    const h = new SessionHarness(rubric, 5, "pair");
    completePair(h);
    h.command({ kind: "finalise", participantId: "par_001" });
    h.command({ kind: "beginAmendment", participantId: "par_001", reason: "Checking one criterion" });
    h.command({ kind: "scoreSet", participantId: "par_002", criterionId: "b", ticks: 28, amendment: false });
    h.command({ kind: "setNonGraded", participantId: "par_004", state: "absent", reason: "Not present" });
    const counts = countStatuses(h.session);
    expect(counts).toEqual({ total: 5, unassessed: 2, in_progress: 0, ready: 1, finalised: 1, absent: 1, excused: 0, pendingAmendments: 1, historicalVoids: 0 });
    expect(() => h.command({ kind: "close", acknowledgeIncomplete: false })).toThrow(/Acknowledge incompleteness/);
    h.command({ kind: "close", acknowledgeIncomplete: true });
    expect(h.session.status).toBe("closed");
    expect(h.session.closeAcknowledgedIncomplete).toBe(true);
    expect(h.session.records.par_002?.finals).toHaveLength(0);
    expect(h.session.records.par_005?.draft).toBeUndefined();
    expect(() => h.command({ kind: "scoreSet", participantId: "par_002", criterionId: "b", ticks: 40, amendment: false })).toThrow(/closed/);
    const snapshot = structuredClone(h.session.rubric);
    h.command({ kind: "reopen" });
    expect(h.session.status).toBe("correction");
    expect(h.session.rubric).toEqual(snapshot);
    h.command({ kind: "cancelAmendment", participantId: "par_001" });
    h.command({ kind: "close", acknowledgeIncomplete: true });
    expect(validateSession(h.session).valid, validateSession(h.session).errors.join("; ")).toBe(true);
  });

  it("adds unassessed candidates without overwriting records and restricts removal after scoring", () => {
    const h = new SessionHarness(makeRubric(), 3, "pair");
    h.command({ kind: "removeParticipant", participantId: "par_003" });
    expect(h.session.participants.map((p) => p.ref)).toEqual(["C001", "C002"]);
    h.command({ kind: "setTurn", participants: ["par_001", "par_002"] });
    h.command({ kind: "scoreSet", participantId: "par_001", criterionId: "a", ticks: 20 });
    expect(() => h.command({ kind: "removeParticipant", participantId: "par_002" })).toThrow(/before the first mark/);
    expect(() => h.command({ kind: "addParticipants", participants: [...participants(1).map((p) => ({ ...p, id: "par_dupe" }))] })).toThrow(/already exists/);
    const added = { id: "par_004", ref: "C004", displayLabel: "Candidate 004", rosterIndex: 99 };
    h.command({ kind: "addParticipants", participants: [added] });
    expect(h.session.participants.at(-1)).toMatchObject({ id: "par_004", ref: "C004", rosterIndex: 2 });
    expect(h.session.records.par_001?.draft?.marks.a).toEqual({ state: "scored", ticks: 20 });
    expect(h.events.at(-1)?.type).toBe("roster_added");
    expect(validateSession(h.session).valid, validateSession(h.session).errors.join("; ")).toBe(true);
  });

  it("runs the timer as a pure convenience only: countdown, pause, interrupt, resume, reset and no score effect", () => {
    let timer = createTimer("down", 240_000, "2026-12-30T10:00:00.000Z");
    expect(timer.status).toBe("idle");
    expect(liveElapsed(timer, 0, 0)).toBe(0);
    timer = startTimer(timer, "2026-12-30T10:00:01.000Z");
    expect(timer.status).toBe("running");
    expect(liveElapsed(timer, 1_200, 1_000)).toBe(200);
    timer = pauseTimer(timer, 1_500, "2026-12-30T10:00:02.500Z");
    expect(timer).toMatchObject({ status: "paused", elapsedMs: 1_500 });
    expect(liveElapsed(timer, 999_999, 0)).toBe(1_500);
    timer = startTimer(timer, "2026-12-30T10:00:10.000Z");
    timer = interruptTimer(timer, "2026-12-30T10:00:12.000Z");
    expect(timer.status).toBe("interrupted");
    expect(liveElapsed(timer, 500_000, 0)).toBe(1_500);
    timer = resumeInterrupted(timer, "2026-12-30T10:01:00.000Z");
    expect(timer.status).toBe("running");
    timer = checkpointTimer(timer, 240_000, "2026-12-30T10:05:00.000Z");
    expect(timer).toMatchObject({ status: "ended", elapsedMs: 240_000 });
    expect(formatDuration(240_000)).toBe("04:00");
    expect(startTimer(timer, "2026-12-30T10:06:00.000Z").status).toBe("ended");
    timer = resetTimer(timer, "2026-12-30T10:07:00.000Z");
    expect(timer).toMatchObject({ status: "idle", elapsedMs: 0 });

    const h = new SessionHarness(makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 40 }] }), 1, "individual");
    h.command({ kind: "setTurn", participants: ["par_001"], timer: { mode: "down", durationMs: 240_000 } });
    h.command({ kind: "scoreSet", participantId: "par_001", criterionId: "a", ticks: 32 });
    const before = structuredClone(h.session.records.par_001?.draft?.marks);
    const running = startTimer(h.session.timer!, "2026-12-30T10:00:03.000Z");
    h.command({ kind: "timer", timer: { ...running, elapsedMs: 30_000 } });
    expect(h.session.records.par_001?.draft?.marks).toEqual(before);
    expect(candidateStatus(h.session.records.par_001, h.session.rubric)).toBe("in_progress");
    expect(h.session.records.par_001?.draft).toBeDefined();
    expect(validateSession(h.session).valid, validateSession(h.session).errors.join("; ")).toBe(true);
  });
});

describe("review fixtures used by portable output tests", () => {
  it("produces a valid finalised backup fixture", () => {
    const backup = makeFinalisedBackup();
    expect(backup.sessions).toHaveLength(1);
    expect(backup.events.length).toBeGreaterThanOrEqual(5);
    expect(backup.events.map((entry) => entry.event.sequence)).toEqual(backup.events.map((_, i) => i + 1));
  });
});
