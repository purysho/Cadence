# Assessment limits and scope

Cadence is a record-keeping and feedback workbench for teacher-entered criterion marks. It is deliberately narrow. This document states what it does, what it does not do, and the decisions that remain with the school.

## Intended use

- Teachers recording live or post-observation criterion marks during a classroom oral task, presentation, practical demonstration or similar performance.
- Individual or paired assessment where each learner needs an independent record.
- Local record keeping, deliberate finalisation, reasoned correction and export of teacher-authored feedback.
- Low-connectivity classrooms where an offline-capable local tool is preferable to a cloud service.

Cadence is **not** an examination board, an accreditation body, an awarding organisation, an AI marker, a safeguarding tool, an attendance system, a mark book for statutory reporting, a moderation platform or a validated psychometric instrument.

## The teacher remains the assessor

- Every mark, zero, absent/excused status, note, snippet and feedback statement is a teacher decision. Cadence performs exact arithmetic on the marks it is given; it does not decide whether a mark is educationally justified.
- **Missing is never zero.** A criterion without a recorded mark blocks finalisation. “Absent” and “excused” are explicit statuses with reasons and no score, not a mark of zero.
- **No automatic marking or AI feedback.** The app contains no model, no inference, no recording and no speech analysis. Suggested feedback snippets are static teacher-authored rubric content that must be chosen manually.
- **No ranking.** Cadence does not produce league tables, class ranks, normalised scores or comparative judgements.
- **No moderation or comparability guarantee.** Two teachers may record different marks for comparable performance. Schools remain responsible for standardisation, second marking, sampling and appeals.

## Rubric validity and reliability

- The three starter rubrics are unvalidated drafts with review state `draft_review_pending`; see [CONTENT_REVIEW.md](CONTENT_REVIEW.md).
- Exact arithmetic does not make a rubric valid. A mathematically exact total can still be based on vague descriptors, an inappropriate weighting, construct-irrelevant demands or an unfair maximum.
- Teachers must review and adapt every criterion, descriptor, anchor, maximum, weight, band and mark step for the learner’s age, subject, language and approved access arrangements.
- A saved revision marked `teacher_reviewed` records that the teacher ticked a confirmation. It is not independent validation or endorsement.
- Cadence does not check inter-rater reliability, differential item functioning, ceiling/floor effects or score comparability across sessions. Those require separate professional evaluation.

## Scoring scope

- Scoring policy `cd-score-v1` supports points totals or fixed weighted totals with whole points, half points or quarter points, up to the configured limits.
- Results are exact rational values; the two-decimal percentage is a display rounding only. Grade bands, if the teacher configures them, are matched against the exact fraction.
- Only one total per candidate final is stored. There is no built-in resit aggregation, best-of rule, coursework/exam weighting, grade-point conversion, normalisation, age standardisation or statutory composite calculation.
- An amendment appends a new final revision; a void removes a final from current reporting but retains history. The history is an audit aid, not a legal record of every classroom event.
- Import rejects a cached final whose stored result differs from recomputation, sequence gaps and policy mismatches. Integrity checks help detect inconsistency but cannot prove that teacher judgements were sound.

## Reports and external use

- Class CSV and student HTML reports are generic templates. They are not an awarding-body mark submission format, an official transcript, an EHCP/individual education plan or a statutory census return.
- Only currently finalised, unvoided records appear in final report columns. Draft, absent, excused and voided records remain blank in those fields so they cannot be mistaken for a score.
- The student report excludes private notes, partner information and the class table. The teacher should still review a report before sharing it; automated allowlisting cannot catch a learner’s name being typed into teacher feedback.
- CSV formula-injection guards prefix cells that begin like spreadsheet formulas. Schools should still open exports in a controlled way and follow local data-handling rules.
- Accessibility of printed or digital reports remains subject to the school’s adjustments and the recipient’s needs. No formal accessibility audit of generated reports has been run.

## Data protection, retention and security

- Records are stored unencrypted in the browser profile’s IndexedDB on one device. Anyone with access to that profile may access them. Use a managed, encrypted device and an appropriate browser profile.
- There is no server, account, cloud backup, remote wipe or recovery service. Loss of the device, clearing site data, browser profile resets or storage eviction can lose records permanently.
- The teacher or school must export backups, store them securely, set retention periods and delete data when no longer needed. Backups contain private notes and history and are likely to be personal data.
- The school determines lawful basis, privacy notices, data subject request handling, processor agreements for any hosting service, and whether a Data Protection Impact Assessment is needed. Cadence is a local tool, not a data processor.
- Hosting the static site still involves a web host that may keep standard access logs. That does not give the host access to IndexedDB records, but the host’s own terms and logs should be considered.

## Operational and technical limits

- Maximum 50 sessions, 500 candidates per session, 500 rubric revisions, 10,000 final records and 100,000 audit events; import files up to 20 MiB and roster input up to 1 MiB.
- No multi-device merge, accounts, simultaneous editing across devices, or real-time collaboration. Compare-and-set prevents lost updates within one browser’s database; two separate local databases are reconciled only by backup import, and divergent duplicates are blocked rather than merged.
- No automated migration from future schema versions. Backup and rubric files are schema version 1.
- The technical preview is verified with automated Chromium browser flows only. Firefox, Safari, mobile devices, assistive technologies and native installers remain unverified or are not included.
- The bundled convenience timer does not enforce time, stop marking at zero, submit automatically or record breaches. Approved access arrangements remain a human responsibility.

## Professional and ethical use

Cadence should not be used to make high-stakes decisions about a learner without human review and the school’s normal quality assurance. Do not penalise disability, accent, dialect, neurodivergence, cultural background or access arrangements through rubric descriptors or task design. Do not enter more personal data than necessary; neutral references are usually safer than names. Do not use the synthetic demo or its exports for any decision about a real learner.
