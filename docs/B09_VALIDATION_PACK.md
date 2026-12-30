# B09 validation pack — educator review and synthetic pilot

**Status:** preparation only. No part of this pack has been completed by a qualified educator, and no classroom pilot, learner data or sign-off is claimed. Cadence v0.1.1 remains a **technical preview**, and all three starter rubrics remain `draft_review_pending`.

**Purpose:** give the project owner and reviewing educators one place to record the human decisions that code cannot satisfy: rubric content review, inclusion and bias review, content licence, and a safe synthetic pilot.

**Related documents:** [CONTENT_REVIEW.md](CONTENT_REVIEW.md), [HELP.md](HELP.md), [PRIVACY.md](PRIVACY.md), [ASSESSMENT_LIMITS.md](ASSESSMENT_LIMITS.md), [RELEASE_HARDENING.md](RELEASE_HARDENING.md).

## 1. Preconditions before any B09 review session

- [ ] The reviewer has read `docs/CONTENT_REVIEW.md` and understands that CD-R001–CD-R003 are original drafts, not examination-board, CEFR or curriculum standards.
- [ ] The review uses synthetic data only: no learner names, recordings, work samples or real marks are entered into Cadence, shared in screenshots or attached to the review record.
- [ ] The app used for the review is a known build (record the version and whether it was the live web demo, a local build, or a desktop installer and its SHA-256).
- [ ] The school’s data-protection lead has confirmed whether and how the school may use the tool with real learner data after review.
- [ ] A reviewer identity, role and date are recorded for each sign-off below.

## 2. Rubric review checklist (repeat per rubric)

Record one row per rubric and reviewer. Tick only what the reviewer has actually checked.

### CD-R001 — Spoken communication — paired or individual (`rub_cd_r001_v1`, 50 points, 5 criteria)

- [ ] Criteria cover the intended speaking construct without double-counting.
- [ ] Every descriptor anchor is clear, observable and age/phase appropriate.
- [ ] Progression between anchors is defensible; whole-point default steps are suitable (or half/quarter steps are justified and configured).
- [ ] Paired-turn rules do not require the partner’s marks to be copied or averaged.
- [ ] Pronunciation is judged as intelligibility only; no penalty for accent, disability or cultural background.
- [ ] Access arrangements (speech, language or communication differences, alternative communication) are addressed.
- [ ] Maximum mark and absence of default grade bands are acceptable, or local bands are defined and recorded.
- [ ] Any wording changes are saved as a new rubric revision and the revision ID is recorded here.

### CD-R002 — Short presentation or demonstration (`rub_cd_r002_v1`, 20 points, 4 criteria)

- [ ] Criteria (relevance, organisation, supporting explanation, communication) are suitable for the intended age and subject.
- [ ] Descriptors distinguish memorised from spontaneous delivery in a fair way, or the rubric states it does not judge delivery mode.
- [ ] Whole-point steps give sufficient discrimination for the intended purpose.
- [ ] Accessible for learners using alternative communication or assistive technology.
- [ ] Maximum mark and absence of default grade bands are acceptable, or local bands are defined and recorded.
- [ ] Any wording changes are saved as a new rubric revision and the revision ID is recorded here.

### CD-R003 — Classroom practical inquiry (`rub_cd_r003_v1`, weighted 20% / 50% / 30%, half points)

- [ ] The three criteria and their weights are justified for the intended practical task.
- [ ] Half-point descriptors are clear and observable under classroom conditions.
- [ ] The 40-point unweighted maximum is meaningful and not mistaken for the weighted result.
- [ ] Cadence cannot judge practical safety or validity; the reviewer confirms the task and supervision requirements are set locally.
- [ ] Weighted arithmetic is understood: exact basis-point weights, exact band matching against the unrounded fraction.
- [ ] Any wording changes are saved as a new rubric revision and the revision ID is recorded here.

## 3. Cross-cutting review checklist

- [ ] **Inclusion and bias:** descriptors do not assume a particular home language, culture, gender, disability or resource-rich setting; examples are neutral.
- [ ] **Cognitive load and language:** descriptors and app labels are plain English (en-GB); jargon is explained.
- [ ] **Accessibility of the workflow:** the reviewer tries keyboard-only marking, dialog focus and Escape, and the 640 px layout; any barrier is reported with steps, browser and device, without learner data.
- [ ] **Missing is not zero:** the reviewer confirms the app never treats an unrecorded criterion as zero and that zero requires an explicit teacher action.
- [ ] **Amendments and voids:** the reviewer walks through one reasoned amendment and one void using synthetic data and confirms history is retained and reasoned.
- [ ] **Reports:** a synthetic student report and class CSV are exported and checked for privacy (no private notes in the student report, no partner data, formula-safe CSV).
- [ ] **Backup and erase:** a synthetic backup is exported, imported, integrity-checked and erased; the reviewer notes any confusion.
- [ ] **Local-only model:** the reviewer understands there is no sync, account recovery or cloud copy, and that data is unencrypted at rest.

## 4. Sign-off template

Copy this block into the project’s review record (not into the app database) for each reviewer and rubric; do not tick any box that was not personally verified.

```text
Rubric / review scope: CD-R00_ — ____________________ (or "cross-cutting")
Reviewer name: ______________________  Role: ______________________
Organisation (optional): _________________________________________
Date (YYYY-MM-DD): ______________  Cadence version reviewed: 0.1.__
Build / asset / SHA-256 (if desktop): ____________________________
Browser or OS: __________________________________________________

Outcome: [ ] Approved as reviewed   [ ] Approved with amendments   [ ] Not approved
New rubric revision ID(s) produced in app (if any): _______________
Amendments required (list criterion + wording): __________________
_______________________________________________________________
Inclusion/bias issues identified: ________________________________
Accessibility barriers observed: _________________________________
Licence / attribution wording agreed: [ ] Yes  [ ] No  [ ] N/A
Any condition on use (e.g. synthetic only, specific age group): ___
_______________________________________________________________
Signature / typed confirmation: ___________________________________
```

Record the completed sign-off in the school’s or project’s document store and reference it from `docs/CONTENT_REVIEW.md`; do not mark a rubric `teacher_reviewed` in the app unless the review actually happened.

## 5. Starter-content licence decision (owner)

The starter rubric text is original Purysho draft material. CC0-1.0 is **proposed only**. Until the owner records a decision, the repository MIT licence applies and no separate public-domain dedication may be assumed.

- [ ] Owner confirms CC0-1.0 for the starter rubric text, or
- [ ] Owner chooses MIT only, or
- [ ] Owner chooses another licence and wording; record it here and in `docs/CONTENT_REVIEW.md`, `README.md` and `LICENSE`.
- Decision recorded by: ______________________  Date: ______________

Third-party names (for example IELTS, CEFR) are referenced only to state what Cadence is not; no affiliation or endorsement is claimed.

## 6. Synthetic paper-versus-Cadence pilot protocol

**Goal:** check that Cadence records the same teacher judgements as the school’s current paper or spreadsheet process, without using real learner data.

1. **Prepare a synthetic class.** Create 6–10 invented candidate references (for example `P001`–`P008`) with neutral display labels. Prepare two or three scripted learner responses on paper or in a separate document; these are fictional and contain no real learner material.
2. **Choose one reviewed rubric revision** (or an adapted copy saved as a new revision). Print or download the blank mark sheet.
3. **Mark on paper first.** One teacher marks all synthetic candidates on paper using the rubric, without looking at Cadence.
4. **Mark independently in Cadence.** Either the same teacher after a break, or a second teacher, marks the same synthetic responses in a fresh session using individual or paired mode. Use explicit zero only where intended; leave at least one criterion unrecorded on purpose to confirm totals stay blocked.
5. **Compare.** Reconcile every criterion mark, status, final/void state and the exact total and percentage. Record disagreements (rubric ambiguity, UI confusion, arithmetic). Do not “fix” Cadence records to match paper without recording the reason as an amendment.
6. **Exercise the correction path.** On one synthetic candidate, start a reasoned amendment, commit a new revision and confirm history; on another, void a final with a reason and confirm it disappears from final exports but stays in history.
7. **Test backup and restore.** Export a full backup, erase all data, import the backup by merge and run the integrity check. Confirm the restored totals match the pre-erase values.
8. **Export and inspect.** Download the class CSV and one student report; check privacy exclusions and formula safety. Do not open real learner data in a spreadsheet for this pilot.
9. **Record results** using the template below and file any defects with steps, browser/OS, version and synthetic IDs only.

```text
Pilot date: ______________  Site/role: ______________________
Cadence version/build: _________________________________________
Rubric revision(s): ____________________________________________
Synthetic candidates: ______   Reviewers: _______________________

Exact agreement on marks: ____ / ____ criteria
Disagreements (criterion, paper vs Cadence, reason): ____________
_______________________________________________________________
Totals/percentages matched after reconciliation: [ ] Yes  [ ] No
Missing-criterion blocking behaved correctly: [ ] Yes  [ ] No
Amendment history worked: [ ] Yes  [ ] No
Void removed final from exports but kept history: [ ] Yes  [ ] No
Backup/erase/restore/integrity matched: [ ] Yes  [ ] No
CSV/report privacy checks passed: [ ] Yes  [ ] No
Usability or accessibility issues: ______________________________
_______________________________________________________________
Overall recommendation: [ ] Proceed to local policy review
                        [ ] Amend rubric/app first
                        [ ] Do not use for real assessment
```

This pilot checks workflow and consistency; it is **not** a reliability or validity study and must not be reported as one.

## 7. Data, permissions and ethics notes for schools

- Cadence is local-only: records live in browser IndexedDB or the desktop app’s local profile, unencrypted. The school remains the data controller and must set lawful basis, retention, access and device-security rules.
- Export backup JSON, CSV and reports only to approved storage; they are not encrypted by Cadence.
- Screenshots, review notes and bug reports must use synthetic data only.
- PWA hosting on GitHub Pages involves ordinary web-server access logs controlled by GitHub, not Cadence; desktop builds need no network for normal use.
- Obtain any permissions your school requires before staff pilot the tool. This pack does not replace school policy, ethics or safeguarding approval.
- If real learner data is later authorised, do not enter it until the school has approved the tool and staff have recorded rubric review.

## 8. Owner decisions required before real assessment use

- [ ] Confirm content licence wording for the starter rubrics (section 5).
- [ ] Confirm brand/name/trademark clearance and public communications wording.
- [ ] Supply a valid public contact address to replace the Linux `.deb` maintainer placeholder.
- [ ] Decide whether to configure Windows code signing and Apple signing/notarisation; do not describe builds as signed until a signed run is verified.
- [ ] Approve publication of v0.1.1 (tag push) after reviewing `docs/RELEASE_HARDENING.md`.
- [ ] Supply the CD-SRS-001 specification if per-ID traceability (`CD-F/N/T`) is required.
- [ ] Record educator, inclusion and bias review outcomes from section 4 before any real learner assessment.
