// The app shell: top bar, page routing and the state every page shares.
// Pages: #/ is the overview, #/scans the history table, #/scan/<id> one report.
// It loads the history and sandbox status, and polls a running scan once a second.
// The top bar holds the wordmark, the Overview/Scans tabs, search (press /) and sandbox status.
// While a scan runs, a faint scan line sweeps the background.
import { StrictMode, useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./base.css";
import "./shell.css";
import "./panels.css";
import "./overview.css";
import "./report.css";
import "./responsive.css";
import { api, type Job, type ScanSummary, type Status } from "./api";
import { Icon, day, plural, visible } from "./ui";
import { installSpotlight, useSlider } from "./motion";
import { Report } from "./Report";
import { ScanLauncher } from "./Launcher";
import { Progress } from "./Progress";
import { ScanTable } from "./ScanTable";
import { Overview } from "./Overview";

const SEARCH_ICON = "M7 2.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM10.5 10.5l3 3";

function typicalSeconds(scans: ScanSummary[] | null) {
  const times = (scans ?? []).filter((s) => s.verdict !== "ERROR" && s.seconds).map((s) => s.seconds!).sort((a, b) => a - b);
  return times.length ? Math.round(times[Math.floor(times.length / 2)]) : 20;
}

function App() {
  const [hash, setHash] = useState(location.hash);
  const [status, setStatus] = useState<Status | null>(null);
  const [scans, setScans] = useState<ScanSummary[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [job, setJob] = useState<Job | null>(null);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const loadScans = useCallback(() => {
    api.scans().then((s) => { setScans(s); setLoadError(""); }, (e: Error) => setLoadError(e.message));
  }, []);

  useEffect(() => {
    const onHash = () => { setHash(location.hash); window.scrollTo(0, 0); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement).tagName)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    addEventListener("hashchange", onHash);
    addEventListener("keydown", onKey);
    loadScans();
    api.job().then((j) => setJob(j?.state === "running" ? j : null), () => {});
    const loadStatus = () => api.status().then(setStatus, () => setStatus(null));
    loadStatus();
    const t = setInterval(loadStatus, 20000);
    return () => { removeEventListener("hashchange", onHash); removeEventListener("keydown", onKey); clearInterval(t); };
  }, [loadScans]);

  useEffect(() => {
    if (job?.state !== "running") return;
    const t = setInterval(() => {
      api.job().then((j) => {
        if (j?.id === job.id || job.id === "pending") setJob(j);
        if (j?.state !== "running") loadScans();
      }, () => {});
    }, 1000);
    return () => clearInterval(t);
  }, [job?.state, job?.id, loadScans]);

  const scanId = Number(hash.match(/^#\/scan\/(\d+)$/)?.[1] ?? NaN);
  const page = !Number.isNaN(scanId) ? "report" : hash === "#/scans" ? "scans" : "overview";
  const running = job?.state === "running";
  const first = scans?.length ? Math.min(...scans.map((s) => s.time)) : null;
  const typical = typicalSeconds(scans);
  const tabsRef = useSlider<HTMLElement>(page === "overview");

  return (
    <>
      <header className="topbar">
        <a className="brand" href="#/">
          <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true">
            <rect x="2.5" y="2.5" width="11" height="11" fill="none" stroke="currentColor" />
            <rect x="6.75" y="6.75" width="2.5" height="2.5" fill="currentColor" />
          </svg>
          <span className="wordmark"><b>DECOY</b>BOX</span>
        </a>
        <nav className="tabs slider" aria-label="Sections" ref={tabsRef}>
          <a href="#/" aria-current={page === "overview" ? "page" : undefined}>Overview</a>
          <a href="#/scans" aria-current={page !== "overview" ? "page" : undefined}>
            Scans <span className="count">{scans?.length ?? ""}</span>
          </a>
        </nav>
        <div className="topbar-end">
        <label className="search">
          <Icon path={SEARCH_ICON} />
          <input ref={searchRef} type="search" value={query} placeholder="Search scans" aria-label="Search scans"
            spellCheck={false}
            onChange={(e) => { setQuery(e.target.value); if (page !== "scans") location.hash = "#/scans"; }}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")} />
          {!query && <kbd aria-hidden="true">/</kbd>}
        </label>
        {running && page === "report" && (
          <a className="topbar-running" href="#/"><span className="spinner" aria-hidden="true" />
            Analysing <span className="mono">{visible(job!.name)}</span></a>
        )}
        <span className={`sandbox ${status?.sandbox ? "is-ready" : ""}`}
          title={status?.sandbox ? "Docker is running and the sandbox image is built" : "Docker is not running or the decoybox-sandbox image is missing"}>
          <span className="sandbox-dot" aria-hidden="true" />
          {status === null ? "API unreachable" : status.sandbox ? "Sandbox ready" : "Sandbox offline"}
        </span>
        </div>
      </header>

      {running && <div className="scanline" aria-hidden="true" />}
      <main className="page" key={page === "report" ? `scan-${scanId}` : page}>
        {page === "report" ? <Report id={scanId} /> : (
          <>
            <div className="page-head">
              <div>
                <h1>{page === "overview" ? "Overview" : "Scans"}</h1>
                <p className="dim">
                  {scans === null ? " " : `${plural(scans.length, "scan")}${first ? ` since ${day(first)}` : ""}`}
                </p>
              </div>
              <ScanLauncher busy={running} status={status} onStarted={setJob} />
            </div>
            {job && <Progress job={job} typical={typical} onDismiss={() => setJob(null)} />}
            {page === "overview"
              ? <Overview refresh={scans?.length ?? 0} />
              : <ScanTable scans={scans} loadError={loadError} query={query} job={job} />}
          </>
        )}
      </main>
    </>
  );
}

installSpotlight();
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
