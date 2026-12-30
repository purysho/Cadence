# Privacy and local data

Cadence is designed so that assessment records stay with the teacher and school rather than being sent to a Cadence service. This page explains exactly where data lives, what leaves the device (nothing from app features) and what responsibilities remain with the user.

## Summary

| Question | Answer |
| --- | --- |
| Is there a Cadence server or account? | No. The app is a static client-side bundle. |
| Where are records stored? | In the **IndexedDB** database `purysho-cadence` on this device: in the browser profile for the PWA, or in the desktop app’s own local Electron profile on the `cadence://app` origin for desktop builds. |
| Does Cadence send analytics or crash reports? | **No telemetry**, no analytics, no advertising identifiers and no third-party runtime scripts. |
| Does it record audio or video? | No. Cadence never requests microphone, camera or location access. |
| Does it use AI or automatic marking? | No. Every mark, status, note and feedback choice is entered manually by the teacher, or explicitly accepted from teacher-authored rubric snippets. |
| Is data encrypted by Cadence? | No. It relies on the device and browser profile’s own security. Use device encryption and screen lock. |
| Is there a cloud backup? | No. The teacher must export and store backups. |
| How is data erased? | **Data → Erase all data** clears Cadence’s own database. For the PWA, clearing browser site data also removes it; for the desktop app, remove its local profile after uninstalling. Export first if the records may be needed. |

## What is stored

Cadence uses five IndexedDB object stores:

- `rubrics` — immutable rubric revisions, including starter drafts and teacher-authored revisions.
- `sessions` — session metadata, frozen rubric snapshots, rosters, draft marks and notes, final snapshots, void and amendment history, timer checkpoints and status fields.
- `audit` — ordered operation history for each session, including before/after values and reasons.
- `operations` — idempotency fingerprints that stop a repeated save from applying twice.
- `meta` — small counters and flags (for example starter seeding and last restore metadata).

Records can include candidate references, optional display labels, marks, statuses, private teacher notes, student feedback, timestamps and assessment decisions. Cadence does not require learner names; use neutral references and consider your school’s policy before entering identifying labels.

In the PWA, a small amount of ordinary browser storage and Cache Storage is also used: the install manifest and icons, and the service worker cache of the built app shell. In the desktop app, the built files are bundled inside the installed package and the app uses its own local Electron profile; no web service worker is registered. These application files contain no learner records.

## Network activity

**No telemetry.** Application source contains no analytics, tracking pixels, session replay, error-reporting SDKs, remote logging, WebSockets, beacons or feature-level `fetch`/`XMLHttpRequest` calls. Fonts and icons are bundled or system fonts; there are no remote runtime assets. The Content Security Policy restricts connections to the same origin. In the automated browser suite, no cross-origin request is observed during a demo session and navigation to Help in either Chromium or Firefox. Desktop builds serve their bundled files from the local `cadence://app` origin through a custom protocol handler; the renderer has no Node.js access and all device-permission requests are denied. External `http`/`https` links open in the system browser.

Two network-related behaviours still exist for the PWA and should be understood:

1. **Loading and updating the app:** when the site is opened online, the browser requests the static files from whichever host serves Cadence (for example GitHub Pages). That host may keep ordinary web-server access logs under its own policy. Cadence does not control those logs. Desktop apps bundle their files and need no network connection to start or save; this preview has no automatic updater.
2. **Service worker:** the website production worker fetches same-origin app files to precache and update them. It does not send assessment data anywhere. After the shell is cached, the app can start and operate offline. Desktop builds skip service-worker registration.

## Backups, exports and sharing

- **Full backup JSON** contains everything in the database, including private notes, feedback, history and draft records. It is not encrypted. Treat it as sensitive personal data and store it under your school’s retention and access rules.
- **Class CSV** can include references, optional display labels, final marks, results and optionally notes or drafts only when the teacher selects those options. The default excludes display labels, notes and drafts.
- **Student report HTML** is a standalone feedback sheet for one currently finalised candidate. It excludes private notes, partner information and the class table.
- **Rubric JSON** and **blank mark sheets** contain curriculum content only and no learner data.

Cadence cannot control what happens to a file after it is downloaded, emailed or uploaded to another system. Share reports only through approved channels.

## Retention, erasure and data-protection roles

The school or teacher decides why data is collected, how long it is kept and who may access it. Cadence is a local tool; it does not provide a data-processing service, consent workflow, retention schedule or access-request process. Under data-protection law, the school remains the controller and must apply its own policies, lawful basis, retention periods and security measures.

To erase data:

1. Export a backup first only if you need to retain the records elsewhere.
2. Open **Data → Erase all data**, tick the confirmation and choose **Erase everything permanently**. This deletes Cadence’s IndexedDB database, including starter rubrics; it does not silently re-seed them.
3. To remove the app itself, uninstall the PWA and clear the site’s browser data, or uninstall the desktop app and remove its local application profile. Removing an app icon or uninstalling the desktop package may leave IndexedDB in place; erase Cadence data first if the records must be destroyed.
4. Delete backup files and exported reports from downloads, shared drives, email and recycle bins according to policy.

## Security and risk boundaries

- Cadence has no login, encryption at rest, remote wipe, administrator console or audit of who can open the browser or desktop app profile. Anyone with access to the unlocked device and that profile may be able to read or change local records.
- Desktop packages are unsigned unless the release notes say otherwise, so verify their SHA-256 checksum against `SHA256SUMS-desktop.txt` before installing. Use a managed device with screen lock and disk encryption, a dedicated school browser or desktop profile where appropriate, and backups stored in an approved location.
- Private browsing modes or blocked site storage may prevent Cadence from opening or saving. In that case the app reports the storage error and does not alter existing data.
- Integrity checking detects internal inconsistencies in stored validated data; it is not a malware scanner or a defence against a compromised browser or device.
- This technical preview has not had an independent security penetration test. Do not expose real learner data to a shared or public device profile.

## Contact and changes

Cadence does not collect contact details or run an accounts system. For school data queries, contact the school’s data-protection lead. Any change to this privacy model would require a new release and updated documentation; the current v0.1.1 model is strictly local. Automated Playwright checks in Chromium and Firefox confirm that a demo session plus navigation to Help makes no cross-origin requests; this complements (and does not replace) the source scan in `scripts/check-release.mjs`. No independent security review or traffic capture has been performed.
