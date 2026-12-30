import type {
  BasisPoints,
  CompleteScore,
  Criterion,
  CriterionEntry,
  Fraction,
  GradeBand,
  Id,
  PartialScore,
  Result,
  RubricRevision,
  ScoreOutcome,
  Tick,
} from "./types";
import { BPS_DENOMINATOR, SCORE_POLICY, TICKS_PER_POINT } from "./types";

type BigRat = { n: bigint; d: bigint };

export class ScoreValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScoreValidationError";
  }
}

export function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

export function reduce(n: bigint, d: bigint): BigRat {
  if (d <= 0n || n < 0n) throw new ScoreValidationError("Invalid fraction: denominator must be positive and numerator non-negative.");
  if (n === 0n) return { n: 0n, d: 1n };
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}

export function add(a: BigRat, b: BigRat): BigRat {
  return reduce(a.n * b.d + b.n * a.d, a.d * b.d);
}

export function fractionToString(f: BigRat): Fraction {
  return { n: f.n.toString(), d: f.d.toString() };
}

export function fractionFromString(f: Fraction): BigRat {
  if (!/^(0|[1-9]\d*)$/.test(f.n) || !/^[1-9]\d*$/.test(f.d)) throw new ScoreValidationError("Invalid fraction encoding.");
  const rat = reduce(BigInt(f.n), BigInt(f.d));
  if (rat.n.toString() !== f.n || rat.d.toString() !== f.d) throw new ScoreValidationError("Fraction is not in canonical reduced form.");
  return rat;
}

/** Half-up rounding of 10000 * N / D using integer arithmetic only. */
export function roundBps(f: BigRat): BasisPoints {
  if (f.n < 0n || f.d <= 0n) throw new ScoreValidationError("Cannot round an invalid fraction.");
  return Number((20000n * f.n + f.d) / (2n * f.d));
}

export function formatBps(bps: BasisPoints): string {
  if (!Number.isInteger(bps) || bps < 0) throw new ScoreValidationError("Invalid basis points.");
  const whole = Math.floor(bps / 100);
  const frac = String(bps % 100).padStart(2, "0");
  return `${whole}.${frac}%`;
}

export function ticksToPointsString(ticks: Tick): string {
  if (!Number.isInteger(ticks) || ticks < 0) throw new ScoreValidationError("Invalid tick value.");
  const whole = Math.floor(ticks / TICKS_PER_POINT);
  const rem = ticks % TICKS_PER_POINT;
  return rem === 0 ? String(whole) : `${whole}.${String(rem * 25).padStart(2, "0")}`;
}

/** Parses canonical decimal text only: no locale commas, exponent, signs or clamping. */
export function parseMarkToTicks(input: string, stepTicks: 1 | 2 | 4, maxTicks: Tick): Tick {
  const text = input.trim();
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(text)) throw new ScoreValidationError("Enter a plain number such as 0, 7.5 or 7.25.");
  const [wholeRaw, fracRaw = ""] = text.split(".");
  const whole = Number(wholeRaw);
  const frac = fracRaw.padEnd(2, "0");
  const ticks = whole * TICKS_PER_POINT + Number(frac) / 25;
  if (!Number.isInteger(ticks)) throw new ScoreValidationError("Use whole, half or quarter points only.");
  if (ticks < 0 || ticks > maxTicks) throw new ScoreValidationError(`Enter a mark from 0 to ${ticksToPointsString(maxTicks)}.`);
  if (ticks % stepTicks !== 0) {
    const stepPoints = stepTicks === 4 ? "whole" : stepTicks === 2 ? "half" : "quarter";
    throw new ScoreValidationError(`This criterion accepts ${stepPoints}-point steps.`);
  }
  return ticks;
}

export function validateMark(ticks: Tick, criterion: Criterion): boolean {
  return Number.isInteger(ticks) && ticks >= 0 && ticks <= criterion.maxTicks && ticks % criterion.stepTicks === 0;
}

export function validateWeightSum(criteria: Criterion[]): boolean {
  return criteria.length > 0 && criteria.every((c) => Number.isInteger(c.weightBps) && (c.weightBps ?? 0) >= 1 && (c.weightBps ?? 0) <= BPS_DENOMINATOR)
    && criteria.reduce((sum, c) => sum + (c.weightBps ?? 0), 0) === BPS_DENOMINATOR;
}

function exactRatio(rubric: RubricRevision, marks: Record<Id, Tick>): BigRat {
  const criteria = rubric.criteria;
  if (criteria.length === 0) throw new ScoreValidationError("Rubric has no criteria.");
  for (const [criterionId, tick] of Object.entries(marks)) {
    if (!criteria.some((c) => c.id === criterionId)) throw new ScoreValidationError(`Unknown criterion ID: ${criterionId}.`);
    const criterion = criteria.find((c) => c.id === criterionId)!;
    if (!validateMark(tick, criterion)) throw new ScoreValidationError(`Mark ${tick} is invalid for “${criterion.title}”.`);
  }
  let n = 0n;
  if (rubric.mode === "points") {
    for (const c of criteria) {
      const tick = marks[c.id];
      if (tick === undefined) throw new ScoreValidationError("Every criterion needs an explicit mark.");
      n += BigInt(tick);
    }
    return reduce(n, BigInt(criteria.reduce((sum, c) => sum + c.maxTicks, 0)));
  }
  if (!validateWeightSum(criteria)) throw new ScoreValidationError("Criterion weights must be positive and total exactly 100.00%.");
  let total: BigRat = { n: 0n, d: 1n };
  for (const c of criteria) {
    const tick = marks[c.id];
    if (tick === undefined) throw new ScoreValidationError("Every criterion needs an explicit mark.");
    total = add(total, reduce(BigInt(c.weightBps!) * BigInt(tick), BigInt(BPS_DENOMINATOR) * BigInt(c.maxTicks)));
  }
  return total;
}

export function chooseBand(bands: GradeBand[], fraction: BigRat): { bandId: Id | null; usesUnrounded: boolean } {
  if (bands.length === 0) return { bandId: null, usesUnrounded: false };
  const sorted = [...bands].sort((a, b) => b.minBps - a.minBps);
  const selected = sorted.find((b) => fraction.n * BigInt(BPS_DENOMINATOR) >= fraction.d * BigInt(b.minBps)) ?? null;
  if (!selected) return { bandId: null, usesUnrounded: false };
  const rounded = roundBps(fraction);
  const couldHaveReached = sorted.find((b) => b.minBps > selected.minBps && rounded >= b.minBps) ?? null;
  return { bandId: selected.id, usesUnrounded: couldHaveReached !== null };
}

export function computeResultFromMarks(rubric: RubricRevision, marks: Record<Id, Tick>): CompleteScore {
  if (rubric.policy !== SCORE_POLICY) throw new ScoreValidationError(`Unsupported scoring policy: ${String(rubric.policy)}.`);
  const exact = exactRatio(rubric, marks);
  const displayBps = roundBps(exact);
  if (displayBps < 0 || displayBps > BPS_DENOMINATOR) throw new ScoreValidationError("Result outside 0–100%.");
  const band = chooseBand(rubric.bands, exact);
  const rawEarnedTicks = rubric.criteria.reduce((sum, c) => sum + marks[c.id]!, 0);
  const rawMaxTicks = rubric.criteria.reduce((sum, c) => sum + c.maxTicks, 0);
  const result: Result = {
    policy: SCORE_POLICY,
    mode: rubric.mode,
    fraction: fractionToString(exact),
    displayBps,
    rawEarnedTicks,
    rawMaxTicks,
    bandId: band.bandId,
  };
  if (band.usesUnrounded) result.bandUsesUnrounded = true;
  return {
    complete: true,
    fraction: fractionToString(exact),
    displayBps,
    rawEarnedTicks,
    rawMaxTicks,
    bandId: band.bandId,
    bandUsesUnrounded: band.usesUnrounded,
    result,
  };
}

export function evaluateDraft(rubric: RubricRevision, marks: Record<Id, CriterionEntry>): ScoreOutcome {
  const criteria = rubric.criteria;
  const present: Record<Id, Tick> = {};
  let assessedCount = 0;
  let assessedRawTicks = 0;
  let assessedRawMaxTicks = 0;
  let assessedWeightBps = 0;
  for (const criterion of criteria) {
    const entry = marks[criterion.id];
    if (!entry) throw new ScoreValidationError(`Missing criterion state for “${criterion.title}”.`);
    if (entry.state === "scored") {
      if (!validateMark(entry.ticks, criterion)) throw new ScoreValidationError(`Invalid mark for “${criterion.title}”.`);
      present[criterion.id] = entry.ticks;
      assessedCount += 1;
      assessedRawTicks += entry.ticks;
      assessedRawMaxTicks += criterion.maxTicks;
      if (rubric.mode === "weighted") assessedWeightBps += criterion.weightBps ?? 0;
    }
  }
  if (assessedCount !== criteria.length) {
    const partial: PartialScore = {
      complete: false,
      assessedCount,
      criteriaCount: criteria.length,
      assessedRawTicks,
      assessedRawMaxTicks,
      assessedWeightBps,
    };
    return partial;
  }
  return computeResultFromMarks(rubric, present);
}

export function resultMatches(expected: Result, actual: Result): boolean {
  const keys: Array<keyof Result> = ["policy", "mode", "displayBps", "rawEarnedTicks", "rawMaxTicks", "bandId"];
  return keys.every((k) => expected[k] === actual[k]) && expected.fraction.n === actual.fraction.n && expected.fraction.d === actual.fraction.d;
}

export function resultFromFraction(mode: "points" | "weighted", fraction: Fraction, rawEarnedTicks: Tick, rawMaxTicks: Tick, bandId: Id | null): Result {
  const exact = fractionFromString(fraction);
  const displayBps = roundBps(exact);
  return { policy: SCORE_POLICY, mode, fraction: fractionToString(exact), displayBps, rawEarnedTicks, rawMaxTicks, bandId };
}

export function explainCalculation(rubric: RubricRevision, marks: Record<Id, Tick>): string[] {
  const lines: string[] = [];
  if (rubric.mode === "points") {
    const earned = rubric.criteria.map((c) => ticksToPointsString(marks[c.id] ?? 0)).join(" + ");
    const possible = rubric.criteria.map((c) => ticksToPointsString(c.maxTicks)).join(" + ");
    lines.push(`Points total: (${earned}) ÷ (${possible})`);
    lines.push("Each criterion contributes according to its maximum. Marks are never averaged as percentages.");
  } else {
    lines.push("Weighted total: Σ (weight × criterion mark ÷ criterion maximum)");
    for (const c of rubric.criteria) {
      const tick = marks[c.id] ?? 0;
      lines.push(`${c.title}: ${formatBps(c.weightBps ?? 0)} × ${ticksToPointsString(tick)} ÷ ${ticksToPointsString(c.maxTicks)}`);
    }
    lines.push("The raw unweighted total is shown separately and is not used for bands or the final result.");
  }
  const exact = exactRatio(rubric, marks);
  lines.push(`Exact fraction: ${exact.n.toString()} / ${exact.d.toString()}`);
  lines.push("Rounding to two decimal places happens only for display. Grade bands compare the unrounded fraction.");
  return lines;
}
