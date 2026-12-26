// The live card for the scan that is running: fetch, static scan, sandbox run, detection.
// Stages are shown one step at a time, so fast stages are seen completing instead of flashing past.
// The bar fills towards the typical scan time and the header says roughly how long is left.
// When the scan ends, the same card shows the result and an Open report button.
// If the run fails, it shows the reason and a link to the saved record.
import { useEffect, useState } from "react";
import { CircleCheckIcon, CircleIcon, CircleXIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress as Bar } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import type { Job } from "./api";
import { VERDICT, VerdictTag, visible } from "./ui";

const STAGES = [["download", "Fetch package"], ["static", "Read the code"], ["sandbox", "Run in sandbox"], ["detect", "Look for theft"]];
const STEP_MS = 700;

function useShownStage(job: Job) {
  const target = job.state === "done" ? STAGES.length : Math.max(0, STAGES.findIndex(([key]) => key === job.stage));
  const [shown, setShown] = useState(job.state === "running" ? 0 : target);
  useEffect(() => {
    if (shown >= target) return;
    const t = setTimeout(() => setShown((s) => s + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [shown, target]);
  return { shown, settled: shown >= target };
}

export function Progress({ job, typical, onDismiss }: { job: Job; typical: number; onDismiss: () => void }) {
  const [now, setNow] = useState(Date.now() / 1000);
  const { shown, settled } = useShownStage(job);
  const finished = job.state !== "running" && settled;
  const failed = finished && job.state === "failed";
  useEffect(() => {
    if (finished) return;
    const t = setInterval(() => setNow(Date.now() / 1000), 500);
    return () => clearInterval(t);
  }, [finished]);

  const elapsed = Math.max(0, Math.round((job.finished ?? now) - job.started));
  const left = Math.round(typical - elapsed);
  const status = failed ? "The scan did not finish" : finished ? `Finished in ${elapsed} s`
    : left > 0 ? `About ${left} s left` : left > -8 ? "Almost done" : "Taking longer than usual";
  return (
    <Card className="mb-4" aria-label="Current scan">
      <CardHeader>
        <CardTitle>{visible(job.name)} <span className="text-muted-foreground">{visible(job.version)}</span></CardTitle>
        <CardDescription aria-live="polite">{status}</CardDescription>
        {finished && <CardAction><Button variant="ghost" size="sm" onClick={onDismiss}>Dismiss</Button></CardAction>}
      </CardHeader>
      <CardContent className="space-y-4">
        {!finished && <Bar value={Math.min(95, (elapsed / typical) * 100)} aria-label="Scan progress" />}
        <ol className="grid gap-2 sm:grid-cols-4">
          {STAGES.map(([key, label], i) => (
            <li key={key} className={`flex items-center gap-2 ${i > shown ? "text-muted-foreground" : ""}`}>
              {i < shown ? <CircleCheckIcon className="size-4" /> : i > shown ? <CircleIcon className="size-4" /> : failed ? <CircleXIcon className="size-4 text-warn" /> : <Spinner />}
              {label}
            </li>
          ))}
        </ol>
        {finished && job.verdict && !failed && (
          <div className="flex flex-wrap items-center gap-3">
            <VerdictTag verdict={job.verdict} />
            <p className="min-w-0 flex-1">{VERDICT[job.verdict].meaning}</p>
            <a className={buttonVariants()} href={`#/scan/${job.scan_id}`}>Open report</a>
          </div>
        )}
        {failed && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1">{job.error}</p>
            {job.scan_id && <a className={buttonVariants({ variant: "secondary" })} href={`#/scan/${job.scan_id}`}>View record</a>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
