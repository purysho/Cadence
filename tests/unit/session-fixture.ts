import { applyCommand, createSession, type Command } from "../../src/domain/transitions";
import type { AuditEvent, BackupFile, RubricRevision, Session } from "../../src/domain/types";
import { makeBackupFile } from "../../src/persistence/backup";
import { ctx, makeRubric, participants } from "./helpers";

export class SessionHarness {
  session: Session;
  events: AuditEvent[];
  private index = 1;

  constructor(rubric: RubricRevision = makeRubric(), participantCount = 2, mode: "individual" | "pair" = "pair", isDemo = false) {
    const at = "2026-12-30T10:00:00.000Z";
    const created = createSession({
      id: "ses_test_001", title: "Synthetic assessment", mode, rubric, participants: participants(participantCount),
      at, isDemo, starterAcknowledged: rubric.review === "draft_review_pending",
    });
    this.session = created.session;
    this.events = created.events.map((event, i) => ({ ...event, id: `evt_start_${i + 1}`, operationId: `op_start_${i + 1}`, sequence: i + 1, at }));
  }

  command(command: Command): AuditEvent | undefined {
    const c = ctx(this.index++);
    const sequence = this.session.nextAuditSequence;
    const result = applyCommand(this.session, command, c);
    this.session = result.session;
    if (!result.event) return undefined;
    const event: AuditEvent = { ...result.event, id: `evt_test_${this.index}`, operationId: c.operationId, sequence, at: c.at };
    this.events.push(event);
    return event;
  }

  backup(): BackupFile {
    return makeBackupFile({ rubrics: [], sessions: [this.session], events: this.events.map((event) => ({ sessionId: this.session.id, event })), exportedAt: "2026-12-30T12:00:00.000Z" });
  }
}

export function makeFinalisedBackup(): BackupFile {
  const harness = new SessionHarness(makeRubric({ criteria: [{ id: "a", maxTicks: 40 }, { id: "b", maxTicks: 40 }] }), 1, "individual");
  harness.command({ kind: "setTurn", participants: ["par_001"] });
  harness.command({ kind: "scoreSet", participantId: "par_001", criterionId: "a", ticks: 32 });
  harness.command({ kind: "scoreSet", participantId: "par_001", criterionId: "b", ticks: 28 });
  harness.command({ kind: "finalise", participantId: "par_001" });
  return harness.backup();
}
