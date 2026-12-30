# ADR 0001 — Local-first browser architecture for Cadence

- **Status:** Accepted for v0.1.0
- **Date:** 30 December 2026
- **Decision owners:** Cadence project
- **Related documents:** [PRIVACY.md](../PRIVACY.md), [RELEASE_CANDIDATE.md](../RELEASE_CANDIDATE.md), [TRACEABILITY.md](../TRACEABILITY.md)

## Context

Cadence is a classroom assessment workbench used by a teacher while observing learners. The tool handles marks, teacher notes and feedback that are personal and potentially sensitive. The requirements are explicit that Cadence must be free, offline-first and teacher-controlled, with no backend, accounts, AI grading, recording, telemetry, external runtime fonts or paid dependencies. It must remain usable in classrooms with unreliable connectivity and must produce exact, auditable results without silently editing history.

A conventional cloud application would introduce account management, hosting costs, server-side personal data, network dependence and a much larger security and data-protection surface. Those costs conflict with the requirement that records stay with the teacher and that the app work without a service.

## Decision

1. **Build as a static client-side single-page application** using Vite, React and strict TypeScript. The production output is a self-contained `dist/` bundle with a restrictive Content Security Policy and no remote runtime assets or network APIs in feature code.
2. **Persist locally in IndexedDB** through the native browser API, with no ORM and no server. The database `purysho-cadence` (schema version 1) has five object stores: `rubrics`, `sessions`, `audit`, `operations` and `meta`.
3. **Keep domain logic pure and separate from persistence.** Exact scoring (`cd-score-v1`), validation, transition commands, CSV handling, reports and backup validation live in `src/domain` and `src/persistence` with no React dependency. UI pages call those commands and report builders rather than duplicating rules.
4. **Make every mutation transactional and auditable.** A save reads the current database revision, validates the command, and writes the session snapshot, audit event, operation fingerprint and counters in one IndexedDB transaction. Saves use compare-and-set on `stateRevision`; operation IDs are idempotent; failed domain commands leave storage untouched.
5. **Store immutable revisions rather than mutable rows.** Rubric revisions and final records are append-only snapshots. Later rubric edits create a new revision ID. Amendments append a final revision while the previous final remains in history. Voids add an explicit void record with reason and target state; they do not erase the voided final.
6. **Deliver installation as a Progressive Web App.** A relative web manifest, generated icons and a production service worker allow the static site to be installed from the browser and started offline. The worker precaches the exact built files and uses a content-hash cache version; old `cadence-shell-*` caches are removed on activation.
7. **Make backup and erase explicit user actions.** Full JSON backup export is the portability path. Import parses a bounded file, validates it fully, previews merges and blocks divergent duplicates. Merge and replace are separate choices, with replace explicitly destructive and readback-verified. Erase-all affects only Cadence’s database and does not silently restore starter content.

## Consequences

### Positive

- No Cadence server, account system, subscription, telemetry pipeline or cloud personal data store exists to operate or secure.
- The app works offline after the first load and in classrooms with poor connectivity.
- Records can be inspected, exported, imported and erased locally; audit history makes corrections explainable.
- Pure domain code is fast to test deterministically, including exact arithmetic and property-style rubric checks. IndexedDB integration tests use `fake-indexeddb`.
- Static hosting (including GitHub Pages) is sufficient and can be relocated under a subpath because paths are relative.

### Negative and mitigations

- **No automatic backup or sync.** Clearing site data or losing the device loses records. Mitigation: prominent backup guidance, export on Data, integrity check and restore preview. Multi-device transfer is export/import only.
- **Per-browser-profile storage.** Data does not follow the teacher to another browser, profile or hostname. Mitigation: documented in Help, Install and Privacy; install the PWA in the intended profile and keep backups.
- **Storage is unencrypted at rest by the app.** Mitigation: documented device/profile security expectations; schools must use managed, encrypted devices.
- **Browser storage quotas and eviction.** The repository enforces explicit limits (50 sessions, 500 candidates per session, 500 rubric revisions, 10,000 finals, 100,000 audit events) and reports storage status; it cannot guarantee the browser will never evict storage.
- **No real-time collaboration.** Compare-and-set protects against lost updates within one IndexedDB database (multiple tabs use the same store), but two devices are reconciled only through validated import, and divergent duplicates are rejected.
- **Static PWA installation is browser-dependent.** Installation prompts and offline behaviour vary by browser. Chromium desktop is automated; other browsers and devices still need manual verification. No native installers are implied.

## Alternatives considered

| Alternative | Why not chosen |
| --- | --- |
| Cloud backend with teacher accounts and a hosted database | Conflicts with no-backend, local-first and data-minimisation requirements; adds cost, login support and server-side personal data. |
| Desktop wrapper (Electron/Tauri) with SQLite | Could offer native files and OS integration, but requires platform builds/signing, adds a native dependency and exceeds the authorised static PWA scope. Native installers are explicitly not claimed. |
| `localStorage` or in-memory state only | Too small and not transactional; no structured stores, indexes or audit ordering. IndexedDB gives atomic multi-store transactions. |
| Mutable session rows with in-place edits | Makes correction history and frozen evidence fragile; fails the audit and “no silent edits” requirements. |
| Server-side scoring or report generation | Would require sending learner data off-device and break offline use. Exact scoring runs locally with integer/BigInt arithmetic and reports are generated client-side. |
| External fonts, icon CDNs or analytics | Break offline use/privacy and conflict with the CSP and no-remote-asset rule. Fonts are system stacks; icons are bundled SVG/PNG. |

## Compliance notes

The architecture supports privacy-by-design and data minimisation but does not by itself make a school compliant with data-protection law. Schools remain responsible for lawful basis, retention, access, device management, hosting terms and any impact assessment. See [PRIVACY.md](../PRIVACY.md) and [ASSESSMENT_LIMITS.md](../ASSESSMENT_LIMITS.md).
