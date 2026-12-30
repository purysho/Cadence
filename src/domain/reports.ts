import { csvCell } from "../persistence/csv";
import { computeResultFromMarks, formatBps, ticksToPointsString } from "./score";
import { candidateStatus, currentFinal } from "./transitions";
import type { CandidateStatus, FinalRecord, Id, Participant, RubricRevision, Session } from "./types";
import { APP_VERSION, SCORE_POLICY } from "./types";

export type StudentReportCriterion = {
  title: string;
  description: string;
  score: string;
  maximum: string;
  weightPercent?: string;
};

export type StudentReportPayload = {
  assessmentTitle: string;
  taskLabel?: string;
  learnerLabel: string;
  learnerRef: string;
  includeLearnerLabel: boolean;
  rubricTitle: string;
  rubricRevision: number;
  rubricRevisionId: string;
  finalRevision: number;
  finalisedAt: string;
  mode: "points" | "weighted";
  criteria: StudentReportCriterion[];
  pointsLabel: string;
  displayBps: number;
  weightedLabel?: string;
  bandLabel?: string;
  bandDescription?: string;
  bandUsesUnrounded: boolean;
  feedback: string;
  policy: "cd-score-v1";
  policyExplanation: string;
  exactFraction: string;
};

export class ReportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReportError";
  }
}

function requireCurrentFinal(session: Session, participantId: Id): { final: FinalRecord; participant: Participant } {
  const participant = session.participants.find((p) => p.id === participantId);
  if (!participant) throw new ReportError("That candidate is not in this session roster.");
  const record = session.records[participantId];
  if (!record || !record.latestFinalId) throw new ReportError("A student report is available only for a currently finalised record. Voided or draft results are blocked.");
  const final = currentFinal(record);
  if (!final) throw new ReportError("The current final record could not be found.");
  const voids = record.voids.some((v) => v.finalId === final.id);
  if (voids) throw new ReportError("A voided final can never be included in a student report.");
  const recomputed = computeResultFromMarks(session.rubric, final.approvedMarks);
  const stored = final.result;
  if (!recomputed.complete || stored.fraction.n !== recomputed.fraction.n || stored.fraction.d !== recomputed.fraction.d || stored.displayBps !== recomputed.displayBps || stored.bandId !== recomputed.bandId) {
    throw new ReportError("The stored final does not match recomputation. The report is blocked.");
  }
  return { final, participant };
}

/** Explicit student-facing allowlist. Never add session, partner, roster or private-note fields here. */
export function buildStudentReportPayload(session: Session, participantId: Id, options: { includeLearnerLabel?: boolean; includeCriterionDescriptions?: boolean } = {}): StudentReportPayload {
  const { final, participant } = requireCurrentFinal(session, participantId);
  const rubric = session.rubric;
  const band = final.result.bandId ? rubric.bands.find((b) => b.id === final.result.bandId) : undefined;
  const includeLabel = Boolean(options.includeLearnerLabel);
  const includeDescriptions = options.includeCriterionDescriptions !== false;
  return {
    assessmentTitle: session.title,
    ...(session.taskLabel?.trim() ? { taskLabel: session.taskLabel.trim() } : {}),
    learnerLabel: includeLabel ? participant.displayLabel : "",
    learnerRef: participant.ref,
    includeLearnerLabel: includeLabel,
    rubricTitle: rubric.title,
    rubricRevision: rubric.revision,
    rubricRevisionId: rubric.id,
    finalRevision: final.revision,
    finalisedAt: final.finalisedAt,
    mode: rubric.mode,
    criteria: rubric.criteria.map((c) => ({
      title: c.title,
      description: includeDescriptions ? c.description : "",
      score: ticksToPointsString(final.approvedMarks[c.id]!),
      maximum: ticksToPointsString(c.maxTicks),
      ...(rubric.mode === "weighted" ? { weightPercent: formatBps(c.weightBps ?? 0) } : {}),
    })),
    pointsLabel: rubric.mode === "points" ? `${ticksToPointsString(final.result.rawEarnedTicks)} / ${ticksToPointsString(final.result.rawMaxTicks)}` : `${ticksToPointsString(final.result.rawEarnedTicks)} / ${ticksToPointsString(final.result.rawMaxTicks)} (unweighted)`,
    displayBps: final.result.displayBps,
    ...(rubric.mode === "weighted" ? { weightedLabel: `${formatBps(final.result.displayBps)} weighted total` } : {}),
    ...(band ? { bandLabel: band.label, ...(band.description ? { bandDescription: band.description } : {}) } : {}),
    bandUsesUnrounded: Boolean(final.result.bandUsesUnrounded),
    feedback: final.studentFeedback,
    policy: SCORE_POLICY,
    policyExplanation: rubric.mode === "weighted"
      ? "Each criterion mark is divided by its maximum and multiplied by its fixed weight. The exact total is then rounded to two decimal places for display; bands use the unrounded value."
      : "Criterion marks are added and divided by the total possible marks. The exact total is then rounded to two decimal places for display; bands use the unrounded value.",
    exactFraction: `${final.result.fraction.n} / ${final.result.fraction.d}`,
  };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function displayDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }).format(date) + " UTC";
  } catch {
    return iso;
  }
}

/** Standalone offline report with no scripts, remote assets, partner data or hidden application state. */
export function renderStudentReportHtml(payload: StudentReportPayload): string {
  const e = escapeHtml;
  const learner = payload.includeLearnerLabel
    ? `${e(payload.learnerLabel)} <span class="ref">(${e(payload.learnerRef)})</span>`
    : e(payload.learnerRef);
  const rows = payload.criteria.map((c) => `<tr><th scope="row"><strong>${e(c.title)}</strong>${c.description ? `<br><span class="desc">${e(c.description)}</span>` : ""}</th><td>${e(c.score)} / ${e(c.maximum)}</td>${c.weightPercent !== undefined ? `<td>${e(c.weightPercent)}</td>` : ""}</tr>`).join("\n");
  const resultLine = payload.mode === "weighted"
    ? `<p class="total">Weighted total: <strong>${e(formatBps(payload.displayBps))}</strong></p><p>Raw criterion marks: ${e(payload.pointsLabel)}</p>`
    : `<p class="total">Total: <strong>${e(payload.pointsLabel)} (${e(formatBps(payload.displayBps))})</strong></p>`;
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>${e(payload.assessmentTitle)} — ${e(payload.learnerRef)}</title>
<style>
:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;background:#fff;color:#173047;font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}main{max-width:820px;margin:0 auto;padding:36px 28px 48px}header{border-bottom:3px solid #176A70;padding-bottom:18px;margin-bottom:24px}.eyebrow{text-transform:uppercase;letter-spacing:.12em;font-size:.75rem;font-weight:700;color:#176A70;margin:0 0 6px}h1{font-size:1.8rem;line-height:1.2;margin:0 0 8px}h2{font-size:1.05rem;margin:28px 0 10px}.meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px 24px;margin:18px 0 0}.meta p{margin:0}.meta span{display:block;font-size:.75rem;text-transform:uppercase;letter-spacing:.08em;color:#526477}.ref{font-weight:400;color:#526477}table{width:100%;border-collapse:collapse;margin:12px 0 22px}th,td{text-align:left;vertical-align:top;padding:10px 12px;border-bottom:1px solid #d8d5cc}thead th{background:#F7F5EF;font-size:.78rem;text-transform:uppercase;letter-spacing:.06em}td{white-space:nowrap;font-variant-numeric:tabular-nums}.desc{font-weight:400;color:#526477;font-size:.93rem}.total{font-size:1.15rem}.feedback{white-space:pre-wrap;background:#F7F5EF;border-left:4px solid #176A70;padding:14px 16px}.note{font-size:.85rem;color:#526477}.band{border:1px solid #B57928;padding:12px 14px;background:#fffaf0}.footer{margin-top:36px;border-top:1px solid #d8d5cc;padding-top:14px;font-size:.8rem;color:#526477}@media(max-width:540px){main{padding:22px 16px}th,td{padding:8px}thead{display:none}tr{display:block;border-bottom:1px solid #d8d5cc;padding:8px 0}th,td{display:block;border:0;white-space:normal;padding:3px 0}}@media print{main{max-width:none;padding:0}body{font-size:11pt}.feedback{break-inside:avoid}tr{break-inside:avoid}}
</style>
</head>
<body>
<main>
<header>
<p class="eyebrow">Teacher-assessed feedback</p>
<h1>${e(payload.assessmentTitle)}</h1>
${payload.taskLabel ? `<p class="meta-inline">Task: ${e(payload.taskLabel)}</p>` : ""}
<div class="meta">
<p><span>Candidate</span>${learner}</p>
<p><span>Rubric</span>${e(payload.rubricTitle)} · revision ${payload.rubricRevision}</p>
<p><span>Feedback record</span>Final revision ${payload.finalRevision} · ${e(displayDate(payload.finalisedAt))}</p>
</div>
</header>
<section aria-labelledby="criteria-heading">
<h2 id="criteria-heading">Criterion marks</h2>
<table>
<thead><tr><th scope="col">Criterion</th><th scope="col">Mark</th>${payload.mode === "weighted" ? '<th scope="col">Weight</th>' : ""}</tr></thead>
<tbody>
${rows}
</tbody>
</table>
</section>
<section aria-labelledby="result-heading">
<h2 id="result-heading">Result</h2>
${resultLine}
${payload.bandLabel ? `<p class="band"><strong>Rubric band: ${e(payload.bandLabel)}</strong>${payload.bandDescription ? `<br>${e(payload.bandDescription)}` : ""}${payload.bandUsesUnrounded ? "<br><span class=\"note\">The band uses the unrounded score. Displayed percentages are rounded to two decimal places.</span>" : ""}</p>` : ""}
<p class="note">${e(payload.policyExplanation)}</p>
</section>
<section aria-labelledby="feedback-heading">
<h2 id="feedback-heading">Teacher feedback</h2>
${payload.feedback.trim() ? `<div class="feedback">${e(payload.feedback)}</div>` : `<p class="note">No written feedback was recorded for this assessment.</p>`}
</section>
<p class="footer">Marks are teacher judgements recorded with Cadence ${e(APP_VERSION)} using scoring policy ${e(payload.policy)}. This standalone feedback sheet contains no partner information, private teacher notes or class result table. Keep it in line with your school’s data policy.</p>
</main>
</body>
</html>
`;
}

export function reportFileName(payload: StudentReportPayload): string {
  const slug = (text: string): string => text.normalize("NFKD").replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "assessment";
  const ref = payload.learnerRef.normalize("NFKD").replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) || "candidate";
  return `cadence-${slug(payload.assessmentTitle)}-${ref}-r${payload.finalRevision}.html`;
}

export type ClassCsvOptions = { includeLabels?: boolean; includeDrafts?: boolean };

export function buildClassCsv(session: Session, options: ClassCsvOptions = {}): string {
  const includeLabels = Boolean(options.includeLabels);
  const includeDrafts = Boolean(options.includeDrafts);
  const criteria = session.rubric.criteria;
  const safeId = (id: string): string => id.replace(/[^A-Za-z0-9_-]/g, "_");
  const criterionHeaders: string[] = [];
  criteria.forEach((c, index) => {
    const position = String(index + 1).padStart(2, "0");
    const base = `criterion_${position}_${safeId(c.id)}`;
    criterionHeaders.push(`${base}_raw`, `${base}_max`);
    if (session.rubric.mode === "weighted") criterionHeaders.push(`${base}_weight_bps`);
  });
  const baseHeaders = [
    "assessment_id", "assessment_title", "is_demo", "rubric_id", "rubric_logical_id", "rubric_revision", "rubric_revision_id", "scoring_policy",
    "participant_ref", ...(includeLabels ? ["display_label"] : []), "status", "pending_amendment", "final_revision",
    ...criterionHeaders,
    "raw_total", "raw_possible", "scoring_mode", "exact_numerator", "exact_denominator", "display_percent", "band", "finalised_at",
  ];
  const draftHeaders = includeDrafts ? criteria.flatMap((c, index) => [`draft_criterion_${String(index + 1).padStart(2, "0")}_${safeId(c.id)}_raw`]) : [];
  const header = [...baseHeaders, ...draftHeaders];
  const output: string[] = [header.map((h) => csvCell(h, "text")).join(",")];

  const numeric = (value: string): string => {
    if (!/^(0|[1-9]\d*)(\.\d+)?$/.test(value)) throw new Error(`Unsafe numeric CSV cell: ${value}`);
    return value;
  };
  const bool = (value: boolean): string => (value ? "true" : "false");
  const rows = [...session.participants].sort((a, b) => a.rosterIndex - b.rosterIndex);
  for (const participant of rows) {
    const record = session.records[participant.id];
    if (!record) throw new Error(`Missing record for ${participant.ref}.`);
    const status: CandidateStatus = candidateStatus(record, session.rubric);
    const final = currentFinal(record);
    const cells: string[] = [
      csvCell(session.id), csvCell(session.title), csvCell(bool(Boolean(session.isDemo))),
      csvCell(session.rubric.id), csvCell(session.rubric.logicalId), numeric(String(session.rubric.revision)), csvCell(session.rubric.id), csvCell(SCORE_POLICY),
      csvCell(participant.ref), ...(includeLabels ? [csvCell(participant.displayLabel)] : []), csvCell(status), csvCell(bool(Boolean(record.pendingAmendment))),
      final ? numeric(String(final.revision)) : "",
    ];
    if (final) {
      for (const c of criteria) {
        cells.push(numeric(ticksToPointsString(final.approvedMarks[c.id]!)), numeric(ticksToPointsString(c.maxTicks)));
        if (session.rubric.mode === "weighted") cells.push(numeric(String(c.weightBps)));
      }
      const recomputed = computeResultFromMarks(session.rubric, final.approvedMarks);
      if (!recomputed.complete || recomputed.fraction.n !== final.result.fraction.n || recomputed.fraction.d !== final.result.fraction.d) throw new Error("Final snapshot verification failed during CSV export.");
      cells.push(
        numeric(ticksToPointsString(final.result.rawEarnedTicks)), numeric(ticksToPointsString(final.result.rawMaxTicks)), csvCell(session.rubric.mode),
        csvCell(final.result.fraction.n), csvCell(final.result.fraction.d), numeric((final.result.displayBps / 100).toFixed(2)),
        csvCell(final.result.bandId ? session.rubric.bands.find((b) => b.id === final.result.bandId)?.label ?? "" : ""), csvCell(final.finalisedAt),
      );
    } else {
      for (const c of criteria) {
        cells.push("", numeric(ticksToPointsString(c.maxTicks)));
        if (session.rubric.mode === "weighted") cells.push(numeric(String(c.weightBps)));
      }
      cells.push("", numeric(ticksToPointsString(criteria.reduce((sum, c) => sum + c.maxTicks, 0))), csvCell(session.rubric.mode), "", "", "", "", "");
    }
    if (includeDrafts) {
      for (const c of criteria) {
        const entry = record.draft?.marks[c.id];
        cells.push(final || !entry || entry.state !== "scored" ? "" : numeric(ticksToPointsString(entry.ticks)));
      }
    }
    output.push(cells.join(","));
  }
  return output.join("\r\n") + "\r\n";
}

export function safeFileSlug(text: string, fallback = "cadence"): string {
  const slug = text.normalize("NFKD").replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
  return slug || fallback;
}

export function rubricMarkSheetHtml(rubric: RubricRevision): string {
  const e = escapeHtml;
  const rows = rubric.criteria.map((c, index) => {
    const anchors = c.anchors.length > 0 ? c.anchors.map((a) => `<li><strong>${e(ticksToPointsString(a.minTicks))}–${e(ticksToPointsString(a.maxTicks))} · ${e(a.label)}</strong> — ${e(a.descriptor)}</li>`).join("") : "<li>No descriptor supplied for this criterion.</li>";
    return `<section><h2>${index + 1}. ${e(c.title)} <span class="max">/ ${e(ticksToPointsString(c.maxTicks))}${rubric.mode === "weighted" ? ` · weight ${e(formatBps(c.weightBps ?? 0))}` : ""}</span></h2>${c.description ? `<p>${e(c.description)}</p>` : ""}<ul>${anchors}</ul><p class="markline">Mark: <span></span></p></section>`;
  }).join("\n");
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${e(rubric.title)} — blank mark sheet</title><style>body{font:14px/1.5 system-ui,sans-serif;color:#173047;max-width:860px;margin:0 auto;padding:28px}h1{margin:0 0 4px}header{border-bottom:2px solid #176A70;margin-bottom:18px}.note{color:#526477;font-size:.9rem}section{break-inside:avoid;border-bottom:1px solid #d8d5cc;padding:10px 0}h2{font-size:1rem;margin:0 0 4px}.max{font-weight:400;color:#526477}ul{margin:6px 0 8px;padding-left:20px}.markline{font-weight:700}.markline span{display:inline-block;min-width:90px;border-bottom:2px solid #173047}@media print{body{padding:0}}</style></head><body><header><h1>${e(rubric.title)}</h1><p>${e(rubric.subject)} · Revision ${rubric.revision} · ${rubric.mode === "points" ? "Points total" : "Weighted total"} · ${e(rubric.policy)}</p><p class="note">Blank paper mark sheet. ${rubric.review === "draft_review_pending" ? "Draft rubric — teacher review pending. " : ""}${e(rubric.provenance)}</p><p>Candidate reference: ____________________ &nbsp; Date: ____________</p></header>${rows}<p class="note">Original Cadence blank mark sheet. No learner data is embedded in this file.</p></body></html>`;
}
