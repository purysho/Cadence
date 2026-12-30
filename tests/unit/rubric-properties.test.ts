import { describe, expect, it } from "vitest";
import starterRubrics from "../../src/content/starter-rubrics.json";
import manifest from "../../src/content/manifest.json";
import { chooseBand, computeResultFromMarks, evaluateDraft, gcd, validateWeightSum } from "../../src/domain/score";
import { validateRubric } from "../../src/domain/validate";
import type { Criterion, RubricRevision } from "../../src/domain/types";
import { makeRubric } from "./helpers";

function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function randomInt(random: () => number, min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1));
}

function randomRubric(random: () => number, mode: "points" | "weighted"): RubricRevision {
  const count = randomInt(random, 1, 6);
  const criteria: Criterion[] = [];
  for (let i = 0; i < count; i += 1) {
    const maxPoints = randomInt(random, 1, 25);
    const stepTicks = ([4, 2, 1] as const)[randomInt(random, 0, 2)]!;
    // Whole-point maxima align with every permitted increment.
    const maxTicks = maxPoints * 4;
    criteria.push({
      id: `c${i + 1}`, title: `Criterion ${i + 1}`, description: "Synthetic", maxTicks, stepTicks,
      ...(mode === "weighted" ? { weightBps: 0 } : {}), anchors: [], snippets: [],
    });
  }
  if (mode === "weighted") {
    // Exact composition: each of the first count-1 parts leaves at least 1 bps for every remaining part.
    let remaining = 10000;
    const parts: number[] = [];
    for (let i = 0; i < count - 1; i += 1) {
      const mustRemain = count - 1 - i;
      const part = randomInt(random, 1, remaining - mustRemain);
      parts.push(part);
      remaining -= part;
    }
    parts.push(remaining);
    criteria.forEach((c, i) => { c.weightBps = parts[i]!; });
    expect(criteria.reduce((sum, c) => sum + (c.weightBps ?? 0), 0)).toBe(10000);
  }
  return makeRubric({ mode, criteria, bands: [{ id: "b0", minBps: 0, label: "Base" }, { id: "b50", minBps: 5000, label: "Middle" }, { id: "b80", minBps: 8000, label: "Upper" }] });
}

function markFor(random: () => number, c: Criterion): number {
  const steps = c.maxTicks / c.stepTicks;
  return randomInt(random, 0, steps) * c.stepTicks;
}

describe("starter content packs", () => {
  it("all three original rubrics validate and stay marked draft_review_pending", () => {
    expect(starterRubrics).toHaveLength(3);
    for (const raw of starterRubrics) {
      const result = validateRubric(raw);
      expect(result.valid, result.errors.join("; ")).toBe(true);
      expect(result.rubric?.review).toBe("draft_review_pending");
      expect(result.rubric?.isStarter).toBe(true);
      expect(result.rubric?.provenance).toMatch(/review pending/i);
    }
    expect(validateWeightSum(validateRubric(starterRubrics[2]).rubric!.criteria)).toBe(true);
    expect(manifest.map((m) => m.id)).toEqual(["CD-R001", "CD-R002", "CD-R003"]);
    for (const item of manifest) {
      expect(item.reviewStatus).toBe("draft_review_pending");
      expect(item.limits.length).toBeGreaterThan(20);
    }
  });
});

describe("seeded property tests for CD-SCORE-V1", () => {
  it("preserves canonical fractions, bounds, monotonicity, full/zero and order invariance across 600 random rubrics", () => {
    const random = rng(20261230);
    for (let iteration = 0; iteration < 600; iteration += 1) {
      const mode = iteration % 2 === 0 ? "points" : "weighted";
      const rubric = randomRubric(random, mode);
      const validation = validateRubric(rubric);
      expect(validation.valid, validation.errors.join("; ")).toBe(true);
      const marks = Object.fromEntries(rubric.criteria.map((c) => [c.id, markFor(random, c)]));
      const result = computeResultFromMarks(rubric, marks);
      const n = BigInt(result.fraction.n);
      const d = BigInt(result.fraction.d);
      expect(n >= 0n && d > 0n && n <= d).toBe(true);
      expect(gcd(n, d)).toBe(1n);
      expect(result.displayBps).toBeGreaterThanOrEqual(0);
      expect(result.displayBps).toBeLessThanOrEqual(10000);
      expect(result.displayBps).toBe(Number((20000n * n + d) / (2n * d)));
      expect(result.rawMaxTicks).toBe(rubric.criteria.reduce((sum, c) => sum + c.maxTicks, 0));

      const full = computeResultFromMarks(rubric, Object.fromEntries(rubric.criteria.map((c) => [c.id, c.maxTicks])));
      expect(full.fraction).toEqual({ n: "1", d: "1" });
      expect(full.displayBps).toBe(10000);
      if (mode === "weighted") {
        expect(validateWeightSum(rubric.criteria)).toBe(true);
      }
      const zero = computeResultFromMarks(rubric, Object.fromEntries(rubric.criteria.map((c) => [c.id, 0])));
      expect(zero.fraction).toEqual({ n: "0", d: "1" });
      expect(zero.displayBps).toBe(0);

      const raised = rubric.criteria.find((c) => marks[c.id]! + c.stepTicks <= c.maxTicks);
      if (raised) {
        const raisedMarks = { ...marks, [raised.id]: marks[raised.id]! + raised.stepTicks };
        const higher = computeResultFromMarks(rubric, raisedMarks);
        expect(BigInt(higher.fraction.n) * d >= n * BigInt(higher.fraction.d)).toBe(true);
        if (result.fraction.n !== "1") expect(BigInt(higher.fraction.n) * d).toBeGreaterThan(n * BigInt(higher.fraction.d));
      }

      const reversed = { ...rubric, criteria: [...rubric.criteria].reverse() };
      expect(computeResultFromMarks(reversed, marks).fraction).toEqual(result.fraction);

      const bands = rubric.bands;
      const selected = chooseBand(bands, { n, d });
      expect(selected.bandId).toBe(result.fraction.n === "0" ? "b0" : result.bandId);
      if (result.bandId === "b80") expect(n * 10000n >= d * 8000n).toBe(true);
      if (result.bandId === "b50") {
        expect(n * 10000n >= d * 5000n).toBe(true);
        expect(n * 10000n >= d * 8000n).toBe(false);
      }
    }
  });

  it("matches weighted and points results when positive weights are exactly proportional to maxima", () => {
    const points = makeRubric({ criteria: [{ id: "a", maxTicks: 8, stepTicks: 4 }, { id: "b", maxTicks: 32, stepTicks: 4 }] });
    const weighted = makeRubric({ mode: "weighted", criteria: [{ id: "a", maxTicks: 8, stepTicks: 4, weightBps: 2000 }, { id: "b", maxTicks: 32, stepTicks: 4, weightBps: 8000 }] });
    expect(computeResultFromMarks(weighted, { a: 4, b: 24 }).fraction).toEqual(computeResultFromMarks(points, { a: 4, b: 24 }).fraction);
    expect(computeResultFromMarks(weighted, { a: 8, b: 0 }).fraction).toEqual({ n: "1", d: "5" });
  });

  it("incomplete drafts never expose a percentage, regardless of missing criterion position", () => {
    const random = rng(1447);
    for (let iteration = 0; iteration < 100; iteration += 1) {
      const rubric = randomRubric(random, iteration % 2 === 0 ? "points" : "weighted");
      const missingIndex = randomInt(random, 0, rubric.criteria.length - 1);
      const entries = Object.fromEntries(rubric.criteria.map((c, index) => [c.id, index === missingIndex ? { state: "unassessed" as const } : { state: "scored" as const, ticks: markFor(random, c) }]));
      const outcome = evaluateDraft(rubric, entries);
      expect(outcome.complete).toBe(false);
      expect("displayBps" in outcome).toBe(false);
      if (!outcome.complete) {
        expect(outcome.assessedCount).toBe(rubric.criteria.length - 1);
        expect(outcome.assessedRawTicks).toBeLessThanOrEqual(outcome.assessedRawMaxTicks);
      }
    }
  });
});
