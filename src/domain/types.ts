/** Shared Cadence contracts. Decimal marks are integer quarter-point ticks. */
export type Id = string;
export type Tick = number;
export type BasisPoints = number;
export type ScoreMode = "points" | "weighted";
export type SessionMode = "individual" | "pair";
export type ReviewState = "draft_review_pending" | "teacher_reviewed";

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export type Fraction = { n: string; d: string };

export type Anchor = {
  minTicks: Tick;
  maxTicks: Tick;
  label: string;
  descriptor: string;
};

export type Snippet = { id: Id; text: string };

export type Criterion = {
  id: Id;
  title: string;
  description: string;
  maxTicks: Tick;
  stepTicks: 1 | 2 | 4;
  weightBps?: BasisPoints;
  anchors: Anchor[];
  snippets: Snippet[];
};

export type GradeBand = {
  id: Id;
  minBps: BasisPoints;
  label: string;
  description?: string;
};

export type RubricRevision = {
  id: Id;
  logicalId: Id;
  revision: number;
  title: string;
  subject: string;
  audience: string;
  objective: string;
  mode: ScoreMode;
  criteria: Criterion[];
  bands: GradeBand[];
  policy: "cd-score-v1";
  review: ReviewState;
  provenance: string;
  reviewedAt?: string;
  createdAt: string;
  starterId?: string;
  isStarter?: boolean;
  archived?: boolean;
};

export type Participant = {
  id: Id;
  ref: string;
  displayLabel: string;
  rosterIndex: number;
};

export type CriterionEntry = { state: "unassessed" } | { state: "scored"; ticks: Tick };

export type DraftRecord = {
  participantId: Id;
  marks: Record<Id, CriterionEntry>;
  privateNote: string;
  publicFeedback: string;
  selectedSnippetIds: Id[];
  updatedAt: string;
};

export type Result = {
  policy: "cd-score-v1";
  mode: ScoreMode;
  fraction: Fraction;
  displayBps: BasisPoints;
  rawEarnedTicks: Tick;
  rawMaxTicks: Tick;
  bandId: Id | null;
  bandUsesUnrounded?: boolean;
};

export type FinalRecord = {
  id: Id;
  participantId: Id;
  rubricRevisionId: Id;
  revision: number;
  supersedes?: Id;
  approvedMarks: Record<Id, Tick>;
  result: Result;
  privateNote: string;
  studentFeedback: string;
  finalisedAt: string;
  reason?: string;
};

export type NonGradedState = "absent" | "excused";

export type NonGraded = {
  state: NonGradedState;
  reason: string;
  at: string;
};

export type VoidEntry = { finalId: Id; at: string; reason: string; eventId: Id };

export type PendingAmendment = { basedOn: Id; draft: DraftRecord; reason: string; startedAt: string };

export type CandidateRecord = {
  participantId: Id;
  draft?: DraftRecord;
  finals: FinalRecord[];
  latestFinalId?: Id;
  voids: VoidEntry[];
  nonGraded?: NonGraded;
  pendingAmendment?: PendingAmendment;
};

export type TimerSnapshot = {
  mode: "up" | "down";
  durationMs?: number;
  elapsedMs: number;
  status: "idle" | "running" | "paused" | "interrupted" | "ended";
  checkpointAt: string;
};

export type TaskTurn = {
  id: Id;
  participants: [Id] | [Id, Id];
  taskLabel?: string;
  startedAt: string;
  endedAt?: string;
  timer?: TimerSnapshot;
};

export type AuditType =
  | "session_started"
  | "roster_added"
  | "roster_removed"
  | "turn_started"
  | "score_set"
  | "score_cleared"
  | "note_updated"
  | "draft_deferred"
  | "status_set"
  | "status_corrected"
  | "finalised"
  | "amendment_started"
  | "amendment_cancelled"
  | "amendment_finalised"
  | "final_voided"
  | "session_closed"
  | "session_reopened"
  | "turn_ended"
  | "rubric_acknowledged";

export type AuditEvent = {
  id: Id;
  operationId: Id;
  sequence: number;
  at: string;
  type: AuditType;
  participantId?: Id;
  criterionId?: Id;
  before?: JsonValue;
  after?: JsonValue;
  reason?: string;
};

export type AuditEventDraft = Omit<AuditEvent, "id" | "operationId" | "sequence" | "at">;

export type Session = {
  id: Id;
  title: string;
  mode: SessionMode;
  taskLabel?: string;
  rubric: RubricRevision;
  status: "open" | "closed" | "correction";
  stateRevision: number;
  nextAuditSequence: number;
  participants: Participant[];
  records: Record<Id, CandidateRecord>;
  turns: TaskTurn[];
  activeTurnId?: Id;
  focusParticipantId?: Id;
  activeCriterionId?: Id;
  timer?: TimerSnapshot;
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
  closeAcknowledgedIncomplete?: boolean;
  starterAcknowledgedAt?: string;
  isDemo?: boolean;
};

export type RubricFile = {
  format: "purysho-cadence-rubric";
  schemaVersion: 1;
  rubric: RubricRevision;
};

export type BackupFile = {
  format: "purysho-cadence-backup";
  schemaVersion: 1;
  exportedAt: string;
  appVersion: string;
  rubrics: RubricRevision[];
  sessions: Session[];
  events: Array<{ sessionId: Id; event: AuditEvent }>;
  settings: { locale: "en-GB"; remindersEnabled: boolean };
};

export type CandidateStatus =
  | "unassessed"
  | "in_progress"
  | "ready"
  | "finalised"
  | "absent"
  | "excused";

export type CompleteScore = {
  complete: true;
  fraction: Fraction;
  displayBps: BasisPoints;
  rawEarnedTicks: Tick;
  rawMaxTicks: Tick;
  bandId: Id | null;
  bandUsesUnrounded: boolean;
  result: Result;
};

export type PartialScore = {
  complete: false;
  assessedCount: number;
  criteriaCount: number;
  assessedRawTicks: Tick;
  assessedRawMaxTicks: Tick;
  assessedWeightBps: BasisPoints;
};

export type ScoreOutcome = CompleteScore | PartialScore;

export type MutationResult = { session: Session; event?: AuditEventDraft };

export const APP_VERSION = "0.1.1";
export const SCHEMA_VERSION = 1;
export const SCORE_POLICY = "cd-score-v1" as const;
export const TICKS_PER_POINT = 4;
export const BPS_DENOMINATOR = 10000;
export const LIMITS = {
  importBytes: 20 * 1024 * 1024,
  rosterBytes: 1024 * 1024,
  sessions: 50,
  participantsPerSession: 500,
  rubricRevisions: 500,
  finalRecords: 10000,
  events: 100000,
} as const;

export function emptyRecord(participantId: Id): CandidateRecord {
  return { participantId, finals: [], voids: [] };
}
