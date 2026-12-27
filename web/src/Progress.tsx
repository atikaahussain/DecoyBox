// A compact live status section above the dashboard and history.
// Follow the reported stage, including when reconnecting to an existing job.
// The bar fills towards the typical scan time and the header says roughly how long is left.
// When the scan ends, the same section shows the result and an Open report button.
// If the run fails, it shows the reason and a link to the saved record.
import { useEffect, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Progress as Bar } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import type { Job } from "./api";
import { VERDICT, StatusLabel, visible } from "./ui";

const STAGES = [["download", "Fetch package"], ["static", "Read the code"], ["sandbox", "Run in sandbox"], ["detect", "Look for theft"]];

export function Progress({ job, typical, onDismiss }: { job: Job; typical: number; onDismiss: () => void }) {
  const [now, setNow] = useState(Date.now() / 1000);
  const shown = Math.max(0, STAGES.findIndex(([key]) => key === job.stage));
  const finished = job.state !== "running";
  const failed = finished && job.state === "failed";
  useEffect(() => {
    if (finished) return;
    const t = setInterval(() => setNow(Date.now() / 1000), 500);
    return () => clearInterval(t);
  }, [finished]);

  const elapsed = Math.max(0, Math.round((job.finished ?? now) - job.started));
  const left = Math.round(typical - elapsed);
  const status = failed ? "The scan did not finish" : finished ? `Finished in ${elapsed} s`
    : left > 0 ? `About ${left} s left` : "Taking longer than usual";
  return (
    <section className="mb-6 space-y-3 border-y py-4 wrap-anywhere" aria-label="Current scan">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2>{visible(job.name)} <span className="text-muted-foreground">{visible(job.version)}</span></h2>
        <span className={failed ? "text-warn" : "text-xs text-muted-foreground"}>{status}</span>
        {finished && <Button variant="ghost" size="sm" className="ml-auto" onClick={onDismiss}>Dismiss</Button>}
      </div>
      <div role="status">
        {!finished && <div className="flex items-center gap-2">
          <Spinner aria-hidden className="text-primary" />
          <span className="text-muted-foreground">Step {shown + 1} of {STAGES.length}</span>
          {STAGES[shown][1]}
        </div>}
        {failed && <p className="text-warn">Stopped at step {shown + 1} · {STAGES[shown][1]}</p>}
        {finished && job.verdict && !failed && (
          <div className="flex flex-wrap items-center gap-3">
            <StatusLabel tone={VERDICT[job.verdict].tone}>{VERDICT[job.verdict].label}</StatusLabel>
            <p className="min-w-40 flex-1">{VERDICT[job.verdict].meaning}</p>
            {job.scan_id != null && <a className={buttonVariants()} href={`#/scan/${job.scan_id}`}>Open report</a>}
          </div>
        )}
        {failed && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-40 flex-1">{visible(job.error ?? "No failure details were recorded.")}</p>
            {job.scan_id && <a className={buttonVariants({ variant: "secondary" })} href={`#/scan/${job.scan_id}`}>View record</a>}
          </div>
        )}
      </div>
      {!finished && <Bar value={Math.min(95, (elapsed / typical) * 100)} aria-label="Estimated scan progress" />}
    </section>
  );
}
