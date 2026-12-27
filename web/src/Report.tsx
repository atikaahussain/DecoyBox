// One scan's report: the verdict and its reasons first, then the evidence in tabs.
// Tabs hold the fake credentials, the network requests, the code findings and what a run cannot see.
// Reports are fetched once and kept in memory, since a stored scan never changes.
// Download JSON gives the full record, including request bodies.
// Older scans may lack some records; the page says so instead of guessing.
import { useEffect, useState, type ReactNode } from "react";
import { Toast } from "@base-ui/react/toast";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DEMO, api, type Scan } from "./api";
import { Ledger, Static } from "./Evidence";
import { Network } from "./Network";
import { Notice, Retry } from "./states";
import { PageHead, StatusLabel, VERDICT, packageName, secs, visible, when } from "./ui";

const STAGE_NAMES: Record<string, string> = { download: "download", static: "code reading", sandbox: "sandbox run", detect: "detection" };
const SOURCE = { sample: "Test sample", pypi: "PyPI", file: "Local file" };
const loaded = new Map<number, Scan>();
const pending = new Map<number, Promise<Scan>>();

export function loadScan(id: number) {
  if (!pending.has(id)) {
    pending.set(id, api.scan(id).then((s) => { loaded.set(id, s); return s; }, (e) => { pending.delete(id); throw e; }));
  }
  return pending.get(id)!;
}

export function Report({ id, historyQuery }: { id: number; historyQuery: string }) {
  const historyLink = "#/scans" + (historyQuery ? "?" + historyQuery : "");
  const [scan, setScan] = useState<Scan | null>(() => loaded.get(id) ?? null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    loadScan(id).then(s => { if (active) setScan(s); }, (e: Error) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [id, attempt]);

  return (
    <>
      <Breadcrumb className="mb-3">
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink href={historyLink} className="underline-offset-4 hover:underline">All scans</BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>Scan {id}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      {error ? <Notice plain tone="error" title={`Scan ${id} could not open`} detail={error} action={<Retry onClick={() => { setError(""); setAttempt(n => n + 1); }} />} />
        : scan ? <Body scan={scan} /> : <Skeleton className="h-96" role="status" aria-label="Loading report" />}
    </>
  );
}

function Body({ scan }: { scan: Scan }) {
  const notifications = Toast.useToastManager();
  const failed = scan.verdict === "ERROR";
  const facts = [when(scan.time), scan.source && SOURCE[scan.source], scan.seconds != null && secs(scan.seconds)].filter(Boolean);
  const touched = new Set([...(scan.leaks ?? []), ...(scan.reads ?? [])].map(event => event.decoy_id)).size;
  const hasEvidence = !failed || touched > 0 || Boolean(scan.events?.length || scan.static?.findings.length || scan.status?.errors);
  let firstTab = "decoys";
  if (!touched) {
    if (scan.static?.flagged) firstTab = "code";
    else if (scan.events?.length) firstTab = "network";
    else if (failed && scan.status?.errors) firstTab = "output";
    else if (scan.static?.findings.length) firstTab = "code";
  }
  return (
    <>
      <PageHead title={<>{packageName(scan.name ?? scan.package)} {scan.name && scan.version && <span className="text-muted-foreground">{visible(scan.version)}</span>}</>} text={facts.join(" · ")}>
        <a onClick={() => notifications.add({ id: "download", title: "JSON download requested" })}
          className={buttonVariants({ variant: "secondary" })} download={`decoybox-scan-${scan.id}.json`}
          href={DEMO ? `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(scan, null, 2))}` : `/api/scans/${scan.id}/download`}>
          Download JSON
        </a>
      </PageHead>
      <Verdict scan={scan} />
      {hasEvidence && (
        <section className="mt-6" aria-labelledby="evidence-heading">
          <h2 id="evidence-heading" className="mb-2.5">Evidence</h2>
          <Tabs defaultValue={firstTab} className="gap-2.5 wrap-anywhere">
            <TabsList wrap aria-label="Scan evidence">
              <TabsTrigger value="decoys" className="px-3">Credentials <span className="text-muted-foreground">{scan.decoys || scan.leaks || scan.reads ? touched : "—"}</span></TabsTrigger>
              <TabsTrigger value="network" className="px-3">Network <span className="text-muted-foreground">{scan.events?.length ?? "—"}</span></TabsTrigger>
              {scan.static && <TabsTrigger value="code" className="px-3">Code <span className="text-muted-foreground">{scan.static.findings.length}</span></TabsTrigger>}
              {scan.status?.errors && <TabsTrigger value="output" className="px-3">Output</TabsTrigger>}
              <TabsTrigger value="limits" className="px-3">Limits</TabsTrigger>
            </TabsList>
            <Panel value="decoys"><Ledger scan={scan} /></Panel>
            <Panel value="network"><Network scan={scan} /></Panel>
            {scan.static && <Panel value="code"><Static scan={scan} /></Panel>}
            {scan.status?.errors && <Panel value="output"><pre className="overflow-x-auto text-xs wrap-anywhere whitespace-pre-wrap">{visible(scan.status.errors)}</pre></Panel>}
            <Panel value="limits">
              <p className="mb-3">Scanned file <code className="ml-1 text-xs">{visible(scan.package)}</code></p>
              <Limits wait={scan.wait} />
            </Panel>
          </Tabs>
        </section>
      )}
    </>
  );
}

const Panel = ({ value, children }: { value: string; children: ReactNode }) => (
  <TabsContent value={value} className="min-w-0 border-t pt-3 focus-visible:outline-2 focus-visible:outline-ring">{children}</TabsContent>
);

function Verdict({ scan }: { scan: Scan }) {
  const v = VERDICT[scan.verdict] ?? VERDICT.ERROR;
  const failed = scan.verdict === "ERROR";
  const reasons = scan.reasons ?? [];
  const markers = { block: "marker:text-bad", warn: "marker:text-warn", info: "marker:text-muted-foreground" };
  const hasDetail = failed || reasons.length > 0 || Boolean(scan.status && !(scan.status.installed && scan.status.imported));
  return (
    <section aria-label="Scan verdict" className={`grid gap-x-8 gap-y-4 wrap-anywhere border-y py-4 ${hasDetail ? "lg:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]" : ""}`}>
      <div>
        <h2 className="text-2xl tracking-tight"><StatusLabel tone={v.tone}>{v.label}</StatusLabel></h2>
        {(scan.verdict !== "ALLOW" || !reasons.length) && <p className="mt-1 text-sm text-muted-foreground">{v.meaning}.</p>}
      </div>
      {hasDetail && <div className="space-y-2">
        <h3 className="text-xs font-medium text-muted-foreground">{failed ? "Failure details" : "Key findings"}</h3>
        {failed ? (
          <>
            <p>{scan.error ? visible(scan.error) : "No error details were recorded."}</p>
            {scan.failed_stage && <p className="text-muted-foreground">Stopped during the {visible(STAGE_NAMES[scan.failed_stage] ?? scan.failed_stage)} stage</p>}
          </>
        ) : reasons.length ? (
          <ul className="list-disc space-y-1 pl-4 marker:text-muted-foreground">
            {reasons.map((reason, i) => (
              <li key={i} className={`${markers[reason.level]} ${reason.level === "info" ? "text-muted-foreground" : "font-medium"}`}>
                {visible(reason.text)}
              </li>
            ))}
          </ul>
        ) : null}
        {scan.status && !(scan.status.installed && scan.status.imported) && (
          <p className="text-warn">{scan.status.installed ? "The package installed but could not be imported" : "The package could not be installed"}</p>
        )}
      </div>}
    </section>
  );
}

function Limits({ wait }: { wait?: number }) {
  return (
    <ul className="max-w-3xl list-disc space-y-2 pl-4 text-muted-foreground">
      <li>HTTPS connections are refused and only their destination is logged. Their contents are not decrypted</li>
      <li>Only traffic sent through the HTTP proxy is captured. Raw sockets and DNS lookups are not</li>
      <li>Reading an environment variable cannot be seen, only sending its value</li>
      <li>Dependencies are not installed, and the package is only imported, so its functions are not used</li>
      <li>Secrets that are reversed, encrypted, compressed or split can go unnoticed. So can code that waits for a date or detects the sandbox</li>
      <li>The package was watched for {wait ?? 10} seconds after import</li>
    </ul>
  );
}
