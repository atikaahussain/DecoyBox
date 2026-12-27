import { useEffect, useState } from "react";
import { api, type Overview as Data, type ScanSummary, type Verdict } from "./api";
import { buttonVariants } from "@/components/ui/button";
import { Progress, ProgressLabel } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Segments } from "@/components/ui/segments";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Notice, Retry } from "./states";
import { StatusLabel, VERDICT, VERDICT_ORDER, decoyName, packageName, plural, scanEvidence, visible, when } from "./ui";
import { ScanActivity } from "./components/ScanActivity";

export function Overview({ scans }: { scans: ScanSummary[] | null }) {
  if (!scans) return <Skeleton className="h-96" role="status" aria-label="Loading dashboard" />;
  if (!scans.length) return <Notice title="No scans yet" detail="Start a scan or run a test sample to see what the package accesses." />;

  return (
    <div className="@container space-y-6">
      <RecentScans scans={scans} />
      <div className="grid items-start gap-x-8 gap-y-8 @min-[780px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <ScanActivity scans={scans} />
        <CredentialTargets scans={scans} />
      </div>
    </div>
  );
}

function RecentScans({ scans }: { scans: ScanSummary[] }) {
  const [filter, setFilter] = useState<"ALL" | Verdict>("ALL");
  const counts = new Map<Verdict, number>();
  for (const scan of scans) counts.set(scan.verdict, (counts.get(scan.verdict) ?? 0) + 1);
  const matches = filter === "ALL" ? scans : scans.filter(scan => scan.verdict === filter);
  const displayed = matches.slice(0, 5);
  const query = filter === "ALL" ? "" : `?verdict=${filter}`;

  return (
    <section aria-labelledby="recent-heading" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="recent-heading">Recent scans</h2>
        <a href={`#/scans${query}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
          {filter === "ALL" ? "View all scans" : `View ${VERDICT[filter].label.toLowerCase()} scans`}
        </a>
      </div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <Segments wrap label="Filter recent scans by verdict" value={filter} onChange={setFilter} options={[
          { value: "ALL", label: <>All <span className="text-muted-foreground">{scans.length}</span></> },
          ...VERDICT_ORDER.filter(verdict => counts.has(verdict) || verdict === filter).map(verdict => ({
            value: verdict,
            label: <><StatusLabel tone={VERDICT[verdict].tone}>{VERDICT[verdict].label}</StatusLabel> <span className="text-muted-foreground">{counts.get(verdict) ?? 0}</span></>,
          })),
        ]} />
        <p className="text-xs text-muted-foreground" role="status">
          Showing {displayed.length} of {plural(matches.length, "scan")}
        </p>
      </div>
      {displayed.length ? (
        <Table className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="w-[56%] @min-[600px]:w-[32%]">Package</TableHead>
              <TableHead scope="col" className="w-[44%] @min-[600px]:w-28">Verdict</TableHead>
              <TableHead scope="col" className="hidden @min-[600px]:table-cell">Evidence</TableHead>
              <TableHead scope="col" className="hidden w-32 text-right @min-[740px]:table-cell">Scanned</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {displayed.map(scan => {
              const verdict = VERDICT[scan.verdict] ?? VERDICT.ERROR;
              return (
                <TableRow key={scan.id} className="[&>td]:py-2 @min-[740px]:[&>td]:h-12">
                  <TableCell className="wrap-anywhere whitespace-normal">
                    <a className="font-medium hover:text-primary hover:underline" href={`#/scan/${scan.id}${query}`}>
                      {packageName(scan.name ?? scan.package)}
                    </a>
                    <span className="mt-1 block text-xs text-muted-foreground @min-[740px]:ml-2 @min-[740px]:inline">
                      {scan.version && `${visible(scan.version)} · `}#{scan.id}
                      <span className="@min-[740px]:hidden"> · {when(scan.time)}</span>
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <StatusLabel tone={verdict.tone}>{verdict.label}</StatusLabel>
                    <p className="mt-1 text-xs wrap-anywhere text-muted-foreground @min-[600px]:hidden">{scanEvidence(scan)}</p>
                  </TableCell>
                  <TableCell className="hidden text-xs wrap-anywhere whitespace-normal text-muted-foreground @min-[600px]:table-cell">{scanEvidence(scan)}</TableCell>
                  <TableCell className="hidden text-right text-xs text-muted-foreground @min-[740px]:table-cell">{when(scan.time)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : <p className="border-t py-5 text-muted-foreground">No matching scans.</p>}
    </section>
  );
}

function CredentialTargets({ scans }: { scans: ScanSummary[] }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [metric, setMetric] = useState<"sent" | "opened">("sent");

  useEffect(() => {
    let active = true;
    api.overview().then(
      next => { if (active) { setData(next); setError(""); } },
      (failure: Error) => { if (active) setError(failure.message); },
    );
    return () => { active = false; };
  }, [scans, attempt]);

  const ranked = (data?.decoys ?? []).filter(decoy => decoy[metric] > 0).sort((a, b) => b[metric] - a[metric]);
  const total = ranked.reduce((sum, decoy) => sum + decoy[metric], 0);
  const description = metric === "sent" ? plural(total, "credential transmission") : plural(total, "credential file read");

  return (
    <section className="min-w-0 rounded-xl border p-4 sm:p-5" aria-labelledby="credential-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="credential-heading">Credential targets</h2>
        {data && !error && <Segments compact label="Credential activity" value={metric} onChange={setMetric} options={[
          { value: "sent", label: "Sent" }, { value: "opened", label: "Opened" },
        ]} />}
      </div>
      {error ? (
        <div className="mt-4 space-y-3 text-sm text-muted-foreground">
          <p role="alert">{visible(error)}</p>
          <Retry onClick={() => { setError(""); setAttempt(n => n + 1); }} />
        </div>
      ) : !data ? <Skeleton className="mt-4 h-32" role="status" aria-label="Loading credential targets" /> : (
        <>
          <p className="mt-2 text-xs text-muted-foreground" role="status">
            {total ? `${description} across all scans` : metric === "sent" ? "No fake credentials were sent out." : "No credential files were opened."}
          </p>
          {ranked.length > 0 && <div className="mt-4 space-y-3.5">
            {ranked.map(decoy => (
              <Progress key={decoy.name} value={decoy[metric]} max={total}
                className="gap-x-3 gap-y-1.5 **:data-[slot=progress-track]:h-1.5 **:data-[slot=progress-indicator]:bg-current text-muted-foreground">
                <ProgressLabel className="min-w-0 flex-1 text-xs wrap-anywhere text-foreground">{decoyName(decoy.name)}</ProgressLabel>
                <span className="shrink-0 text-xs">{decoy[metric]}</span>
              </Progress>
            ))}
          </div>}
        </>
      )}
    </section>
  );
}
