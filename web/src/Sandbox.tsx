// The Sandbox pages: the dashboard and the full list of scans, with the New scan button on both.
// It loads the history, sandbox status and any running scan, then keeps them up to date.
// A running scan is polled once a second; a finished one refreshes the history.
// When Docker is not running, a notice points to the two tools that work without it.
// In the hosted demo the same pages show recorded scans and nothing can be started.
import { useCallback, useEffect, useState } from "react";
import { InfoIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { api, type Job, type ScanSummary, type Status } from "./api";
import { NewScan } from "./Launcher";
import { Overview } from "./Overview";
import { Progress } from "./Progress";
import { ScanTable } from "./ScanTable";
import { PageHead } from "./ui";

function typicalSeconds(scans: ScanSummary[] | null) {
  const times = (scans ?? []).filter((s) => s.verdict !== "ERROR" && s.seconds).map((s) => s.seconds!).sort((a, b) => a - b);
  return times.length ? Math.round(times[Math.floor(times.length / 2)]) : 20;
}

const LINK = "underline underline-offset-4 hover:text-foreground";

function Offline({ status }: { status: Status }) {
  return (
    <Alert className="mb-4 rounded-xl border-0 bg-card px-6 py-4">
      <InfoIcon />
      <AlertTitle>{status.demo ? "These scans were recorded earlier" : "New scans need Docker, which is not ready"}</AlertTitle>
      <AlertDescription>
        <p>
          {status.demo
            ? <><a className={LINK} href="https://github.com/atikaahussain/DecoyBox#getting-started" target="_blank" rel="noreferrer">Run DecoyBox on your computer</a> to scan a package yourself. </>
            : "Start Docker and build the decoybox-sandbox image. "}
          Without Docker you can still <a className={LINK} href="#/">check packages</a> and <a className={LINK} href="#/compare">compare releases</a>
        </p>
      </AlertDescription>
    </Alert>
  );
}

export function Sandbox({ view }: { view: "overview" | "scans" }) {
  const [status, setStatus] = useState<Status | null | undefined>(undefined);
  const [scans, setScans] = useState<ScanSummary[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [job, setJob] = useState<Job | null>(null);
  const loadScans = useCallback(() =>
    api.scans().then((s) => { setScans(s); setLoadError(""); }, (e: Error) => setLoadError(e.message)), []);

  useEffect(() => {
    const loadStatus = () => api.status().then(setStatus, () => setStatus(null));
    loadScans();
    loadStatus();
    api.job().then((j) => setJob(j?.state === "running" ? j : null), () => {});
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

  return (
    <>
      <PageHead title={view === "overview" ? "Dashboard" : "All scans"}
        text="Each scan runs a Python package among fake credentials and watches what it does with them">
        {!status?.demo && <NewScan busy={job?.state === "running"} status={status} onStarted={setJob} />}
      </PageHead>
      {status && !status.sandbox && <Offline status={status} />}
      {job && <Progress job={job} typical={typicalSeconds(scans)} onDismiss={() => setJob(null)} />}
      <div className="space-y-4">
        {view === "overview" && <Overview refresh={scans?.length ?? 0} />}
        {(view === "scans" || loadError || !!scans?.length) &&
          <ScanTable scans={scans} loadError={loadError} onRetry={loadScans} recent={view === "overview"} />}
      </div>
    </>
  );
}
