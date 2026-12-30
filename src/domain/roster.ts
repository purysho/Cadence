import { parseCsv } from "../persistence/csv";
import { LIMITS, type Id, type Participant } from "./types";
import { randomId } from "./ids";
import { textError } from "./validate";

export type RosterInputMode = "list" | "csv";
export type RosterImportOptions = {
  mode: RosterInputMode;
  legacyHeaders?: boolean;
  existing?: Participant[];
  makeId?: (prefix: string) => Id;
  enforceSize?: boolean;
};

export type RosterPreviewRow = {
  line: number;
  ref: string;
  displayLabel: string;
  generatedRef: boolean;
  warning?: string;
};

export type RosterPreview = {
  valid: boolean;
  rows: RosterPreviewRow[];
  errors: string[];
  warnings: string[];
  participants: Participant[];
};

function normaliseRef(ref: string): string {
  return ref.trim().toLocaleLowerCase("en-GB");
}

function nextGeneratedRef(existing: Set<string>, sequence: number): { ref: string; next: number } {
  let n = sequence;
  while (true) {
    const ref = `C${String(n).padStart(3, "0")}`;
    n += 1;
    if (!existing.has(normaliseRef(ref))) return { ref, next: n };
  }
}

/** Preview-first roster parsing for a plain one-label-per-line list or canonical CSV. */
export function previewRoster(input: string, options: RosterImportOptions): RosterPreview {
  const errors: string[] = [];
  const warnings: string[] = [];
  const rows: RosterPreviewRow[] = [];
  const makeId = options.makeId ?? ((prefix: string) => randomId(prefix));
  const existingParticipants = options.existing ?? [];
  if (options.enforceSize !== false && new TextEncoder().encode(input).length > LIMITS.rosterBytes) {
    return { valid: false, rows: [], errors: ["Roster input exceeds the 1 MiB limit."], warnings, participants: [] };
  }
  const existingRefs = new Set<string>();
  for (const p of existingParticipants) {
    if (existingRefs.has(normaliseRef(p.ref))) errors.push(`Existing roster already contains duplicate reference “${p.ref}”.`);
    existingRefs.add(normaliseRef(p.ref));
  }
  let seenRefs = new Set(existingRefs);
  let generated = 1;

  const addRow = (line: number, refInput: string | null, labelInput: string): void => {
    const displayLabel = labelInput.trim();
    if (rows.length >= LIMITS.participantsPerSession - existingParticipants.length) {
      errors.push(`Row ${line}: roster would exceed the ${LIMITS.participantsPerSession}-candidate limit.`);
      return;
    }
    let ref = refInput === null || refInput.trim() === "" ? "" : refInput.trim();
    let generatedRef = false;
    if (ref === "") {
      const gen = nextGeneratedRef(seenRefs, generated);
      ref = gen.ref;
      generated = gen.next;
      generatedRef = true;
    }
    const localErrors: string[] = [];
    const labelErr = textError(displayLabel, `Row ${line} display label`, 1, 80);
    if (labelErr) localErrors.push(labelErr);
    const refErr = textError(ref, `Row ${line} reference`, 1, 64);
    if (refErr) localErrors.push(refErr);
    const folded = normaliseRef(ref);
    if (seenRefs.has(folded)) localErrors.push(`Row ${line}: reference “${ref}” is duplicated. Every candidate needs a unique reference, even when display names match.`);
    if (displayLabel.length > 0 && /^[=+\-@\t\r]/.test(displayLabel.trimStart())) {
      warnings.push(`Row ${line}: the display label looks like a spreadsheet formula. It is treated as plain text and escaped on CSV export.`);
    }
    if (refInput !== null && refInput.trim() !== "" && /^[=+\-@\t\r]/.test(ref)) {
      warnings.push(`Row ${line}: the reference looks like a spreadsheet formula. It is treated as plain text and escaped on CSV export.`);
    }
    if (localErrors.length > 0) {
      errors.push(...localErrors);
      return;
    }
    seenRefs.add(folded);
    rows.push({ line, ref, displayLabel, generatedRef, ...(warnings.length > 0 && warnings[warnings.length - 1]?.startsWith(`Row ${line}:`) ? { warning: warnings[warnings.length - 1] } : {}) });
  };

  if (options.mode === "list") {
    const lines = input.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
    lines.forEach((raw, index) => {
      const line = index + 1;
      if (raw.trim() === "") return;
      if (raw.includes(",") || raw.includes('"')) {
        errors.push(`Line ${line}: commas and quotes are not parsed in simple-list mode. Choose CSV mode or enter one label per line.`);
        return;
      }
      addRow(line, null, raw);
    });
  } else {
    const parsed = parseCsv(input);
    errors.push(...parsed.errors);
    if (parsed.rows.length === 0) {
      errors.push("No CSV rows found. Use the header ref,display_label.");
    } else {
      const header = parsed.rows[0]!;
      const headers = header.cells.map((h) => h.trim().toLowerCase());
      let refColumn = -1;
      let labelColumn = -1;
      const canonical = headers.length === 2 && headers[0] === "ref" && headers[1] === "display_label";
      const labelOnly = headers.length === 1 && headers[0] === "display_label";
      const legacy = headers.length === 2 && headers[0] === "reference" && headers[1] === "name";
      if (canonical) {
        refColumn = 0;
        labelColumn = 1;
      } else if (labelOnly) {
        labelColumn = 0;
      } else if (legacy && options.legacyHeaders) {
        refColumn = 0;
        labelColumn = 1;
      } else {
        errors.push("CSV header must be exactly “ref,display_label” (or “display_label” alone). No rows were imported.");
      }
      if (errors.length === 0) {
        if (parsed.rows.length - 1 > LIMITS.participantsPerSession - existingParticipants.length) {
          errors.push(`CSV would exceed the ${LIMITS.participantsPerSession}-candidate roster limit.`);
        }
        for (const row of parsed.rows.slice(1)) {
          if (row.cells.length !== headers.length) {
            errors.push(`Row ${row.line}: expected ${headers.length} columns, found ${row.cells.length}.`);
            continue;
          }
          if (labelColumn < 0) continue;
          addRow(row.line, refColumn >= 0 ? row.cells[refColumn]! : null, row.cells[labelColumn]!);
        }
      }
    }
  }

  if (rows.length === 0 && errors.length === 0) errors.push("Enter at least one candidate.");
  const baseIndex = existingParticipants.reduce((max, p) => Math.max(max, p.rosterIndex + 1), 0);
  const participants: Participant[] = errors.length === 0
    ? rows.map((row, index) => ({ id: makeId("par"), ref: row.ref, displayLabel: row.displayLabel, rosterIndex: baseIndex + index }))
    : [];
  return { valid: errors.length === 0, rows, errors, warnings, participants };
}

/** Parses a standalone simple-list header-free import used by setup's quick fill. */
export function parseSimpleList(input: string, existing: Participant[] = []): RosterPreview {
  return previewRoster(input, { mode: "list", existing });
}
