import { useMemo, useState } from "react";
import starterRubricsJson from "../content/starter-rubrics.json";
import starterRosterJson from "../content/synthetic-roster.json";
import { randomId } from "../domain/ids";
import type { RubricRevision } from "../domain/types";
import { useApp } from "../ui/AppContext";
import { Icon } from "../ui/Icon";
import { countStatuses } from "../domain/transitions";
import { formatDateTime } from "../ui/common";

const STARTER_RUBRICS = starterRubricsJson as unknown as RubricRevision[];
const STARTER_ROSTER = starterRosterJson as Array<{ ref: string; displayLabel: string }>;

export function HomePage() {
  const { repo, rubrics, sessions, refresh, navigate, notify, online, install } = useApp();
  const [startingDemo, setStartingDemo] = useState(false);

  const stats = useMemo(() => {
    const real = sessions.filter((s) => !s.isDemo);
    const demo = sessions.filter((s) => s.isDemo);
    const finals = real.reduce((sum, s) => sum + Object.values(s.records).reduce((n, r) => n + r.finals.length, 0), 0);
    const open = real.filter((s) => s.status !== "closed").length;
    return { real, demo, finals, open };
  }, [sessions]);

  async function startDemo() {
    const existing = sessions.find((s) => s.isDemo && s.status === "open");
    if (existing) {
      navigate(`/session/${encodeURIComponent(existing.id)}`);
      notify("Opening your existing synthetic demo. Nothing here is real learner data.", "info");
      return;
    }
    setStartingDemo(true);
    try {
      const starter = STARTER_RUBRICS[0]!;
      const overdue = rubrics.find((r) => r.id === starter.id) ?? starter;
      const created = await repo.createSession({
        id: randomId("ses"), title: "Demo · Spoken communication", mode: "pair",
        taskLabel: "Synthetic paired conversation (demo)", rubric: overdue,
        participants: STARTER_ROSTER.slice(0, 6).map((p, index) => ({ id: randomId("par"), ref: p.ref, displayLabel: p.displayLabel, rosterIndex: index })),
        isDemo: true, starterAcknowledged: true, timer: { mode: "up" }, at: new Date().toISOString(),
      });
      await refresh();
      navigate(`/session/${encodeURIComponent(created.session.id)}`);
      notify("Demo created with synthetic candidates. Click marks to see the workbench.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "The demo could not be created.", "error");
    } finally {
      setStartingDemo(false);
    }
  }

  const realRubrics = rubrics.filter((r) => !r.archived);

  return (
    <div className="page page--home">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero__copy">
          <p className="kicker">A live assessment workbench for teachers</p>
          <h1 id="hero-title" className="display">Keep teaching.<br />Keep listening.</h1>
          <p className="lede">Cadence stays out of the conversation. Tap criterion marks while learners talk, keep evidence and feedback side by side, and finalise only when you decide it is ready.</p>
          <div className="hero__actions">
            <button type="button" className="btn btn--primary btn--lg" onClick={startDemo} disabled={startingDemo}>
              <Icon name="play" size={18} />
              {startingDemo ? "Preparing demo…" : "Try the live demo"}
            </button>
            <button type="button" className="btn btn--ghost btn--lg" onClick={() => navigate(realRubrics.length ? `/setup?rubric=${encodeURIComponent(realRubrics[0]!.id)}` : "/library")}>
              Set up a real session
              <Icon name="next" size={18} />
            </button>
          </div>
          <ul className="hero__facts" aria-label="What Cadence does and does not do">
            <li><Icon name="shield" size={17} /> Works offline, stores data on this device</li>
            <li><Icon name="note" size={17} /> No accounts, no recording, no automatic grading</li>
            <li><Icon name="lock" size={17} /> Missing marks are never treated as zero</li>
          </ul>
        </div>

        <div className="hero__stage" aria-label="Illustration of the Cadence workbench with synthetic marks">
          <div className="rhythm" aria-hidden="true">
            {Array.from({ length: 18 }, (_, i) => <span key={i} style={{ height: `${18 + ((i * 37) % 52)}%` }} />)}
          </div>
          <div className="sample-sheet">
            <div className="sample-sheet__top">
              <div>
                <span className="tag tag--demo">Illustration · synthetic marks</span>
                <h2>Paired conversation</h2>
              </div>
              <span className="sample-sheet__timer">04:12</span>
            </div>
            <div className="sample-sheet__pair">
              <button type="button" className="sample-chip sample-chip--active" tabIndex={-1}>A · C001</button>
              <button type="button" className="sample-chip" tabIndex={-1}>B · C002</button>
            </div>
            <div className="sample-row">
              <div className="sample-row__label"><strong>Task and ideas</strong><span>8 / 10</span></div>
              <div className="sample-row__track"><span style={{ width: "80%" }} /></div>
            </div>
            <div className="sample-row">
              <div className="sample-row__label"><strong>Fluency and coherence</strong><span>7 / 10</span></div>
              <div className="sample-row__track"><span style={{ width: "70%" }} /></div>
            </div>
            <div className="sample-row">
              <div className="sample-row__label"><strong>Vocabulary</strong><span>8 / 10</span></div>
              <div className="sample-row__track"><span style={{ width: "80%" }} /></div>
            </div>
            <div className="sample-row">
              <div className="sample-row__label"><strong>Grammar</strong><span>6 / 10</span></div>
              <div className="sample-row__track"><span style={{ width: "60%" }} /></div>
            </div>
            <div className="sample-row">
              <div className="sample-row__label"><strong>Pronunciation</strong><span>8 / 10</span></div>
              <div className="sample-row__track"><span style={{ width: "80%" }} /></div>
            </div>
            <div className="sample-sheet__total">
              <div>
                <span className="tag">All five criteria recorded</span>
                <strong>74.00%</strong>
              </div>
              <div className="sample-sheet__exact"><span>37 / 50 points</span><span>A percentage appears only once every criterion has a recorded mark.</span></div>
            </div>
          </div>
          <p className="hero__caption">The sample above is an illustration. Open the demo to use real controls with synthetic candidates.</p>
        </div>
      </section>

      <section className="home-strip" aria-label="Your local workspace">
        <div className="stat">
          <span className="stat__value">{stats.open}</span>
          <span className="stat__label">open real {stats.open === 1 ? "session" : "sessions"}</span>
        </div>
        <div className="stat">
          <span className="stat__value">{stats.finals}</span>
          <span className="stat__label">final records kept in revision history</span>
        </div>
        <div className="stat">
          <span className="stat__value">{realRubrics.length}</span>
          <span className="stat__label">active rubric revisions</span>
        </div>
        <div className="stat stat--note">
          <span className="stat__label">{stats.demo.length} demo {stats.demo.length === 1 ? "session" : "sessions"} on this device, always excluded from real totals</span>
        </div>
      </section>

      {stats.real.length > 0 ? (
        <section className="section" aria-labelledby="recent-title">
          <div className="section__head">
            <div>
              <h2 id="recent-title" className="section-title">Continue where you left off</h2>
              <p className="section-sub">Sessions on this device, newest first. Demo sessions are kept separate.</p>
            </div>
            <button type="button" className="btn btn--quiet" onClick={() => navigate("/data")}>Open data &amp; backups</button>
          </div>
          <div className="session-list">
            {sessions.slice(0, 5).map((session) => {
              const counts = countStatuses(session);
              return (
                <article key={session.id} className="session-row">
                  <div className="session-row__main">
                    <div className="session-row__tags">
                      {session.isDemo ? <span className="tag tag--demo">Demo · synthetic</span> : null}
                      {session.status === "closed" ? <span className="tag tag--closed">Closed</span> : session.status === "correction" ? <span className="tag tag--correction">Correction</span> : <span className="tag tag--open">Open</span>}
                      <span className="tag">{session.mode === "pair" ? "Paired" : "Individual"}</span>
                    </div>
                    <h3>{session.title}</h3>
                    <p>{session.rubric.title} · {counts.finalised} of {counts.total} finalised · updated {formatDateTime(session.updatedAt)}</p>
                  </div>
                  <div className="session-row__progress" aria-hidden="true"><span style={{ width: `${counts.total ? (counts.finalised / counts.total) * 100 : 0}%` }} /></div>
                  <div className="session-row__actions">
                    <button type="button" className="btn btn--ghost" onClick={() => navigate(`/session/${encodeURIComponent(session.id)}`)}>Open workbench</button>
                    <button type="button" className="btn btn--quiet" onClick={() => navigate(`/review/${encodeURIComponent(session.id)}`)}>Review</button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="section" aria-labelledby="flow-title">
        <div className="section__head">
          <div>
            <h2 id="flow-title" className="section-title">From blank sheet to feedback, in three deliberate moves</h2>
            <p className="section-sub">Cadence keeps the teacher in charge at every step. Nothing is submitted to a server and nothing is marked for you.</p>
          </div>
        </div>
        <div className="flow">
          <article className="flow__step">
            <span className="flow__no">1</span>
            <h3>Prepare the sheet</h3>
            <p>Pick a rubric revision, choose individual or paired turns, and import a roster by plain list or strict CSV. Preview every row before anything is created.</p>
            <button type="button" className="link-btn" onClick={() => navigate("/library")}>Browse the rubric library</button>
          </article>
          <article className="flow__step">
            <span className="flow__no">2</span>
            <h3>Listen and tap</h3>
            <p>Each candidate has an independent draft. Tap marks, record explicit zero only when that is your judgement, add anchors and notes, and see an exact total only when every criterion has a mark.</p>
            <button type="button" className="link-btn" onClick={startDemo} disabled={startingDemo}>Open the synthetic demo</button>
          </article>
          <article className="flow__step">
            <span className="flow__no">3</span>
            <h3>Review and release</h3>
            <p>Finalise deliberately. Later corrections become new revisions with reasons and history. Export a formula-safe class sheet, individual HTML reports, rubric files or a full backup.</p>
            <button type="button" className="link-btn" onClick={() => navigate("/help")}>Read how finalisation works</button>
          </article>
        </div>
      </section>

      <section className="section install-band" aria-labelledby="install-title">
        <div className="install-band__copy">
          <span className="tag tag--teal"><Icon name="install" size={15} /> Installable app</span>
          <h2 id="install-title" className="section-title">Keep Cadence on the staffroom laptop or the classroom tablet</h2>
          <p>Cadence is a progressive web app. Once loaded from a secure site, it works without a connection and can be installed from the browser — no app store, account or payment.</p>
          <div className="install-band__status">
            {install.installed ? <span className="pill pill--ok"><Icon name="check" size={15} /> Running as an installed app</span> : null}
            {install.offlineReady ? <span className="pill pill--ok"><Icon name="check" size={15} /> Offline cache ready</span> : <span className="pill"><Icon name="info" size={15} /> Offline cache starts in the published build</span>}
            {!online ? <span className="pill pill--warn"><Icon name="offline" size={15} /> Offline — local saving still works</span> : null}
          </div>
        </div>
        <div className="install-band__actions">
          {install.canInstall ? (
            <button type="button" className="btn btn--primary btn--lg" onClick={async () => { const outcome = await install.promptInstall(); if (outcome === "accepted") notify("Cadence was installed on this device.", "success"); }}>
              <Icon name="install" size={18} /> Install Cadence
            </button>
          ) : (
            <button type="button" className="btn btn--ghost btn--lg" onClick={() => navigate("/help?section=install")}>How to install</button>
          )}
          <button type="button" className="btn btn--quiet" onClick={() => navigate("/data")}>Back up my data</button>
        </div>
      </section>
    </div>
  );
}
