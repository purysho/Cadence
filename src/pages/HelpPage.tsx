import { useEffect } from "react";
import { APP_VERSION } from "../domain/types";
import { useApp } from "../ui/AppContext";
import { Icon } from "../ui/Icon";

const SECTIONS = [
  { id: "quick-start", label: "Quick start" },
  { id: "scoring", label: "Scoring & missing marks" },
  { id: "finalise", label: "Finalisation & amendments" },
  { id: "reports", label: "Reports & CSV" },
  { id: "privacy", label: "Privacy & backups" },
  { id: "install", label: "Install & offline use" },
  { id: "limits", label: "Limits of this preview" },
];

export function HelpPage({ query }: { query: URLSearchParams }) {
  const { install, navigate, online } = useApp();
  const requested = query.get("section");

  useEffect(() => {
    if (!requested) return;
    const target = document.getElementById(requested);
    if (target) target.scrollIntoView({ block: "start" });
  }, [requested]);

  return (
    <div className="page page--help" data-section={requested ?? undefined}>
      <header className="page-head">
        <div>
          <span className="kicker">Help &amp; guide</span>
          <h1 className="display display--sm">Using Cadence</h1>
          <p className="lede lede--tight">A local-first live assessment workbench for teacher-entered criterion marks. This guide explains the workflow, the scoring rules and what the technical preview does not yet claim.</p>
        </div>
      </header>

      <nav className="help-toc" aria-label="On this page">
        {SECTIONS.map((s, i) => <a key={s.id} href={`#/help?section=${s.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(s.id)?.scrollIntoView({ block: "start" }); }}><span>{i + 1}</span>{s.label}</a>)}
      </nav>

      <div className="help-layout">
        <article className="panel help-article">
          <section id="quick-start">
            <span className="kicker">01 · Getting going</span>
            <h2>Quick start</h2>
            <ol className="help-steps">
              <li><strong>Rehearse with the synthetic demo.</strong> On Home, choose <em>Open the synthetic demo</em>. It uses six invented candidates and a draft rubric. Demo sessions are labelled throughout, excluded from real totals and must never be used for decisions about learners.</li>
              <li><strong>Review a rubric.</strong> Open the Library. The three starter rubrics are original drafts marked <em>review pending</em>: read every criterion, descriptor, weight and band before real use. Adapt a starter or create a new rubric, then tick the teacher-review confirmation when saving. Each saved revision is immutable; later edits create a new revision ID while old sessions keep their frozen copy.</li>
              <li><strong>Set up a session.</strong> Choose a rubric, an individual or paired mode, an optional task label and timer, and a roster. Roster input is previewed before anything is created. CSV must use the exact header <code>ref,display_label</code>; a simple list generates safe references. References must be unique.</li>
              <li><strong>Start a turn and record marks.</strong> Only candidates in the active turn can receive live marks. In paired mode each panel keeps its own independent sheet; nothing is copied from one candidate to the other. Choose a value with the step buttons, type an exact mark, or use the keyboard: <kbd>↑</kbd>/<kbd>→</kbd> add a step, <kbd>↓</kbd>/<kbd>←</kbd> subtract, <kbd>0</kbd> record an explicit zero, <kbd>Delete</kbd>/<kbd>Backspace</kbd> clear to not yet recorded.</li>
              <li><strong>Save notes and finalise deliberately.</strong> Notes are saved only with <em>Save notes</em>. When every criterion has a recorded mark, review the exact total and finalise the candidate. Finalising one candidate never finalises a partner or closes the session.</li>
              <li><strong>Review, export and back up.</strong> Use <em>Review &amp; export</em> to close or reopen the session, amend or void finals, export reports and CSV, and inspect audit history. Then export a full backup from Data.</li>
            </ol>
          </section>

          <section id="scoring">
            <span className="kicker">02 · Arithmetic you can audit</span>
            <h2>Scoring and missing marks</h2>
            <p>Cadence uses policy <code>cd-score-v1</code>. Every mark is stored as an exact integer number of quarter-point ticks; no floating-point arithmetic is used for totals.</p>
            <ul>
              <li><strong>Points mode:</strong> marks are added and divided by the total possible marks.</li>
              <li><strong>Weighted mode:</strong> each criterion’s mark is divided by its maximum and multiplied by its fixed integer basis-point weight. Raw points are shown for information but do not decide the weighted total.</li>
              <li><strong>Display and exact value:</strong> the percentage is rounded half-up to two decimal places only for display. The exact reduced fraction is authoritative. Grade bands are matched against the unrounded fraction, not the displayed percentage.</li>
              <li><strong>Missing is not zero:</strong> an unrecorded criterion is <em>not yet recorded</em>. No percentage, band or total is calculated until every criterion has a recorded mark. An explicit <em>Zero</em> is a deliberate judgement and is stored as a mark of 0.</li>
              <li><strong>Exact steps:</strong> each criterion accepts marks from 0 to its maximum in its configured whole-, half- or quarter-point steps. Out-of-range or off-step values are rejected.</li>
            </ul>
          </section>

          <section id="finalise">
            <span className="kicker">03 · Locked records and honest corrections</span>
            <h2>Finalisation, amendments and voiding</h2>
            <p>A candidate becomes <strong>ready to finalise</strong> only when all criteria are recorded. Finalising asks you to confirm that the marks are your professional judgement. The final record stores an immutable snapshot of every mark, the exact result, the private note and the student feedback, along with the rubric revision in use.</p>
            <h3>Amending a final</h3>
            <ol>
              <li>In Review, choose <strong>Amend</strong> and give a reason. The current final stays in force while a proposed revision is prepared.</li>
              <li>Choose <strong>Continue amendment</strong> to open the workbench. Changes there affect only the proposed draft.</li>
              <li>Return to Review and choose <strong>Commit</strong>. A new final revision is appended; the earlier final remains in history. Or choose <strong>Cancel</strong> to discard the proposal.</li>
            </ol>
            <h3>Voiding a final</h3>
            <p>Voiding needs a reason and a target state: not started, absent or excused. The voided final never appears in reports or final CSV columns, but the record and reason remain in history. A later replacement final is a new independent record.</p>
            <h3>Absent, excused and corrections</h3>
            <p>Absent and excused candidates receive no score. Setting that status requires a reason and discards any draft; if a draft exists, record why. A status correction returns the candidate to not started with a reason. A finalised record must be voided before its status can change.</p>
            <h3>Closing and reopening</h3>
            <p>Closing makes the session read-only. If records are unresolved or amendments are pending, you must explicitly acknowledge that the session is incomplete. Reopening puts it into correction mode; nothing changes until you make a specific, reasoned correction.</p>
          </section>

          <section id="reports">
            <span className="kicker">04 · Files you control</span>
            <h2>Reports, CSV and blank sheets</h2>
            <ul>
              <li><strong>Class CSV</strong> has one row per candidate. Only a current, unvoided final fills the final columns; absent, excused, drafts and voided records remain blank there. Optional draft columns are separately labelled. Text cells that begin like spreadsheet formulas are prefixed so they cannot execute, and numeric cells are checked.</li>
              <li><strong>Student report HTML</strong> is available only for a currently finalised, unvoided record whose stored result matches recomputation. It is a self-contained file with no scripts or remote assets. It includes the candidate reference, optional display label, criterion marks, result, band and teacher feedback. It never includes private evidence notes, partner information or the class table.</li>
              <li><strong>Rubric files</strong> are strict JSON carrying one immutable revision. Import blocks conflicting identities instead of overwriting. A <strong>blank mark sheet</strong> can be downloaded from the Library or Review for paper use; it embeds no learner data.</li>
              <li><strong>Full backups</strong> include rubrics, sessions, revisions, voids, private notes and audit events. Treat them as sensitive personal data.</li>
            </ul>
          </section>

          <section id="privacy">
            <span className="kicker">05 · Local by design</span>
            <h2>Privacy, storage and backups</h2>
            <p>Cadence has no server, account system, analytics, telemetry, advertising or external fonts. All records live in this browser’s IndexedDB on this device. The app makes no network requests for its features and contains no AI grading, audio recording or automatic marking.</p>
            <p>This also means there is no cloud copy and no password recovery. Clearing site data, using a different browser profile or device, or losing the device loses the data. Export a full backup regularly and store it under your school’s data-protection policy.</p>
            <p>On the <strong>Data</strong> page you can export and import backups, run a read-only integrity check, view storage estimates, delete one session, or erase all Cadence data. Import validates the entire file first. Merge adds only new records and blocks divergent records; replace is explicitly destructive and verified by readback. Erase-all clears only Cadence’s own database and does not silently re-seed the starter rubrics.</p>
          </section>

          <section id="install">
            <span className="kicker">06 · Install as an app</span>
            <h2>Install and offline use</h2>
            <p>Cadence comes in two forms: <strong>desktop apps for Windows, macOS and Linux</strong>, and an <strong>installable Progressive Web App</strong> for browsers and mobile. Both run the same local-first workbench. The desktop apps bundle the built files in an Electron shell with their own local profile; they are not browser shortcuts. The included GitHub Actions workflow builds native packages on each operating system. Whether a package is code-signed depends on certificates configured by the release owner, so check the release notes before downloading.</p>
            <div className="install-status-grid">
              <div><span>Running as installed app</span><strong>{install.installed ? "Yes" : "No"}</strong></div>
              <div><span>Browser install prompt available</span><strong>{install.canInstall ? "Yes" : "Not currently"}</strong></div>
              <div><span>Offline cache</span><strong>{install.offlineReady ? "Ready" : "Not active"}</strong></div>
              <div><span>Connection</span><strong>{online ? "Online" : "Offline"}</strong></div>
            </div>
            {install.canInstall ? <button type="button" className="btn btn--primary" onClick={() => void install.promptInstall()}><Icon name="install" size={17} /> Install Cadence</button> : null}
            <h3>Windows, macOS and Linux desktop apps</h3>
            <ol>
              <li>Download the package for your computer from the project’s Releases page: <code>Cadence-{APP_VERSION}-Windows-Setup.exe</code> (or the portable <code>.exe</code>), the macOS Apple silicon or Intel <code>.dmg</code> / <code>.zip</code>, or the Linux x64 <code>.AppImage</code> / <code>.deb</code>.</li>
              <li>Check its SHA-256 value against the release’s <code>SHA256SUMS-desktop.txt</code> before running it.</li>
              <li>Install or launch the app. If the release is unsigned, Windows SmartScreen or macOS Gatekeeper may warn you; only continue if you trust the source and the checksum matches. Signed and notarised builds are only provided when the release says so.</li>
              <li>Each desktop app keeps records in its own local profile, separate from any browser-installed PWA. To move records, export a full backup from the old app and import it in the new one.</li>
            </ol>
            <h3>PWA on Windows and ChromeOS (Chrome or Edge)</h3>
            <ol>
              <li>Open the published Cadence site in Chrome or Edge.</li>
              <li>Wait for the page to finish loading, then choose the install icon in the address bar, or open the browser menu and choose <em>Install Cadence</em> / <em>Apps → Install this site as an app</em>.</li>
              <li>Confirm. Cadence opens in its own window and its app shell is cached for offline use.</li>
            </ol>
            <h3>PWA on macOS (Chrome, Edge or Safari)</h3>
            <ol>
              <li>In Chrome or Edge, use the install icon in the address bar or <em>Install Cadence</em> in the browser menu.</li>
              <li>In Safari on macOS Sonoma or later, choose <em>File → Add to Dock</em>.</li>
              <li>Launch Cadence from Applications or the Dock. Local data belongs to that browser profile.</li>
            </ol>
            <h3>PWA on Linux (Chrome or Chromium)</h3>
            <ol>
              <li>Open the published Cadence site in Chrome or Chromium.</li>
              <li>Use the install icon in the address bar, or the browser menu’s <em>Install Cadence</em> / <em>Cast, save and share → Install page as app</em>.</li>
              <li>Confirm to add the app to your applications menu.</li>
            </ol>
            <h3>Android, iPad and iPhone</h3>
            <p>On Android Chrome, choose <em>Install app</em> or <em>Add to Home screen</em>. On iPhone or iPad Safari, choose <em>Share → Add to Home Screen</em>.</p>
            <div className="notice notice--info"><Icon name="info" size={18} /><span><strong>Offline use:</strong> desktop builds bundle every file and start without a connection. The website production build registers a service worker that precaches its own files; after the first successful load, reopen the installed PWA once while still online to confirm the cache is ready. The offline indicator in the app header changes to “Offline” and local saving continues to work.</span></div>
          </section>

          <section id="limits">
            <span className="kicker">07 · What this preview does not claim</span>
            <h2>Limits of the technical preview</h2>
            <ul>
              <li>Version {APP_VERSION} is a <strong>technical preview</strong>, not a validated examination or accreditation instrument. The starter rubrics are unvalidated drafts and must be reviewed by qualified educators before real assessment.</li>
              <li>Cadence records professional judgements; it does not moderate them, guarantee comparability between markers, or replace school quality-assurance processes.</li>
              <li>There are no accounts, multi-device sync, automatic marking, AI feedback, audio recording, ranking or analysis beyond the documented exact totals.</li>
              <li>Reports are generic teacher-feedback sheets. Your school remains responsible for accessibility arrangements, data protection, retention and any statutory reporting format.</li>
              <li>Desktop packages are built by the included workflow on native Windows, macOS and Linux runners. They are unsigned unless the release notes say otherwise, and no app-store listing or automatic update service is provided. Installation applies to the desktop build or PWA/static build you choose to run.</li>
            </ul>
          </section>
        </article>

        <aside className="help-aside">
          <div className="panel">
            <h3>Try it safely</h3>
            <p className="muted">Rehearse the whole flow with invented candidates before using real learner data.</p>
            <button type="button" className="btn btn--primary btn--full" onClick={() => navigate("/")}>Open Home &amp; demo</button>
          </div>
          <div className="panel">
            <h3>Keep a backup</h3>
            <p className="muted">No cloud copy exists. Export after every real session.</p>
            <button type="button" className="btn btn--ghost btn--full" onClick={() => navigate("/data")}>Open Data &amp; backups</button>
          </div>
          <div className="panel">
            <h3>Keyboard in the workbench</h3>
            <ul className="help-keys"><li><kbd>↑</kbd> <kbd>→</kbd> add a step</li><li><kbd>↓</kbd> <kbd>←</kbd> subtract a step</li><li><kbd>0</kbd> record explicit zero</li><li><kbd>Del</kbd> clear to not yet recorded</li></ul>
            <p className="hint">Shortcuts are ignored while typing in a field or when a dialog is open.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
