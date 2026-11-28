// The live panel for the scan that is running: fetch, static scan, sandbox run, detection.
// Each stage shows pending, working, done or failed, and the clock counts the seconds.
// A light runs around the panel edge only while the sandbox is actually working.
// When the scan ends, the same panel grows to show the verdict and an Open report button.
// If the run fails, it shows the reason and a link to the saved record.
import { useEffect, useRef, useState } from "react";
import type { Job } from "./api";
import { Icon, Swap, VERDICT, VerdictMark, visible } from "./ui";

const STAGES = [
  { key: "download", label: "Fetch package", detail: (j: Job) => (j.sample ? "Built-in test sample" : "From PyPI, checked against its SHA-256") },
  { key: "static", label: "Static scan", detail: () => "AST rules over the source, nothing executed" },
  { key: "sandbox", label: "Sandbox run", detail: () => "Install, import, then observe with decoys planted" },
  { key: "detect", label: "Detection", detail: () => "Match decoys against captured traffic and file opens" },
];

const MARKS = ["pending", "active", "done", "failed"];

export function Progress({ job, onDismiss }: { job: Job; onDismiss: () => void }) {
  const [now, setNow] = useState(Date.now() / 1000);
  const watched = useRef(false);
  if (job.state === "running") watched.current = true;

  useEffect(() => {
    if (job.state !== "running") return;
    const t = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => clearInterval(t);
  }, [job.state]);

  const elapsed = Math.max(0, Math.round((job.finished ?? now) - job.started));
  const current = STAGES.findIndex((s) => s.key === job.stage);
  const stateOf = (i: number) =>
    job.state === "done" || i < current ? "done" : i > current ? "pending" : job.state === "failed" ? "failed" : "active";

  return (
    <section className={`panel run run-${job.state}`} aria-label="Current analysis">
      <div className="panel-head">
        <h2><span className="mono">{visible(job.name)}</span> <span className="mono dim">{visible(job.version)}</span></h2>
        <span className="run-state" aria-live="polite">
          {job.state === "running" ? "Analysing" : job.state === "done" ? "Analysis complete" : "Analysis failed"}
          <span className="run-clock">{String(Math.floor(elapsed / 60)).padStart(2, "0")}:{String(elapsed % 60).padStart(2, "0")}</span>
          {job.state !== "running" && <button type="button" className="btn-plain" onClick={onDismiss}>Dismiss</button>}
        </span>
      </div>
      <ol className="stages">
        {STAGES.map((s, i) => (
          <li key={s.key} className={`stage is-${stateOf(i)}`}>
            <span className="stage-track" />
            <span className="stage-label">
              <span className="stage-mark" aria-hidden="true">
                <Swap index={MARKS.indexOf(stateOf(i))} items={[
                  <span className="mark-pending" />, <span className="spinner" />,
                  <Icon path="M3.5 8.5l3 3 6-7" />, <Icon path="M4.5 4.5l7 7M11.5 4.5l-7 7" />,
                ]} />
              </span>
              {s.label}
            </span>
            <span className="stage-detail">{s.detail(job)}</span>
          </li>
        ))}
      </ol>
      <div className={`grow ${job.state !== "running" ? "is-open" : ""}`}>
        <div className="grow-inner">
          {job.state === "done" && job.verdict && (
            <a className={`run-result ${watched.current ? "pulse" : ""}`} href={`#/scan/${job.scan_id}`}>
              <VerdictMark verdict={job.verdict} size={20} />
              <span className="run-meaning">{VERDICT[job.verdict].meaning}</span>
              <span className="btn btn-primary">Open report</span>
            </a>
          )}
          {job.state === "failed" && (
            <div className="run-result">
              <span className="run-meaning">{job.error}</span>
              {job.scan_id && <a className="btn btn-secondary" href={`#/scan/${job.scan_id}`}>View record</a>}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
