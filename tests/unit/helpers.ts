import type { Criterion, GradeBand, Participant, RubricRevision, ScoreMode } from "../../src/domain/types";

export type CriterionSpec = {
  id?: string;
  title?: string;
  maxTicks?: number;
  stepTicks?: 1 | 2 | 4;
  weightBps?: number;
};

export function makeRubric(options: { mode?: ScoreMode; criteria?: CriterionSpec[]; bands?: GradeBand[]; review?: RubricRevision["review"] } = {}): RubricRevision {
  const mode = options.mode ?? "points";
  const specs = options.criteria ?? [{ id: "a", title: "Criterion A", maxTicks: 40, stepTicks: 4 }];
  const criteria: Criterion[] = specs.map((spec, index) => ({
    id: spec.id ?? `c${index + 1}`,
    title: spec.title ?? `Criterion ${index + 1}`,
    description: `Description for criterion ${index + 1}.`,
    maxTicks: spec.maxTicks ?? 40,
    stepTicks: spec.stepTicks ?? 4,
    ...(mode === "weighted" ? { weightBps: spec.weightBps ?? Math.floor(10000 / specs.length) } : {}),
    anchors: [],
    snippets: [],
  }));
  return {
    id: "rub_test_v1",
    logicalId: "test-rubric",
    revision: 1,
    title: "Test rubric",
    subject: "Testing",
    audience: "Reviewer",
    objective: "Exercise exact scoring.",
    mode,
    criteria,
    bands: options.bands ?? [],
    policy: "cd-score-v1",
    review: options.review ?? "teacher_reviewed",
    provenance: "Original synthetic test fixture.",
    reviewedAt: "2026-12-30T00:00:00.000Z",
    createdAt: "2026-12-30T00:00:00.000Z",
  };
}

export function participants(count = 4): Participant[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `par_${String(index + 1).padStart(3, "0")}`,
    ref: `C${String(index + 1).padStart(3, "0")}`,
    displayLabel: `Candidate ${String(index + 1).padStart(3, "0")}`,
    rosterIndex: index,
  }));
}

export function ctx(index = 1) {
  return { operationId: `op_test_${index}`, at: `2026-12-30T10:00:${String(index).padStart(2, "0")}.000Z`, newId: (prefix: string) => `${prefix}_test_${index}` };
}

export function weights(...bps: number[]): CriterionSpec[] {
  return bps.map((weightBps, index) => ({ id: `c${index + 1}`, maxTicks: 40, stepTicks: 4, weightBps }));
}
