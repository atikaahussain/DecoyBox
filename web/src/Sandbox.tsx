// The Sandbox pages: the scan form, live progress, the overview and the full scan table.
// It loads the history, sandbox status and any running job, then draws them in one piece.
// A running scan is polled once a second; a finished one refreshes the history.
// view decides what sits under the form: the overview or every scan in a table.
// In the hosted demo the same pages show recorded scans and nothing can be started.
import { useCallback, useEffect, useState } from "react";
import { api, type Job, type ScanSummary, type Status } from "./api";
import { ScanLauncher } from "./Launcher";
import { Overview, preloadOverview } from "./Overview";
import { Progress } from "./Progress";
import { ScanTable } from "./ScanTable";

function typicalSeconds(scans: ScanSummary[] | null) {
  const times = (scans ?? []).filter((s) => s.verdict !== "ERROR" && s.seconds).map((s) => s.seconds!).sort((a, b) => a - b);
  return times.length ? Math.round(times[Math.floor(times.length / 2)]) : 20;
}

function statusOf(status: Status | null | undefined) {
  if (status === undefined) return ["", "Checking sandbox"];
  if (status === null) return ["is-down", "Server not reachable"];
  if (status.demo) return ["", "Recorded scans"];
  return status.sandbox ? ["is-ready", "Sandbox ready"] : ["", "Sandbox offline"];
}

export function Sandbox({ view }: { view: "overview" | "scans" }) {
  const [status, setStatus] = useState<Status | null | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [scans, setScans] = useState<ScanSummary[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [job, setJob] = useState<Job | null>(null);
  const loadScans = useCallback(() =>
    api.scans().then((s) => { setScans(s); setLoadError(""); }, (e: Error) => setLoadError(e.message)), []);

  useEffect(() => {
    const loadStatus = () => api.status().then(setStatus, () => setStatus(null));
    const boot = Promise.allSettled([loadScans(), loadStatus(), preloadOverview(),
      api.job().then((j) => setJob(j?.state === "running" ? j : null))]);
    Promise.race([boot, new Promise((r) => setTimeout(r, 2500))]).then(() => setReady(true));
    const t = setInterval(loadStatus, 20000);
    return () => clearInterval(t);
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

  if (!ready) return null;
  const [tone, label] = statusOf(status);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{view === "overview" ? "Sandbox" : "All scans"}</h1>
          <p className="dim">Runs a Python package in a sealed container full of fake credentials, and watches for theft</p>
          <span className={`sandbox ${tone}`}><span className="sandbox-dot" aria-hidden="true" />{label}</span>
        </div>
        <ScanLauncher busy={job?.state === "running"} status={status} onStarted={setJob} />
      </div>
      {job && <Progress job={job} typical={typicalSeconds(scans)} onDismiss={() => setJob(null)} />}
      {view === "overview"
        ? <Overview refresh={scans?.length ?? 0} />
        : <ScanTable scans={scans} loadError={loadError} job={job} onRetry={loadScans} />}
    </>
  );
}
