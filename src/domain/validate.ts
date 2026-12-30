import { SCORE_POLICY, SCHEMA_VERSION, type Anchor, type BasisPoints, type Criterion, type GradeBand, type RubricFile, type RubricRevision, type Snippet } from "./types";
import { validateWeightSum } from "./score";

export type TextOptions = { multiline?: boolean };

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function onlyKeys(value: Record<string, unknown>, allowed: string[], label: string, errors: string[]): void {
  for (const key of Object.keys(value)) {
    if (DANGEROUS_KEYS.has(key) || !allowed.includes(key)) errors.push(`${label}: unknown field “${key}”.`);
  }
}

export function textError(value: unknown, label: string, min: number, max: number, options: TextOptions = {}): string | null {
  if (typeof value !== "string") return `${label} must be text.`;
  const length = value.length;
  if (length < min || length > max) return `${label} must be ${min}–${max} characters.`;
  const forbidden = options.multiline ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/ : /[\u0000-\u001F\u007F]/;
  if (forbidden.test(value)) return `${label} contains unsupported control characters.`;
  if (min > 0 && value.trim().length === 0) return `${label} is required.`;
  return null;
}

function validateAnchor(raw: unknown, index: number, maxTicks: number, errors: string[]): Anchor | null {
  const label = `Criterion anchor ${index + 1}`;
  if (!isPlainObject(raw)) {
    errors.push(`${label} must be an object.`);
    return null;
  }
  onlyKeys(raw, ["minTicks", "maxTicks", "label", "descriptor"], label, errors);
  const before = errors.length;
  const minTicks = raw.minTicks;
  const maxTicksValue = raw.maxTicks;
  if (!Number.isInteger(minTicks) || !Number.isInteger(maxTicksValue) || (minTicks as number) < 0 || (maxTicksValue as number) > maxTicks || (minTicks as number) > (maxTicksValue as number)) {
    errors.push(`${label}: range must lie within 0 and the criterion maximum, with minTicks ≤ maxTicks.`);
  }
  for (const [key, value, min, max, multi] of [
    ["label", raw.label, 1, 80, false],
    ["descriptor", raw.descriptor, 1, 300, true],
  ] as const) {
    const err = textError(value, `${label} ${key}`, min, max, { multiline: multi });
    if (err) errors.push(err);
  }
  if (errors.length > before) return null;
  return {
    minTicks: minTicks as number,
    maxTicks: maxTicksValue as number,
    label: (raw.label as string).trim(),
    descriptor: (raw.descriptor as string).trim(),
  };
}

function validateSnippet(raw: unknown, index: number, errors: string[]): Snippet | null {
  const label = `Feedback snippet ${index + 1}`;
  if (!isPlainObject(raw)) {
    errors.push(`${label} must be an object.`);
    return null;
  }
  onlyKeys(raw, ["id", "text"], label, errors);
  const before = errors.length;
  const idErr = textError(raw.id, `${label} ID`, 1, 100);
  if (idErr) errors.push(idErr);
  const textErr = textError(raw.text, `${label} text`, 1, 300, { multiline: true });
  if (textErr) errors.push(textErr);
  if (errors.length > before) return null;
  return { id: (raw.id as string).trim(), text: (raw.text as string).trim() };
}

function validateCriterion(raw: unknown, index: number, mode: "points" | "weighted", errors: string[]): Criterion | null {
  const label = `Criterion ${index + 1}`;
  if (!isPlainObject(raw)) {
    errors.push(`${label} must be an object.`);
    return null;
  }
  onlyKeys(raw, ["id", "title", "description", "maxTicks", "stepTicks", "weightBps", "anchors", "snippets"], label, errors);
  const before = errors.length;
  const idErr = textError(raw.id, `${label} ID`, 1, 100);
  if (idErr) errors.push(idErr);
  const titleErr = textError(raw.title, `${label} title`, 1, 100);
  if (titleErr) errors.push(titleErr);
  const descErr = textError(raw.description, `${label} description`, 0, 500, { multiline: true });
  if (descErr) errors.push(descErr);
  if (!Number.isInteger(raw.maxTicks) || (raw.maxTicks as number) < 4 || (raw.maxTicks as number) > 400 || (raw.maxTicks as number) % 4 !== 0) {
    errors.push(`${label}: maximum must be a whole number from 1 to 100.`);
  }
  if (raw.stepTicks !== 1 && raw.stepTicks !== 2 && raw.stepTicks !== 4) {
    errors.push(`${label}: permitted increment must be whole, half or quarter points.`);
  } else if (Number.isInteger(raw.maxTicks) && (raw.maxTicks as number) % (raw.stepTicks as number) !== 0) {
    errors.push(`${label}: maximum must align with the permitted increment.`);
  }
  if (mode === "weighted") {
    if (!Number.isInteger(raw.weightBps) || (raw.weightBps as number) < 1 || (raw.weightBps as number) > 10000) {
      errors.push(`${label}: weight must be a positive percentage with at most two decimal places.`);
    }
  } else if (raw.weightBps !== undefined) {
    errors.push(`${label}: weights are not allowed in points mode.`);
  }
  const anchorsRaw = raw.anchors;
  const snippetsRaw = raw.snippets;
  const anchors: Anchor[] = [];
  if (!Array.isArray(anchorsRaw)) {
    errors.push(`${label}: anchors must be a list.`);
  } else if (anchorsRaw.length > 12) {
    errors.push(`${label}: at most 12 anchors are allowed.`);
  } else {
    anchorsRaw.forEach((a, anchorIndex) => {
      const anchor = validateAnchor(a, anchorIndex, Number.isInteger(raw.maxTicks) ? (raw.maxTicks as number) : 0, errors);
      if (anchor) anchors.push(anchor);
    });
    const sorted = [...anchors].sort((a, b) => a.minTicks - b.minTicks);
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i]!.minTicks <= sorted[i - 1]!.maxTicks) errors.push(`${label}: anchor ranges must not overlap.`);
    }
  }
  const snippets: Snippet[] = [];
  if (!Array.isArray(snippetsRaw)) {
    errors.push(`${label}: feedback snippets must be a list.`);
  } else if (snippetsRaw.length > 12) {
    errors.push(`${label}: at most 12 feedback snippets are allowed.`);
  } else {
    snippetsRaw.forEach((s, snippetIndex) => {
      const snippet = validateSnippet(s, snippetIndex, errors);
      if (snippet) snippets.push(snippet);
    });
    const ids = new Set<string>();
    for (const snippet of snippets) {
      if (ids.has(snippet.id)) errors.push(`${label}: snippet IDs must be unique.`);
      ids.add(snippet.id);
    }
  }
  if (errors.length > before) return null;
  return {
    id: (raw.id as string).trim(),
    title: (raw.title as string).trim(),
    description: (raw.description as string).trim(),
    maxTicks: raw.maxTicks as number,
    stepTicks: raw.stepTicks as 1 | 2 | 4,
    ...(mode === "weighted" ? { weightBps: raw.weightBps as BasisPoints } : {}),
    anchors,
    snippets,
  };
}

function validateBand(raw: unknown, index: number, errors: string[]): GradeBand | null {
  const label = `Grade band ${index + 1}`;
  if (!isPlainObject(raw)) {
    errors.push(`${label} must be an object.`);
    return null;
  }
  onlyKeys(raw, ["id", "minBps", "label", "description"], label, errors);
  const before = errors.length;
  const idErr = textError(raw.id, `${label} ID`, 1, 100);
  if (idErr) errors.push(idErr);
  const labelErr = textError(raw.label, `${label} label`, 1, 40);
  if (labelErr) errors.push(labelErr);
  if (raw.description !== undefined) {
    const descErr = textError(raw.description, `${label} description`, 0, 300, { multiline: true });
    if (descErr) errors.push(descErr);
  }
  if (!Number.isInteger(raw.minBps) || (raw.minBps as number) < 0 || (raw.minBps as number) > 10000) {
    errors.push(`${label}: threshold must be a percentage from 0.00% to 100.00%.`);
  }
  if (errors.length > before) return null;
  return {
    id: (raw.id as string).trim(),
    minBps: raw.minBps as number,
    label: (raw.label as string).trim(),
    ...(raw.description !== undefined ? { description: (raw.description as string).trim() } : {}),
  };
}

export type RubricValidationResult = { valid: boolean; errors: string[]; rubric?: RubricRevision };

export function validateRubric(raw: unknown): RubricValidationResult {
  const errors: string[] = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["Rubric must be an object."] };
  onlyKeys(raw, ["id", "logicalId", "revision", "title", "subject", "audience", "objective", "mode", "criteria", "bands", "policy", "review", "provenance", "reviewedAt", "createdAt", "starterId", "isStarter", "archived"], "Rubric", errors);
  const strings: Array<[string, number, number]> = [
    ["id", 1, 100], ["logicalId", 1, 100], ["title", 1, 200], ["subject", 1, 100], ["audience", 1, 100],
    ["objective", 1, 500], ["provenance", 1, 1000], ["createdAt", 1, 40],
  ];
  for (const [key, min, max] of strings) {
    const err = textError(raw[key], `Rubric ${key}`, min, max, { multiline: key === "objective" || key === "provenance" });
    if (err) errors.push(err);
  }
  if (!Number.isInteger(raw.revision) || (raw.revision as number) < 1) errors.push("Rubric revision must be a positive integer.");
  if (raw.policy !== SCORE_POLICY) errors.push(`Unsupported scoring policy. Expected “${SCORE_POLICY}”.`);
  if (raw.mode !== "points" && raw.mode !== "weighted") errors.push("Scoring mode must be points or weighted.");
  if (raw.review !== "draft_review_pending" && raw.review !== "teacher_reviewed") errors.push("Review state is invalid.");
  if (raw.reviewedAt !== undefined) {
    const err = textError(raw.reviewedAt, "Rubric reviewedAt", 1, 40);
    if (err) errors.push(err);
  }
  if (raw.starterId !== undefined) {
    const err = textError(raw.starterId, "Rubric starterId", 1, 100);
    if (err) errors.push(err);
  }
  if (raw.isStarter !== undefined && typeof raw.isStarter !== "boolean") errors.push("Rubric isStarter must be true or false.");
  if (raw.archived !== undefined && typeof raw.archived !== "boolean") errors.push("Rubric archived must be true or false.");

  const mode = raw.mode === "weighted" ? "weighted" : "points";
  const criteria: Criterion[] = [];
  if (!Array.isArray(raw.criteria) || raw.criteria.length < 1 || raw.criteria.length > 12) {
    errors.push("A rubric needs 1–12 criteria.");
  } else {
    raw.criteria.forEach((c, index) => {
      const criterion = validateCriterion(c, index, mode, errors);
      if (criterion) criteria.push(criterion);
    });
    const ids = new Set<string>();
    const titles = new Set<string>();
    for (const c of criteria) {
      if (ids.has(c.id)) errors.push(`Criterion ID “${c.id}” is repeated.`);
      ids.add(c.id);
      const folded = c.title.trim().toLocaleLowerCase("en-GB");
      if (titles.has(folded)) errors.push(`Criterion title “${c.title}” is repeated.`);
      titles.add(folded);
    }
    if (mode === "weighted" && criteria.length === raw.criteria.length && !validateWeightSum(criteria)) {
      const sum = criteria.reduce((total, c) => total + (c.weightBps ?? 0), 0);
      errors.push(`Weights total ${(sum / 100).toFixed(2)}%. They must total exactly 100.00%; Cadence will not adjust them automatically.`);
    }
  }

  const bands: GradeBand[] = [];
  if (!Array.isArray(raw.bands)) {
    errors.push("Grade bands must be a list (it may be empty).");
  } else if (raw.bands.length > 12) {
    errors.push("At most 12 grade bands are allowed.");
  } else {
    raw.bands.forEach((b, index) => {
      const band = validateBand(b, index, errors);
      if (band) bands.push(band);
    });
    if (bands.length > 0) {
      if (bands[0]!.minBps !== 0) errors.push("The first grade band threshold must be 0.00%.");
      const bandIds = new Set<string>();
      const labels = new Set<string>();
      for (let i = 0; i < bands.length; i += 1) {
        const band = bands[i]!;
        if (bandIds.has(band.id)) errors.push(`Grade band ID “${band.id}” is repeated.`);
        bandIds.add(band.id);
        const folded = band.label.toLocaleLowerCase("en-GB");
        if (labels.has(folded)) errors.push(`Grade band label “${band.label}” is repeated.`);
        labels.add(folded);
        if (i > 0 && band.minBps <= bands[i - 1]!.minBps) errors.push("Grade band thresholds must be unique and strictly increasing, with 0.00% first.");
      }
    }
  }

  if (errors.length > 0) return { valid: false, errors };
  return {
    valid: true,
    errors: [],
    rubric: {
      id: (raw.id as string).trim(),
      logicalId: (raw.logicalId as string).trim(),
      revision: raw.revision as number,
      title: (raw.title as string).trim(),
      subject: (raw.subject as string).trim(),
      audience: (raw.audience as string).trim(),
      objective: (raw.objective as string).trim(),
      mode,
      criteria,
      bands,
      policy: SCORE_POLICY,
      review: raw.review as RubricRevision["review"],
      provenance: (raw.provenance as string).trim(),
      ...(raw.reviewedAt !== undefined ? { reviewedAt: raw.reviewedAt as string } : {}),
      createdAt: (raw.createdAt as string).trim(),
      ...(raw.starterId !== undefined ? { starterId: raw.starterId as string } : {}),
      ...(raw.isStarter !== undefined ? { isStarter: raw.isStarter as boolean } : {}),
      ...(raw.archived !== undefined ? { archived: raw.archived as boolean } : {}),
    },
  };
}

export function validateRubricFile(raw: unknown): { valid: boolean; errors: string[]; rubric?: RubricRevision } {
  if (!isPlainObject(raw)) return { valid: false, errors: ["Rubric file must be a JSON object."] };
  const errors: string[] = [];
  onlyKeys(raw, ["format", "schemaVersion", "rubric"], "Rubric file", errors);
  if (raw.format !== "purysho-cadence-rubric") errors.push("Not a Cadence rubric file.");
  if (raw.schemaVersion !== SCHEMA_VERSION) errors.push(`Unsupported rubric schema version. This build reads version ${SCHEMA_VERSION}.`);
  const result = validateRubric(raw.rubric);
  errors.push(...result.errors);
  return { valid: errors.length === 0 && result.valid, errors, ...(result.rubric ? { rubric: result.rubric } : {}) };
}

export function makeRubricFile(rubric: RubricRevision): RubricFile {
  return { format: "purysho-cadence-rubric", schemaVersion: SCHEMA_VERSION, rubric };
}
