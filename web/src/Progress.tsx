// The live panel for the scan that is running: fetch, static scan, sandbox run, detection.
// Stages are shown one step at a time, so fast stages are seen completing instead of flashing past.
// The sandbox stage fills towards the typical scan time and the header says roughly how long is left.
// When the scan ends, the same panel grows to show the verdict and an Open report button.
// If the run fails, it shows the reason and a link to the saved record.
import { useEffect, useRef, useState } from "react";
import type { Job } from "./api";
import { Icon, Swap, VERDICT, VerdictMark, visible } from "./ui";
import { Tripwire, wireFor } from "./Tripwire";

const STAGES = [
  { key: "download", label: "Fetch package", detail: (j: Job) => (j.sample ? "Built-in test sample" : "From PyPI, hash checked") },
  { key: "static", label: "Static scan", detail: () => "Reads the code, runs nothing" },
  { key: "sandbox", label: "Sandbox run", detail: () => "Install, import, watch the decoys" },
  { key: "detect", label: "Detection", detail: () => "Search traffic for stolen decoys" },
];
const MARKS = ["pending", "active", "done", "failed"];
const STEP_MS = 700;

function useShownStage(job: Job) {
  const target = job.state === "done" ? STAGES.length : Math.max(0, STAGES.findIndex((s) => s.key === job.stage));
  const [shown, setShown] = useState(job.state === "running" ? 0 : target);
  useEffect(() => {
    if (shown >= target) return;
    const t = setTimeout(() => setShown((s) => s + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [shown, target]);
  return { shown, settled: shown >= target };
}

const clockText = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export function Progress({ job, typical, onDismiss }: { job: Job; typical: number; onDismiss: () => void }) {
  const [now, setNow] = useState(Date.now() / 1000);
  const watched = useRef(false);
  if (job.state === "running") watched.current = true;
  const { shown, settled } = useShownStage(job);
  const finished = job.state !== "running" && settled;

  useEffect(() => {
    if (finished) return;
    const t = setInterval(() => setNow(Date.now() / 1000), 500);
    return () => clearInterval(t);
  }, [finished]);

  const elapsed = Math.max(0, Math.round((job.finished ?? now) - job.started));
  const left = Math.round(typical - elapsed);
  const status = finished
    ? job.state === "done" ? "Complete" : "Failed"
    : left > 0 ? `About ${left} s left` : left > -8 ? "Almost done" : "Taking longer than usual";
  const stateOf = (i: number) =>
    i < shown ? "done" : i > shown ? "pending" : finished && job.state === "failed" ? "failed" : "active";

  return (
    <section className={`panel run ${finished ? `run-${job.state}` : "run-running"}`} aria-label="Current analysis">
      <div className="run-head">
        <h2><span className="ident">{visible(job.name)}</span> <span className="ident dim">{visible(job.version)}</span></h2>
        <span className="run-state" aria-live="polite">{status}</span>
        <span className="run-clock">{clockText(elapsed)}</span>
        {finished && (
          <button type="button" className="btn btn-secondary btn-small" onClick={onDismiss}>
            <Icon path="M4.5 4.5l7 7M11.5 4.5l-7 7" size={14} />Dismiss
          </button>
        )}
      </div>
      <Tripwire state={!finished ? "watching" : job.state === "done" && job.verdict ? wireFor(job.verdict) : "unset"} />
      <ol className="stages">
        {STAGES.map((s, i) => (
          <li key={s.key} className={`stage is-${stateOf(i)}`}>
            <span className="stage-track">
              {s.key === "sandbox" && stateOf(i) === "active" && (
                <i style={{ transform: `scaleX(${Math.min(elapsed / typical, 0.95)})` }} />
              )}
            </span>
            <span className="stage-label">
              <span className="stage-mark" aria-hidden="true">
                <Swap index={MARKS.indexOf(stateOf(i))} items={[
                  <span className="mark-pending" />, <span className="spinner" />,
                  <Icon path="M3.5 8.5l3 3 6-7" />, <Icon path="M4.5 4.5l7 7M11.5 4.5l-7 7" />,
                ]} />
              </span>
              {s.label}
            </span>
            <span className="stage-detail">
              {s.key === "sandbox" && stateOf(i) === "active" ? `Usually about ${typical} s` : s.detail(job)}
            </span>
          </li>
        ))}
      </ol>
      <div className={`grow ${finished ? "is-open" : ""}`}>
        <div className="grow-inner">
          {finished && job.state === "done" && job.verdict && (
            <a className={`run-result ${watched.current ? "pulse" : ""}`} href={`#/scan/${job.scan_id}`}>
              <VerdictMark verdict={job.verdict} size={20} />
              <span className="run-meaning">{VERDICT[job.verdict].meaning}</span>
              <span className="btn btn-primary">Open report</span>
            </a>
          )}
          {finished && job.state === "failed" && (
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
