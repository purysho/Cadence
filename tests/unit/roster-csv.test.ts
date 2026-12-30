import { describe, expect, it } from "vitest";
import { createSession, applyCommand } from "../../src/domain/transitions";
import { buildClassCsv } from "../../src/domain/reports";
import { previewRoster } from "../../src/domain/roster";
import { csvCell, guardSpreadsheetText, looksLikeFormula, parseCsv } from "../../src/persistence/csv";
import { makeRubric, participants } from "./helpers";

describe("strict CSV parser and spreadsheet-injection protection", () => {
  it("parses BOM, CRLF, quoted commas, doubled quotes and Unicode with original row numbers", () => {
    const parsed = parseCsv('\uFEFFref,display_label\r\nA1,"Smith, Jane"\r\nA2,李华\r\nA3,"Quote ""Q"""\r\n\r\n');
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows).toEqual([
      { line: 1, cells: ["ref", "display_label"] },
      { line: 2, cells: ["A1", "Smith, Jane"] },
      { line: 3, cells: ["A2", "李华"] },
      { line: 4, cells: ["A3", 'Quote "Q"'] },
    ]);
  });

  it("reports malformed quoting without partially accepting it", () => {
    expect(parseCsv('ref,display_label\nA1,"unclosed').errors[0]).toMatch(/not closed/);
    expect(parseCsv('ref,display_label\nA1,"closed"junk').errors[0]).toMatch(/unexpected text/);
    expect(parseCsv('ref,display_label\nA1,bad"quote').errors[0]).toMatch(/must begin a field/);
  });

  it("guards formula-looking text and validates numeric CSV cells", () => {
    expect(guardSpreadsheetText("=HYPERLINK(\"http://example.invalid\")")).toBe("'=HYPERLINK(\"http://example.invalid\")");
    expect(guardSpreadsheetText("  @foo")).toBe("'  @foo");
    expect(guardSpreadsheetText("+SUM(1,2)")).toBe("'+SUM(1,2)");
    expect(guardSpreadsheetText("-2+3")).toBe("'-2+3");
    expect(guardSpreadsheetText("普通文本")).toBe("普通文本");
    expect(looksLikeFormula("\t=1")).toBe(true);
    expect(csvCell('A "quoted" value')).toBe('"A ""quoted"" value"');
    expect(csvCell("", "text")).toBe('""');
    expect(csvCell(74, "number")).toBe("74");
    expect(() => csvCell(-1, "number")).toThrow();
    expect(() => csvCell(Number.NaN, "number")).toThrow();
  });
});

describe("roster preview contract", () => {
  it("imports canonical CSV with generated IDs, Unicode and duplicate display names", () => {
    const preview = previewRoster('ref,display_label\r\nA1,"Smith, Jane"\r\nA2,李华\r\nA3,"Smith, Jane"\r\n', { mode: "csv", makeId: (p) => `${p}_${Math.random()}` });
    expect(preview.valid, preview.errors.join("; ")).toBe(true);
    expect(preview.rows.map((r) => [r.ref, r.displayLabel])).toEqual([["A1", "Smith, Jane"], ["A2", "李华"], ["A3", "Smith, Jane"]]);
    expect(new Set(preview.participants.map((p) => p.id)).size).toBe(3);
    expect(preview.participants.map((p) => p.rosterIndex)).toEqual([0, 1, 2]);
    expect(preview.warnings).toEqual([]);
  });

  it("generates anonymous references when the ref column is blank and in simple-list mode", () => {
    const csv = previewRoster('ref,display_label\n,"First learner"\nC010,"Second learner"\n,"Third learner"\n', { mode: "csv" });
    expect(csv.valid, csv.errors.join("; ")).toBe(true);
    expect(csv.rows.map((r) => r.ref)).toEqual(["C001", "C010", "C002"]);
    expect(csv.rows.map((r) => r.generatedRef)).toEqual([true, false, true]);
    const collision = previewRoster('ref,display_label\n,"First learner"\nC001,"Second learner"\n,"Third learner"\n', { mode: "csv" });
    expect(collision.valid).toBe(false);
    expect(collision.errors.join(" ")).toMatch(/duplicated/);
    const list = previewRoster("Learner one\n\nLearner two\n", { mode: "list", existing: participants(2) });
    expect(list.valid).toBe(true);
    expect(list.rows.map((r) => r.ref)).toEqual(["C003", "C004"]);
    expect(list.participants.map((p) => p.rosterIndex)).toEqual([2, 3]);
  });

  it("blocks duplicate references even with the same name, but allows duplicate names with unique refs", () => {
    const duplicateRef = previewRoster('ref,display_label\nA1,Sam\na1,Sam\n', { mode: "csv" });
    expect(duplicateRef.valid).toBe(false);
    expect(duplicateRef.errors.join(" ")).toMatch(/Reference “a1”|reference “a1” is duplicated/);
    expect(duplicateRef.participants).toEqual([]);
    const existing = previewRoster('ref,display_label\nA1,Sam\n', { mode: "csv" });
    const clash = previewRoster('ref,display_label\n a1 ,Other\n', { mode: "csv", existing: existing.participants });
    expect(clash.valid).toBe(false);
    expect(clash.errors[0]).toMatch(/duplicated/);
  });

  it("rejects unknown/extra columns, missing labels, bad row width and commas in simple-list mode", () => {
    expect(previewRoster('ref,display_label,email\nA1,Sam,sam@example.invalid\n', { mode: "csv" }).errors[0]).toMatch(/header must be exactly/);
    const legacy = previewRoster('reference,name\nA1,Sam\n', { mode: "csv" });
    expect(legacy.valid).toBe(false);
    const legacyAccepted = previewRoster('reference,name\nA1,Sam\n', { mode: "csv", legacyHeaders: true });
    expect(legacyAccepted.valid).toBe(true);
    expect(previewRoster('ref,display_label\nA1,\n', { mode: "csv" }).valid).toBe(false);
    expect(previewRoster('ref,display_label\nA1,Sam,extra\n', { mode: "csv" }).errors[0]).toMatch(/expected 2 columns/);
    expect(previewRoster("Sam, A1\n", { mode: "list" }).errors[0]).toMatch(/Choose CSV mode/);
    expect(previewRoster("   \n\n", { mode: "list" }).valid).toBe(false);
  });

  it("enforces the 1 MiB input limit and 500-candidate limit", () => {
    const oversized = "a".repeat(1024 * 1024 + 1);
    expect(previewRoster(oversized, { mode: "list" }).errors[0]).toMatch(/1 MiB/);
    const rows = "ref,display_label\n" + Array.from({ length: 501 }, (_, i) => `R${i},Learner ${i}`).join("\n");
    expect(previewRoster(rows, { mode: "csv" }).valid).toBe(false);
    expect(previewRoster(rows, { mode: "csv" }).errors.join(" ")).toMatch(/500-candidate/);
  });

  it("warns on formula-looking labels while retaining them as plain text", () => {
    const preview = previewRoster('ref,display_label\n=1+1,"=HYPERLINK(""http://example.invalid"")"\n', { mode: "csv" });
    expect(preview.valid).toBe(true);
    expect(preview.rows[0]?.ref).toBe("=1+1");
    expect(preview.warnings.length).toBeGreaterThanOrEqual(2);
    const list = previewRoster("  +SUM(A1:A2)\n", { mode: "list" });
    expect(list.valid).toBe(true);
    expect(list.warnings[0]).toMatch(/looks like a spreadsheet formula/);
  });
});

describe("teacher-owned class CSV", () => {
  function exportSession() {
    const participantsWithFormula = [
      { id: "p1", ref: "  @C001", displayLabel: '=HYPERLINK("http://example.invalid")', rosterIndex: 0 },
      { id: "p2", ref: "C002", displayLabel: "李华, +quoted", rosterIndex: 1 },
    ];
    const at = "2026-12-30T10:00:00.000Z";
    let session = createSession({
      id: "ses_csv", title: "+Assessment", mode: "pair", rubric: makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 40 }] }),
      participants: participantsWithFormula, at, isDemo: true,
    }).session;
    const run = (index: number, command: Parameters<typeof applyCommand>[1]) => {
      session = applyCommand(session, command, { operationId: `csv_op_${index}`, at, newId: (p) => `${p}_${index}` }).session;
    };
    run(1, { kind: "setTurn", participants: ["p1", "p2"] });
    run(2, { kind: "scoreSet", participantId: "p1", criterionId: "a", ticks: 32 });
    run(3, { kind: "scoreSet", participantId: "p1", criterionId: "b", ticks: 28 });
    run(4, { kind: "scoreSet", participantId: "p2", criterionId: "a", ticks: 24 });
    run(5, { kind: "finalise", participantId: "p1" });
    run(6, { kind: "noteSet", participantId: "p2", field: "privateNote", value: "PRIVATE_NOTE_NOT_IN_CSV" });
    return session;
  }

  it("exports every roster row, blanks non-final numeric fields, guards formulas and hides notes by default", () => {
    const session = exportSession();
    const csv = buildClassCsv(session);
    const parsed = parseCsv(csv);
    expect(parsed.errors).toEqual([]);
    const header = parsed.rows[0]!.cells;
    expect(header).toEqual(expect.arrayContaining(["assessment_id", "criterion_01_a_raw", "criterion_01_a_max", "display_percent", "band", "finalised_at"]));
    expect(header).not.toContain("display_label");
    const rows = parsed.rows.slice(1);
    expect(rows).toHaveLength(2);
    const p1 = Object.fromEntries(header.map((h, i) => [h, rows[0]!.cells[i]]));
    const p2 = Object.fromEntries(header.map((h, i) => [h, rows[1]!.cells[i]]));
    expect(p1["participant_ref"]).toBe("'@C001");
    expect(p1["assessment_title"]).toBe("'+Assessment");
    expect(p1["status"]).toBe("finalised");
    expect(p1["criterion_01_a_raw"]).toBe("8");
    expect(p1["criterion_02_b_raw"]).toBe("7");
    expect(p1["raw_total"]).toBe("15");
    expect(p1["raw_possible"]).toBe("20");
    expect(p1["exact_numerator"]).toBe("3");
    expect(p1["exact_denominator"]).toBe("4");
    expect(p1["display_percent"]).toBe("75.00");
    expect(p1["is_demo"]).toBe("true");
    expect(p2["participant_ref"]).toBe("C002");
    expect(p2["status"]).toBe("in_progress");
    expect(p2["criterion_01_a_raw"]).toBe("");
    expect(p2["display_percent"]).toBe("");
    expect(p2["final_revision"]).toBe("");
    expect(csv).not.toContain("PRIVATE_NOTE_NOT_IN_CSV");
    expect(csv).not.toMatch(/(^|,)"?[=+@]/m);

    const labelled = buildClassCsv(session, { includeLabels: true, includeDrafts: true });
    const labelledParsed = parseCsv(labelled);
    const lh = labelledParsed.rows[0]!.cells;
    const lp1 = Object.fromEntries(lh.map((h, i) => [h, labelledParsed.rows[1]!.cells[i]]));
    expect(lp1["display_label"]).toBe("'=HYPERLINK(\"http://example.invalid\")");
    // A finalised record never exposes draft marks, even when drafts are requested.
    expect(lp1["draft_criterion_01_a_raw"]).toBe("");
    expect(lp1["draft_criterion_02_b_raw"]).toBe("");
    const lp2 = Object.fromEntries(lh.map((h, i) => [h, labelledParsed.rows[2]!.cells[i]]));
    expect(lp2["draft_criterion_01_a_raw"]).toBe("6");
    expect(lp2["draft_criterion_02_b_raw"]).toBe("");
  });

  it("is deterministic for the same frozen rubric and includes weights in weighted mode", () => {
    const weighted = createSession({
      id: "ses_weighted", title: "Weighted", mode: "individual", at: "2026-12-30T10:00:00.000Z", isDemo: true,
      rubric: makeRubric({ mode: "weighted", criteria: [{ id: "a", maxTicks: 40, weightBps: 2000 }, { id: "b", maxTicks: 80, weightBps: 5000 }, { id: "c", maxTicks: 40, weightBps: 3000 }] }),
      participants: [{ id: "p1", ref: "C001", displayLabel: "Candidate", rosterIndex: 0 }],
    }).session;
    const csv = buildClassCsv(weighted);
    expect(csv).toContain('"criterion_01_a_weight_bps"');
    expect(csv).toContain('"scoring_mode"');
    const row = parseCsv(csv).rows[1]!.cells;
    expect(row[parseCsv(csv).rows[0]!.cells.indexOf("criterion_02_b_weight_bps")]).toBe("5000");
    expect(buildClassCsv(weighted)).toBe(csv);
  });
});
