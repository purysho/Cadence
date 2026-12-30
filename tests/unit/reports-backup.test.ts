import { describe, expect, it } from "vitest";
import { buildStudentReportPayload, renderStudentReportHtml, reportFileName, rubricMarkSheetHtml } from "../../src/domain/reports";
import { makeRubric } from "./helpers";
import { SessionHarness } from "./session-fixture";
import { canonicalEqual, canonicalStringify, makeBackupFile, parseBoundedJson, planBackupMerge, serialiseBackup, validateBackup } from "../../src/persistence/backup";
import { makeRubricFile, validateRubric, validateRubricFile } from "../../src/domain/validate";

function reportHarness() {
  const rubric = makeRubric({
    criteria: [
      { id: "a", maxTicks: 40, weightBps: 2000 },
      { id: "b", maxTicks: 80, weightBps: 5000 },
      { id: "c", maxTicks: 40, weightBps: 3000 },
    ],
    mode: "weighted",
    bands: [{ id: "base", minBps: 0, label: "Base" }, { id: "upper", minBps: 8000, label: "Upper" }],
  });
  rubric.title = "Rubric <Title> & \"quotes\"";
  const h = new SessionHarness(rubric, 2, "pair");
  h.command({ kind: "setTurn", participants: ["par_001", "par_002"], taskLabel: "Task <05> & directions" });
  h.command({ kind: "noteSet", participantId: "par_002", field: "privateNote", value: "PARTNER_PRIVATE_SENTINEL" });
  h.command({ kind: "noteSet", participantId: "par_002", field: "publicFeedback", value: "PARTNER_PUBLIC_SENTINEL" });
  h.command({ kind: "scoreSet", participantId: "par_002", criterionId: "a", ticks: 20 });
  for (const [criterionId, ticks] of [["a", 32], ["b", 48], ["c", 36]] as const) h.command({ kind: "scoreSet", participantId: "par_001", criterionId, ticks });
  h.command({ kind: "noteSet", participantId: "par_001", field: "privateNote", value: "PRIVATE_SENTINEL observed evidence" });
  h.command({ kind: "noteSet", participantId: "par_001", field: "publicFeedback", value: "<script>alert('PUBLIC_UNSAFE')</script> & line\nsecond line" });
  h.command({ kind: "finalise", participantId: "par_001" });
  return h;
}

describe("student report privacy and rendering", () => {
  it("uses an explicit allowlist and excludes partner, private and dangerous hidden state from payload and HTML bytes", () => {
    const h = reportHarness();
    const payload = buildStudentReportPayload(h.session, "par_001");
    expect(payload).toMatchObject({
      assessmentTitle: "Synthetic assessment", taskLabel: "Task <05> & directions", learnerRef: "C001", learnerLabel: "", includeLearnerLabel: false,
      rubricRevision: 1, rubricRevisionId: "rub_test_v1", finalRevision: 1, mode: "weighted", displayBps: 7300, bandLabel: "Base", exactFraction: "73 / 100",
    });
    expect(payload.criteria.map((c) => [c.score, c.maximum, c.weightPercent])).toEqual([["8", "10", "20.00%"], ["12", "20", "50.00%"], ["9", "10", "30.00%"]]);
    const serialised = JSON.stringify(payload);
    const html = renderStudentReportHtml(payload);
    for (const secret of ["PARTNER_PRIVATE_SENTINEL", "PARTNER_PUBLIC_SENTINEL", "PRIVATE_SENTINEL", "C002", "par_001", "par_002", "ses_test_001", "score_set", "selectedSnippetIds"]) {
      expect(serialised).not.toContain(secret);
      expect(html).not.toContain(secret);
    }
    expect(html).not.toContain("<script>");
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toContain("<link");
    expect(html).not.toMatch(/https?:\/\//i);
    expect(html).toContain("&lt;script&gt;alert(&#39;PUBLIC_UNSAFE&#39;)&lt;/script&gt; &amp; line\nsecond line");
    expect(html).toContain("Content-Security-Policy");
    expect(html).toContain("default-src &#39;none&#39;".replace(/&#39;/g, "'"));
    expect(html).toContain("73.00%");
    expect(html).toContain("29 / 40 (unweighted)");
    expect(html).toContain("Final revision 1");
    expect(html).toContain("Base");
    expect(reportFileName(payload)).toBe("cadence-Synthetic-assessment-C001-r1.html");
  });

  it("can include the display label, escapes it, and keeps the filename neutral and traversal-safe", () => {
    const h = reportHarness();
    h.session.participants[0]!.displayLabel = "李华 <b>/../../etc/passwd</b>";
    const payload = buildStudentReportPayload(h.session, "par_001", { includeLearnerLabel: true, includeCriterionDescriptions: false });
    expect(payload.learnerLabel).toBe("李华 <b>/../../etc/passwd</b>");
    expect(payload.criteria.every((c) => c.description === "")).toBe(true);
    const html = renderStudentReportHtml(payload);
    expect(html).toContain("李华 &lt;b&gt;/../../etc/passwd&lt;/b&gt;");
    expect(html).not.toContain("<b>/../../etc/passwd</b>");
    const filename = reportFileName(payload);
    expect(filename).not.toContain("/");
    expect(filename).not.toContain("..");
    expect(filename).not.toContain("李华");
  });

  it("blocks reports for draft, non-graded and voided records, and always uses the latest final revision", () => {
    const h = reportHarness();
    expect(() => buildStudentReportPayload(h.session, "par_002")).toThrow(/currently finalised/);
    expect(() => buildStudentReportPayload(h.session, "par_404")).toThrow(/not in this session roster/);
    h.command({ kind: "beginAmendment", participantId: "par_001", reason: "Clerical correction" });
    h.command({ kind: "scoreSet", participantId: "par_001", criterionId: "a", ticks: 40, amendment: true });
    expect(buildStudentReportPayload(h.session, "par_001").finalRevision).toBe(1);
    expect(buildStudentReportPayload(h.session, "par_001").displayBps).toBe(7300);
    h.command({ kind: "commitAmendment", participantId: "par_001" });
    const payload = buildStudentReportPayload(h.session, "par_001");
    expect(payload.finalRevision).toBe(2);
    expect(payload.displayBps).toBe(7700);
    expect(renderStudentReportHtml(payload)).toContain("Final revision 2");
    h.command({ kind: "voidFinal", participantId: "par_001", reason: "Wrong candidate", target: "absent", nonGradedReason: "Not present" });
    expect(() => buildStudentReportPayload(h.session, "par_001")).toThrow(/Voided or draft/);
  });

  it("prints a blank rubric with no learner data, escaped text and a draft-review label", () => {
    const rubric = makeRubric({ review: "draft_review_pending", criteria: [{ id: "a", maxTicks: 40 }] });
    rubric.criteria[0]!.anchors = [{ minTicks: 0, maxTicks: 20, label: "<Low>", descriptor: "A & B" }];
    const html = rubricMarkSheetHtml(rubric);
    expect(html).toContain("Draft rubric — teacher review pending.");
    expect(html).toContain("&lt;Low&gt;");
    expect(html).toContain("A &amp; B");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("Candidate 001");
  });
});

describe("backup, schema and conflict validation", () => {
  it("round-trips a finalised session with exact fractions, history, status and settings in canonical form", () => {
    const h = reportHarness();
    const backup = makeBackupFile({ rubrics: [h.session.rubric], sessions: [h.session], events: h.events.map((event) => ({ sessionId: h.session.id, event })), exportedAt: "2026-12-30T12:00:00.000Z" });
    const serialised = serialiseBackup(backup);
    const parsed = JSON.parse(serialised.json) as unknown;
    const validation = validateBackup(parsed);
    expect(validation.valid, validation.errors.join("; ")).toBe(true);
    expect(validation.counts).toMatchObject({ rubrics: 1, sessions: 1, finals: 1, realSessions: 1 });
    const roundTripped = validation.backup!;
    expect(canonicalEqual(roundTripped.sessions[0], h.session)).toBe(true);
    expect(roundTripped.sessions[0]?.records.par_001?.finals[0]?.result.fraction).toEqual({ n: "73", d: "100" });
    expect(canonicalStringify(backup)).toBe(canonicalStringify(roundTripped));
  });

  it("rejects corrupt JSON, oversize input, newer schema, policy mismatch, sequence gaps and reserved-key pollution", () => {
    expect(parseBoundedJson("{bad")).toEqual({ ok: false, error: "The file is not valid JSON. Nothing was imported." });
    expect(parseBoundedJson("{}", 1)).toEqual({ ok: false, error: "File exceeds the 0 MiB import limit." });
    const base = JSON.parse(JSON.stringify(makeBackupFile({ rubrics: [], sessions: [], events: [], exportedAt: "2026-12-30T12:00:00.000Z" }))) as Record<string, unknown>;
    expect(validateBackup({ ...base, schemaVersion: 2 }).errors[0]).toMatch(/Unsupported backup schema/);
    expect(validateBackup({ ...base, format: "other" }).errors[0]).toMatch(/Not a Cadence backup/);
    expect(validateBackup({ ...base, extra: true }).errors[0]).toMatch(/unknown field/);
    expect(validateBackup({ ...base, rubrics: "nope" }).valid).toBe(false);

    const h = reportHarness();
    const backup = JSON.parse(JSON.stringify(makeBackupFile({ rubrics: [], sessions: [h.session], events: h.events.map((event) => ({ sessionId: h.session.id, event })), exportedAt: "2026-12-30T12:00:00.000Z" }))) as Record<string, any>;
    backup.events.splice(1, 1);
    expect(validateBackup(backup).errors.join(" ")).toMatch(/audit sequence has gaps/);

    const fresh = JSON.parse(JSON.stringify(makeBackupFile({ rubrics: [], sessions: [h.session], events: h.events.map((event) => ({ sessionId: h.session.id, event })), exportedAt: "2026-12-30T12:00:00.000Z" }))) as Record<string, any>;
    fresh.events[1].event.after = JSON.parse('{"__proto__":{"polluted":true}}');
    expect(validateBackup(fresh).errors.join(" ")).toMatch(/reserved key/);

    const policy = JSON.parse(JSON.stringify(makeBackupFile({ rubrics: [], sessions: [h.session], events: h.events.map((event) => ({ sessionId: h.session.id, event })), exportedAt: "2026-12-30T12:00:00.000Z" }))) as Record<string, any>;
    policy.sessions[0].rubric.policy = "cd-score-v99";
    expect(validateBackup(policy).errors.join(" ")).toMatch(/Unsupported scoring policy/);

    const duplicateEvent = JSON.parse(JSON.stringify(makeBackupFile({ rubrics: [], sessions: [h.session], events: h.events.map((event) => ({ sessionId: h.session.id, event })), exportedAt: "2026-12-30T12:00:00.000Z" }))) as Record<string, any>;
    duplicateEvent.events[2].event.id = duplicateEvent.events[1].event.id;
    expect(validateBackup(duplicateEvent).errors.join(" ")).toMatch(/duplicate event ID/);
    const duplicateOp = JSON.parse(JSON.stringify(makeBackupFile({ rubrics: [], sessions: [h.session], events: h.events.map((event) => ({ sessionId: h.session.id, event })), exportedAt: "2026-12-30T12:00:00.000Z" }))) as Record<string, any>;
    duplicateOp.events[2].event.operationId = duplicateOp.events[1].event.operationId;
    expect(validateBackup(duplicateOp).errors.join(" ")).toMatch(/duplicate operation ID/);
  });

  it("deduplicates exact backups and rejects divergent sessions rather than merging them", () => {
    const h = reportHarness();
    const backup = makeBackupFile({ rubrics: [h.session.rubric], sessions: [h.session], events: h.events.map((event) => ({ sessionId: h.session.id, event })), exportedAt: "2026-12-30T12:00:00.000Z" });
    const existing = { rubrics: [h.session.rubric], sessions: [h.session], events: h.events.map((event) => ({ sessionId: h.session.id, event })) };
    const duplicate = planBackupMerge(existing, backup);
    expect(duplicate.decision).toBe("exact-duplicates");
    expect(duplicate.newSessions).toEqual([]);
    expect(duplicate.newEvents).toEqual([]);
    expect(duplicate.conflicts).toEqual([]);

    const divergent = structuredClone(backup);
    divergent.sessions[0]!.title = "Changed title";
    const conflict = planBackupMerge(existing, divergent);
    expect(conflict.decision).toBe("conflict");
    expect(conflict.conflicts[0]).toMatch(/different snapshot or history/);

    const sameLogicalOtherId = structuredClone(backup);
    sameLogicalOtherId.rubrics[0] = { ...sameLogicalOtherId.rubrics[0]!, id: "rub_other_id" };
    const logicalConflict = planBackupMerge(existing, sameLogicalOtherId);
    expect(logicalConflict.decision).toBe("conflict");

    const fresh = planBackupMerge({ rubrics: [], sessions: [], events: [] }, backup);
    expect(fresh.decision).toBe("all-new");
    expect(fresh.newSessions).toHaveLength(1);
    expect(fresh.newRubrics).toHaveLength(1);
    expect(fresh.newEvents).toHaveLength(h.events.length);
  });

  it("validates standalone rubric files and detects identity conflicts without overwriting", () => {
    const rubric = makeRubric();
    const file = makeRubricFile(rubric);
    expect(validateRubricFile(file).valid).toBe(true);
    expect(validateRubricFile({ ...file, schemaVersion: 2 }).valid).toBe(false);
    expect(validateRubricFile({ ...file, format: "other" }).valid).toBe(false);
    const changed = { ...rubric, title: "Changed title" };
    expect(validateRubric(changed).valid).toBe(true);
    const synthetic = { ...rubric, criteria: [{ ...rubric.criteria[0]!, maxTicks: 10 }] };
    expect(validateRubric(synthetic).valid).toBe(false);
    expect(validateRubric({ ...rubric, extra: 1 }).valid).toBe(false);
  });
});
