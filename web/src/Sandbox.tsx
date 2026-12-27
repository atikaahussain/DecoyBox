// The Sandbox pages: the dashboard and the full list of scans, with the New scan button on both.
// It loads the history, sandbox status and any running scan, then keeps them up to date.
// A running scan is polled once a second; a finished one refreshes the history.
// When Docker is not running, a notice points to the two tools that work without it.
// In the hosted demo the same pages show recorded scans and nothing can be started.
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { DEMO, api, type Job, type ScanSummary, type Status } from "./api";
import { NewScan } from "./Launcher";
import { Overview } from "./Overview";
import { Progress } from "./Progress";
import { ScanTable } from "./ScanTable";
import { Notice, Retry } from "./states";
import { PageHead } from "./ui";

function typicalSeconds(scans: ScanSummary[] | null) {
  const times = (scans ?? []).filter((s) => s.verdict !== "ERROR" && s.seconds).map((s) => s.seconds!).sort((a, b) => a - b);
  return times.length ? Math.max(1, Math.round(times[Math.floor(times.length / 2)])) : 20;
}

const LINK = "underline underline-offset-4 hover:text-foreground";

function Offline() {
  return (
    <Alert role="note" className="mb-5 border-0 bg-transparent px-0">
      <AlertTitle>New scans need Docker</AlertTitle>
      <AlertDescription>
        <p>Start Docker and build the decoybox-sandbox image. You can still <a className={LINK} href="#/">check packages</a> or <a className={LINK} href="#/compare">compare releases</a>.</p>
      </AlertDescription>
    </Alert>
  );
}

type SandboxProps =
  | { view: "overview" }
  | { view: "scans"; query: URLSearchParams; onQueryChange: (query: URLSearchParams) => void };

export function Sandbox(props: SandboxProps) {
  const { view } = props;
  const [status, setStatus] = useState<Status | null | undefined>(undefined);
  const [scans, setScans] = useState<ScanSummary[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [job, setJob] = useState<Job | null>(null);
  const [syncError, setSyncError] = useState("");
  const [retry, setRetry] = useState(0);
  const generation = useRef(0);
  const loadScans = useCallback(async () => {
    const id = ++generation.current;
    try {
      const data = await api.scans();
      if (id === generation.current) { setScans(data); setLoadError(""); }
    } catch (error) {
      if (id === generation.current) setLoadError((error as Error).message);
    }
  }, []);

  useEffect(() => {
    loadScans();
    return () => { generation.current++; };
  }, [loadScans]);

  useEffect(() => {
    if (DEMO) return;
    let active = true;
    let timer: number;
    async function refresh() {
      const next = await api.status().catch(() => null);
      if (!active) return;
      setStatus(next);
      timer = window.setTimeout(refresh, 20000);
    }
    refresh();
    return () => { active = false; clearTimeout(timer); };
  }, [retry]);

  // Only one poll can be in flight. Never let an older response replace a new scan.
  useEffect(() => {
    if (DEMO || (job && job.state !== "running")) return;
    let active = true;
    let timer: number;
    async function poll() {
      try {
        const next = await api.job();
        if (!active) return;
        setSyncError("");
        if (next?.state === "running") {
          setJob(next);
          if (job?.id === next.id) timer = window.setTimeout(poll, 1000);
        } else if (job) {
          setJob(next?.id === job.id ? next : null);
          loadScans();
        }
      } catch {
        if (!active) return;
        setSyncError("Scan status unavailable. Reconnecting…");
        timer = window.setTimeout(poll, 3000);
      }
    }
    if (job) timer = window.setTimeout(poll, 1000);
    else poll();
    return () => { active = false; clearTimeout(timer); };
  }, [job?.id, job?.state, loadScans, retry]);

  return (
    <>
      <PageHead title={view === "overview" ? "Dashboard" : "All scans"}
        text={view === "overview" ? DEMO ? <span className="text-sm">Recorded sandbox scans · <a className={LINK} href="https://github.com/atikaahussain/DecoyBox#getting-started" target="_blank" rel="noreferrer">Run locally</a></span> : "Docker sandbox" : DEMO ? "Recorded sandbox scans" : undefined}>
        <div className="flex flex-wrap items-center gap-3">
          {!DEMO && !status?.demo && <NewScan busy={job?.state === "running"} status={status} onStarted={next => { setJob(next); setSyncError(""); if (next?.state !== "running") loadScans(); }} />}
        </div>
      </PageHead>
      {status && !status.sandbox && !status.demo && <Offline />}
      {!loadError && (status === null || syncError) && (
        <div role="status" className="mb-4 flex flex-wrap items-center gap-3 text-warn">
          {syncError || "Couldn’t check Docker availability."}
          <Button variant="secondary" size="sm" onClick={() => setRetry(v => v + 1)}>Reconnect</Button>
        </div>
      )}
      {job && <Progress key={job.id} job={job} typical={typicalSeconds(scans)} onDismiss={() => setJob(null)} />}
      {props.view === "scans" ? (
        <ScanTable scans={scans} loadError={loadError} onRetry={loadScans} params={props.query} onQueryChange={props.onQueryChange} />
      ) : loadError ? (
        <Notice tone="error" title="Couldn’t load scans" detail={loadError} action={<Retry onClick={loadScans} />} />
      ) : <Overview scans={scans} />}
    </>
  );
}
