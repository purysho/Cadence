/** Strict CSV utilities shared by roster import, backup inspection and teacher exports. */

export type CsvRow = { line: number; cells: string[] };

export function parseCsv(input: string): { rows: CsvRow[]; errors: string[] } {
  const text = input.replace(/^\uFEFF/, "");
  const rows: CsvRow[] = [];
  const errors: string[] = [];
  let cells: string[] = [];
  let field = "";
  let inQuotes = false;
  let line = 1;
  let rowStartLine = 1;
  let quoteClosed = false;

  const finishRow = (): void => {
    cells.push(field);
    field = "";
    quoteClosed = false;
    if (cells.some((cell) => cell.length > 0)) rows.push({ line: rowStartLine, cells });
    cells = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
          quoteClosed = true;
        }
      } else {
        field += ch;
        if (ch === "\n") line += 1;
      }
      continue;
    }
    if (quoteClosed) {
      if (ch === ",") {
        cells.push(field);
        field = "";
        quoteClosed = false;
      } else if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && text[i + 1] === "\n") i += 1;
        finishRow();
        line += 1;
        rowStartLine = line;
      } else if (ch === " " || ch === "\t") {
        // tolerate whitespace after a closing quote
      } else {
        errors.push(`Row starting on line ${rowStartLine}: unexpected text after a closing quote.`);
        quoteClosed = false;
      }
      continue;
    }
    if (ch === '"') {
      if (field.length === 0) {
        inQuotes = true;
      } else {
        errors.push(`Row starting on line ${rowStartLine}: a quote must begin a field.`);
        field += ch;
      }
    } else if (ch === ",") {
      cells.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      finishRow();
      line += 1;
      rowStartLine = line;
    } else {
      field += ch;
    }
  }
  if (inQuotes) {
    errors.push(`Row starting on line ${rowStartLine}: quoted field was not closed.`);
  } else if (field.length > 0 || cells.length > 0 || quoteClosed) {
    finishRow();
  }
  return { rows, errors };
}

const FORMULA_START = /^[\u0000-\u0020\u007f-\u009f]*[=+\-@\t\r\n]/u;

/** Escapes formula-looking text for spreadsheet consumers while preserving Unicode. */
export function guardSpreadsheetText(value: string): string {
  if (FORMULA_START.test(value)) return `'${value}`;
  return value;
}

/** All text cells are quoted; numeric cells are finite non-negative numbers in ASCII. */
export function csvCell(value: string | number | null | undefined, kind: "text" | "number" = "text"): string {
  if (kind === "number") {
    if (value === null || value === undefined || value === "") return "";
    const n = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(n) || n < 0) throw new Error("CSV numeric cells must be finite non-negative numbers.");
    return String(n);
  }
  const text = guardSpreadsheetText(value === null || value === undefined ? "" : String(value));
  return `"${text.replace(/"/g, '""')}"`;
}

export function csvRow(cells: Array<string | number | null | undefined>, numericColumns: Set<number> = new Set()): string {
  return cells.map((cell, index) => csvCell(cell, numericColumns.has(index) ? "number" : "text")).join(",");
}

export function looksLikeFormula(value: string): boolean {
  return FORMULA_START.test(value);
}
