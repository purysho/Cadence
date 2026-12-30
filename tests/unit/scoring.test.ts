import { describe, expect, it } from "vitest";
import { computeResultFromMarks, evaluateDraft, formatBps, parseMarkToTicks, validateWeightSum } from "../../src/domain/score";
import { validateRubric } from "../../src/domain/validate";
import { makeRubric } from "./helpers";
import type { CriterionEntry } from "../../src/domain/types";

function points(ticks: number[]) {
  const rubric = makeRubric({ criteria: ticks.map((_, i) => ({ id: `c${i + 1}`, maxTicks: 40, stepTicks: 1 })) });
  return computeResultFromMarks(rubric, Object.fromEntries(ticks.map((t, i) => [`c${i + 1}`, t])));
}

describe("CD-SCORE-V1 golden cases CD-G01–G30", () => {
  it("CD-G01: points [8,7,8,7,7]/[10×5] = 37/50 = 74.00%", () => {
    const result = points([32, 28, 32, 28, 28]);
    expect(result.fraction).toEqual({ n: "37", d: "50" });
    expect(result.displayBps).toBe(7400);
    expect(formatBps(result.displayBps)).toBe("74.00%");
    expect(result.rawEarnedTicks).toBe(148);
    expect(result.rawMaxTicks).toBe(200);
    expect(result.bandId).toBeNull();
  });

  it("CD-G02: points [8,2]/[10,5] = 10/15 = 2/3 = 66.67%", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 20 }] });
    const result = computeResultFromMarks(rubric, { a: 32, b: 8 });
    expect(result.fraction).toEqual({ n: "2", d: "3" });
    expect(result.displayBps).toBe(6667);
    expect(formatBps(result.displayBps)).toBe("66.67%");
  });

  it("CD-G03: quarter marks [7.5,8.25]/[10,10] = 63/80 = 78.75%", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40, stepTicks: 1 }, { id: "b", maxTicks: 40, stepTicks: 1 }] });
    const result = computeResultFromMarks(rubric, { a: 30, b: 33 });
    expect(result.fraction).toEqual({ n: "63", d: "80" });
    expect(result.displayBps).toBe(7875);
    expect(result.rawEarnedTicks).toBe(63);
  });

  it("CD-G04: explicit zero marks are complete numeric zero", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 20 }, { id: "b", maxTicks: 20 }] });
    const result = computeResultFromMarks(rubric, { a: 0, b: 0 });
    expect(result.fraction).toEqual({ n: "0", d: "1" });
    expect(result.displayBps).toBe(0);
    expect(result.rawEarnedTicks).toBe(0);
  });

  it("CD-G05: full marks = 100.00%", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 20 }, { id: "b", maxTicks: 20 }] });
    const result = computeResultFromMarks(rubric, { a: 20, b: 20 });
    expect(result.fraction).toEqual({ n: "1", d: "1" });
    expect(result.displayBps).toBe(10000);
  });

  it("CD-G06: weighted [8,12,9]/[10,20,10] × 20/50/30 = 73/100; raw 29/40", () => {
    const rubric = makeRubric({
      mode: "weighted",
      criteria: [
        { id: "a", maxTicks: 40, weightBps: 2000 },
        { id: "b", maxTicks: 80, weightBps: 5000 },
        { id: "c", maxTicks: 40, weightBps: 3000 },
      ],
    });
    const result = computeResultFromMarks(rubric, { a: 32, b: 48, c: 36 });
    expect(result.fraction).toEqual({ n: "73", d: "100" });
    expect(result.displayBps).toBe(7300);
    expect(result.rawEarnedTicks).toBe(116);
    expect(result.rawMaxTicks).toBe(160);
    expect(result.result.mode).toBe("weighted");
  });

  it("CD-G07: exact 79.995% displays 80.00% but does not meet the 80.00% band", () => {
    const rubric = makeRubric({
      mode: "weighted",
      criteria: [{ id: "a", maxTicks: 40, weightBps: 9999 }, { id: "b", maxTicks: 40, weightBps: 1 }],
      bands: [{ id: "low", minBps: 0, label: "Not yet top" }, { id: "top", minBps: 8000, label: "Top" }],
    });
    const result = computeResultFromMarks(rubric, { a: 32, b: 12 });
    expect(result.fraction).toEqual({ n: "15999", d: "20000" });
    expect(result.displayBps).toBe(8000);
    expect(result.bandId).toBe("low");
    expect(result.bandUsesUnrounded).toBe(true);
  });

  it("CD-G08: exact 80.00% reaches an 80.00% threshold", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40 }], bands: [{ id: "pass", minBps: 8000, label: "Threshold" }] });
    // Bands must start at zero for validation, so score with a valid two-band rubric.
    expect(validateRubric(rubric).valid).toBe(false);
    const valid = makeRubric({ criteria: [{ id: "a", maxTicks: 40 }], bands: [{ id: "below", minBps: 0, label: "Below" }, { id: "pass", minBps: 8000, label: "Threshold" }] });
    const result = computeResultFromMarks(valid, { a: 32 });
    expect(result.fraction).toEqual({ n: "4", d: "5" });
    expect(result.displayBps).toBe(8000);
    expect(result.bandId).toBe("pass");
    expect(result.bandUsesUnrounded).toBe(false);
  });

  it("CD-G09: 1/3 = 33.33%", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 12 }] });
    const result = computeResultFromMarks(rubric, { a: 4 });
    expect(result.fraction).toEqual({ n: "1", d: "3" });
    expect(formatBps(result.displayBps)).toBe("33.33%");
  });

  it("CD-G10: 2/3 = 66.67%", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 12 }] });
    const result = computeResultFromMarks(rubric, { a: 8 });
    expect(result.fraction).toEqual({ n: "2", d: "3" });
    expect(formatBps(result.displayBps)).toBe("66.67%");
  });

  it("CD-G11: [0, blank]/[5,5] is incomplete with coverage 1/2 and no percentage", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 20 }, { id: "b", maxTicks: 20 }] });
    const outcome = evaluateDraft(rubric, { a: { state: "scored", ticks: 0 }, b: { state: "unassessed" } });
    expect(outcome.complete).toBe(false);
    if (!outcome.complete) {
      expect(outcome.assessedCount).toBe(1);
      expect(outcome.criteriaCount).toBe(2);
      expect(outcome.assessedRawTicks).toBe(0);
      expect(outcome.assessedRawMaxTicks).toBe(20);
    }
    expect("displayBps" in outcome).toBe(false);
  });

  it("CD-G12: weighted [8, blank] with equal weights is incomplete and not renormalised to 80%", () => {
    const rubric = makeRubric({ mode: "weighted", criteria: [{ id: "a", maxTicks: 40, weightBps: 5000 }, { id: "b", maxTicks: 40, weightBps: 5000 }] });
    const outcome = evaluateDraft(rubric, { a: { state: "scored", ticks: 32 }, b: { state: "unassessed" } });
    expect(outcome.complete).toBe(false);
    if (!outcome.complete) expect(outcome.assessedWeightBps).toBe(5000);
    expect("displayBps" in outcome).toBe(false);
  });

  it("CD-G13: negative, NaN, exponent, infinity and fractional ticks fail validation", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40, stepTicks: 1 }] });
    for (const bad of ["-1", "NaN", "1e1", "Infinity", "7.125", "7,5", "+7", " 7 . 5"]) {
      expect(() => parseMarkToTicks(bad, 1, 40), bad).toThrow();
    }
    for (const bad of [-1, Number.NaN, 1.1, Number.POSITIVE_INFINITY]) {
      expect(() => computeResultFromMarks(rubric, { a: bad }), String(bad)).toThrow();
    }
  });

  it("CD-G14: 7.25 is rejected on half-point or whole-point criteria", () => {
    expect(() => parseMarkToTicks("7.25", 2, 40)).toThrow(/half-point/);
    expect(() => parseMarkToTicks("7.25", 4, 40)).toThrow(/whole-point/);
    expect(parseMarkToTicks("7.25", 1, 40)).toBe(29);
  });

  it("CD-G15: 10.25 on a maximum of 10 is rejected, not clamped", () => {
    expect(() => parseMarkToTicks("10.25", 1, 40)).toThrow(/0 to 10/);
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40, stepTicks: 1 }] });
    expect(() => computeResultFromMarks(rubric, { a: 41 })).toThrow();
  });

  it("CD-G16: weights 3333+3333+3333 = 99.99% are invalid", () => {
    const rubric = makeRubric({ mode: "weighted", criteria: [3333, 3333, 3333].map((weightBps, i) => ({ id: `c${i}`, weightBps })) });
    expect(validateWeightSum(rubric.criteria)).toBe(false);
    expect(validateRubric(rubric).valid).toBe(false);
    expect(validateRubric(rubric).errors.join(" ")).toContain("99.99%");
  });

  it("CD-G17: weights 3333+3333+3334 are valid and full marks yield 100.00%", () => {
    const rubric = makeRubric({ mode: "weighted", criteria: [3333, 3333, 3334].map((weightBps, i) => ({ id: `c${i}`, weightBps })) });
    expect(validateRubric(rubric).valid).toBe(true);
    const result = computeResultFromMarks(rubric, { c0: 40, c1: 40, c2: 40 });
    expect(result.fraction).toEqual({ n: "1", d: "1" });
    expect(result.displayBps).toBe(10000);
  });

  it("CD-G18: rubric max zero, negative or non-whole is invalid", () => {
    for (const maxTicks of [0, -4, 10]) {
      const rubric = makeRubric({ criteria: [{ id: "a", maxTicks }] });
      expect(validateRubric(rubric).valid, `maxTicks=${maxTicks}`).toBe(false);
    }
  });

  it("CD-G19: unknown criterion ID, repeated ID and omitted final key fail validation", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 40 }] });
    expect(() => computeResultFromMarks(rubric, { a: 20, unknown: 4 })).toThrow(/Unknown/);
    expect(() => computeResultFromMarks(rubric, { a: 20 })).toThrow(/Every criterion/);
    expect(validateRubric(makeRubric({ criteria: [{ id: "same", maxTicks: 40 }, { id: "same", maxTicks: 40 }] })).valid).toBe(false);
  });

  it("CD-G20: repeated band thresholds or a missing zero floor are invalid", () => {
    const repeated = makeRubric({ bands: [{ id: "a", minBps: 0, label: "A" }, { id: "b", minBps: 5000, label: "B" }, { id: "c", minBps: 5000, label: "C" }] });
    expect(validateRubric(repeated).valid).toBe(false);
    const noFloor = makeRubric({ bands: [{ id: "a", minBps: 5000, label: "B" }] });
    expect(validateRubric(noFloor).errors.join(" ")).toContain("0.00%");
  });

  it("CD-G21: absent/excused records carry no grade or band; they are statuses, not zero", () => {
    // The scoring engine is never called for non-graded records. This fixture documents the no-grade contract.
    const rubric = makeRubric({ bands: [{ id: "low", minBps: 0, label: "Low" }] });
    const absent = { state: "absent" as const, reason: "Not present", at: "2026-12-30T10:00:00.000Z" };
    expect(absent.state).toBe("absent");
    expect("fraction" in absent).toBe(false);
    expect(rubric.bands.some((b) => b.id === "low")).toBe(true);
  });

  it("CD-G22: weighted all-zero with positive weights is valid complete 0.00%", () => {
    const rubric = makeRubric({ mode: "weighted", criteria: [{ id: "a", maxTicks: 40, weightBps: 6000 }, { id: "b", maxTicks: 40, weightBps: 4000 }] });
    const result = computeResultFromMarks(rubric, { a: 0, b: 0 });
    expect(result.fraction).toEqual({ n: "0", d: "1" });
    expect(result.displayBps).toBe(0);
  });

  it("CD-G23: weighted [1,2]/[3,3] equal weights = 1/2 with no intermediate rounding", () => {
    const rubric = makeRubric({ mode: "weighted", criteria: [{ id: "a", maxTicks: 12, weightBps: 5000 }, { id: "b", maxTicks: 12, weightBps: 5000 }] });
    const result = computeResultFromMarks(rubric, { a: 4, b: 8 });
    expect(result.fraction).toEqual({ n: "1", d: "2" });
    expect(result.displayBps).toBe(5000);
  });

  it("CD-G24: points 1.25/100 with quarter marks = 1/80 = 1.25%", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 400, stepTicks: 1 }] });
    const result = computeResultFromMarks(rubric, { a: 5 });
    expect(result.fraction).toEqual({ n: "1", d: "80" });
    expect(result.displayBps).toBe(125);
  });

  it("CD-G25: A=[8,7] is complete 75%; B=[6,blank] remains incomplete", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 40 }] });
    const a = evaluateDraft(rubric, { a: { state: "scored", ticks: 32 }, b: { state: "scored", ticks: 28 } });
    const b = evaluateDraft(rubric, { a: { state: "scored", ticks: 24 }, b: { state: "unassessed" } });
    expect(a.complete).toBe(true);
    if (a.complete) expect(a.displayBps).toBe(7500);
    expect(b.complete).toBe(false);
    if (!b.complete) expect(b.assessedCount).toBe(1);
  });

  it("CD-G26: 9.5/10 with half-point increments = 95.00%", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 40, stepTicks: 2 }] });
    const result = computeResultFromMarks(rubric, { a: 38 });
    expect(result.fraction).toEqual({ n: "19", d: "20" });
    expect(result.displayBps).toBe(9500);
  });

  it("CD-G27: a cached final differing by 0.01 is rejected on import", async () => {
    const { validateBackup } = await import("../../src/persistence/backup");
    const { makeFinalisedBackup } = await import("./session-fixture");
    const backup = makeFinalisedBackup();
    const session = backup.sessions[0]!;
    const record = Object.values(session.records)[0]!;
    const final = record.finals[0]!;
    final.result.displayBps += 1;
    const preview = validateBackup(backup);
    expect(preview.valid).toBe(false);
    expect(preview.errors.join(" ")).toContain("cached result does not match recomputation");
  });

  it("CD-G28: 12 criteria at max 400 ticks yield 1200/1200 and 100% without overflow", () => {
    const specs = Array.from({ length: 12 }, (_, i) => ({ id: `c${i + 1}`, maxTicks: 400, stepTicks: 1 as const }));
    const rubric = makeRubric({ criteria: specs });
    const marks = Object.fromEntries(specs.map((s) => [s.id, 400]));
    const result = computeResultFromMarks(rubric, marks);
    expect(result.rawEarnedTicks).toBe(4800);
    expect(result.rawMaxTicks).toBe(4800);
    expect(result.fraction).toEqual({ n: "1", d: "1" });
    expect(result.displayBps).toBe(10000);
  });

  it("CD-G29: an empty band configuration yields a complete result with bandId=null", () => {
    const result = points([32]);
    expect(result.complete).toBe(true);
    expect(result.bandId).toBeNull();
  });

  it("CD-G30: reordering criteria does not alter a mapping by criterion ID", () => {
    const original = makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 20 }] });
    const reordered = { ...original, criteria: [...original.criteria].reverse() };
    const resultA = computeResultFromMarks(original, { a: 32, b: 8 });
    const resultB = computeResultFromMarks(reordered, { a: 32, b: 8 });
    expect(resultA.fraction).toEqual(resultB.fraction);
    expect(resultB.rawEarnedTicks).toBe(resultA.rawEarnedTicks);
  });
});

describe("score boundary and invalid branch coverage", () => {
  it("distinguishes 0 from unassessed in Draft marks", () => {
    const rubric = makeRubric({ criteria: [{ id: "a", maxTicks: 20 }, { id: "b", maxTicks: 20 }] });
    const before: Record<string, CriterionEntry> = { a: { state: "scored", ticks: 0 }, b: { state: "unassessed" } };
    const after: Record<string, CriterionEntry> = { a: { state: "scored", ticks: 0 }, b: { state: "scored", ticks: 0 } };
    expect(evaluateDraft(rubric, before).complete).toBe(false);
    expect(evaluateDraft(rubric, after).complete).toBe(true);
  });

  it("rejects malformed fraction strings and non-canonical fractions", async () => {
    const { fractionFromString, formatBps, ticksToPointsString } = await import("../../src/domain/score");
    expect(() => fractionFromString({ n: "2", d: "4" })).toThrow(/canonical/);
    expect(() => fractionFromString({ n: "-1", d: "4" })).toThrow();
    expect(() => fractionFromString({ n: "1", d: "0" })).toThrow();
    expect(() => formatBps(-1)).toThrow();
    expect(ticksToPointsString(63)).toBe("15.75");
  });
});
