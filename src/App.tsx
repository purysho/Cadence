import { Component, useCallback, useEffect, useMemo, useState, type ErrorInfo, type ReactNode } from "react";
import starterRubricsJson from "./content/starter-rubrics.json";
import { randomId } from "./domain/ids";
import { APP_VERSION, type RubricRevision, type Session } from "./domain/types";
import { CadenceRepository } from "./persistence/repository";
import { useInstallState } from "./pwa";
import { AppContext, type ToastTone } from "./ui/AppContext";
import { Icon } from "./ui/Icon";
import { HomePage } from "./pages/HomePage";
import { LibraryPage } from "./pages/LibraryPage";
import { RubricEditorPage } from "./pages/RubricEditorPage";
import { SetupPage } from "./pages/SetupPage";
import { SessionPage } from "./pages/SessionPage";
import { ReviewPage } from "./pages/ReviewPage";
import { DataPage } from "./pages/DataPage";
import { HelpPage } from "./pages/HelpPage";

const STARTERS = starterRubricsJson as unknown as RubricRevision[];
type Toast = { id: string; message: string; tone: ToastTone };

function parseHash(hash: string): { path: string; query: URLSearchParams } {
  const raw = hash.replace(/^#/, "") || "/";
  const [path, search = ""] = raw.split("?");
  return { path: path || "/", query: new URLSearchParams(search) };
}

class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error("Cadence UI error", error, info); }
  render() {
    if (this.state.error) {
      return (
        <div className="page">
          <div className="notice notice--error" role="alert">
            <strong>Something went wrong in this screen.</strong>
            <p>Your saved data has not been changed. Reload the app or return home.</p>
            <button type="button" className="btn btn--primary" onClick={() => { window.location.hash = "#/"; window.location.reload(); }}>Reload Cadence</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const [repo, setRepo] = useState<CadenceRepository | null>(null);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [rubrics, setRubrics] = useState<RubricRevision[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [online, setOnline] = useState(() => navigator.onLine);
  const install = useInstallState();

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const opened = await CadenceRepository.open("cadence");
        if (!alive) { opened.close(); return; }
        const seeded = await opened.getMeta<boolean>("starterSeedDone");
        if (!seeded) {
          for (const rubric of STARTERS) {
            try { await opened.saveRubric(rubric); } catch { /* existing identical revision is fine */ }
          }
          await opened.setMeta("starterSeedDone", true);
        }
        setRepo(opened);
      } catch (caught) {
        setStartupError(caught instanceof Error ? caught.message : "Local storage could not be opened.");
      }
    })();
    return () => { alive = false; };
  }, []);

  const refresh = useCallback(async () => {
    if (!repo) return;
    const [nextRubrics, nextSessions] = await Promise.all([repo.listRubrics(), repo.listSessions()]);
    setRubrics(nextRubrics);
    setSessions(nextSessions);
  }, [repo]);

  useEffect(() => { if (repo) void refresh(); }, [repo, refresh]);

  useEffect(() => {
    const onHash = () => { setRoute(parseHash(window.location.hash)); window.scrollTo(0, 0); };
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("hashchange", onHash);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const navigate = useCallback((path: string) => {
    const next = path.startsWith("/") ? path : `/${path}`;
    if (window.location.hash === `#${next}`) setRoute(parseHash(next));
    else window.location.hash = next;
  }, []);

  const notify = useCallback((message: string, tone: ToastTone = "info") => {
    const id = randomId("toast");
    setToasts((current) => [...current.slice(-2), { id, message, tone }]);
    window.setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), 4500);
  }, []);

  const value = useMemo(() => repo ? { repo, rubrics, sessions, refresh, notify, navigate, online, install } : null, [repo, rubrics, sessions, refresh, notify, navigate, online, install]);

  if (startupError) {
    return <div className="page"><div className="notice notice--error" role="alert"><strong>Cadence could not open local storage.</strong><p>{startupError}</p><p>Private browsing modes and blocked site storage can prevent saving. Your existing data has not been changed.</p></div></div>;
  }
  if (!repo || !value) return <div className="boot"><span className="boot__mark">∿</span><p>Opening Cadence on this device…</p></div>;

  const { path, query } = route;
  let screen: ReactNode;
  if (path === "/") screen = <HomePage />;
  else if (path === "/library") screen = <LibraryPage />;
  else if (path === "/rubrics/new") screen = <RubricEditorPage query={query} />;
  else if (path === "/setup") screen = <SetupPage query={query} />;
  else if (path.startsWith("/session/")) screen = <SessionPage sessionId={decodeURIComponent(path.slice("/session/".length))} />;
  else if (path.startsWith("/review/")) screen = <ReviewPage sessionId={decodeURIComponent(path.slice("/review/".length))} />;
  else if (path === "/data") screen = <DataPage />;
  else if (path === "/help") screen = <HelpPage query={query} />;
  else screen = <div className="page"><h1>Page not found</h1><p>That address is not part of Cadence.</p><button type="button" className="btn btn--primary" onClick={() => navigate("/")}>Back to home</button></div>;

  const nav = [
    { href: "/", label: "Home", icon: "home" },
    { href: "/library", label: "Library", icon: "library" },
    { href: "/data", label: "Data", icon: "shield" },
    { href: "/help", label: "Help", icon: "help" },
  ];
  const isActive = (href: string) => href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`) || (href === "/library" && path.startsWith("/rubrics"));

  return (
    <AppContext.Provider value={value}>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="topbar">
        <div className="topbar__inner">
          <button type="button" className="brand" onClick={() => navigate("/")} aria-label="Cadence home">
            <span className="brand__mark" aria-hidden="true">∿</span>
            <span className="brand__text"><strong>Cadence</strong><small>assessment workbench</small></span>
          </button>
          <nav className="topnav" aria-label="Main navigation">
            {nav.map((item) => (
              <button key={item.href} type="button" className={`topnav__link${isActive(item.href) ? " is-active" : ""}`} aria-current={isActive(item.href) ? "page" : undefined} onClick={() => navigate(item.href)}>
                <Icon name={item.icon} size={17} /><span>{item.label}</span>
              </button>
            ))}
          </nav>
          <div className="topbar__meta">
            <span className={`net-pill${online ? "" : " net-pill--off"}`} title={online ? "Online" : "Offline — local data still works"}><Icon name="offline" size={15} /><span>{online ? "On device" : "Offline"}</span></span>
            <span className="version-tag">v{APP_VERSION} · technical preview</span>
          </div>
        </div>
      </header>
      <div id="main" tabIndex={-1}>
        <Boundary key={path}>{screen}</Boundary>
      </div>
      <footer className="site-foot">
        <div>
          <span className="brand__mark brand__mark--small" aria-hidden="true">∿</span>
          <p><strong>Cadence</strong> is free, local-first and teacher-controlled. No accounts, no tracking, no AI grading.</p>
        </div>
        <p>Technical preview · data stays in this browser · export backups regularly</p>
      </footer>
      <div className="toast-region" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast--${toast.tone}`} role={toast.tone === "error" ? "alert" : "status"}>
            <span>{toast.message}</span>
            <button type="button" className="icon-btn icon-btn--tiny" aria-label="Dismiss message" onClick={() => setToasts((current) => current.filter((t) => t.id !== toast.id))}><Icon name="x" size={15} /></button>
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}
