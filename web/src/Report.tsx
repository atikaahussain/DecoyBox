// One scan's report: the verdict and its reasons first, then the evidence in tabs.
// Tabs hold the fake credentials, the network requests, the code findings and what a run cannot see.
// Reports are fetched once and kept in memory, since a stored scan never changes.
// Download JSON gives the full record, including request bodies.
// Older scans may lack some records; the page says so instead of guessing.
import { useEffect, useState, type ReactNode } from "react";
import { DownloadIcon } from "lucide-react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DEMO, api, type Scan } from "./api";
import { Ledger, Static } from "./Evidence";
import { Network } from "./Network";
import { Notice } from "./states";
import { INK, PageHead, ToneIcon, VERDICT, packageName, secs, visible, when } from "./ui";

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

export function Report({ id }: { id: number }) {
  const [scan, setScan] = useState<Scan | null>(() => loaded.get(id) ?? null);
  const [error, setError] = useState("");
  useEffect(() => { loadScan(id).then(setScan, (e: Error) => setError(e.message)); }, [id]);

  return (
    <>
      <Breadcrumb className="mb-4">
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink href="#/scans">All scans</BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>Scan {id}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      {error ? <Card><Notice tone="error" title={`Scan ${id} could not open`} detail={error} action={<a className={buttonVariants({ variant: "secondary" })} href="#/scans">All scans</a>} /></Card>
        : scan ? <Body scan={scan} /> : <Skeleton className="h-96" />}
    </>
  );
}

function Body({ scan }: { scan: Scan }) {
  const failed = scan.verdict === "ERROR";
  const facts = [when(scan.time), scan.source ? SOURCE[scan.source] : "", scan.seconds && `took ${secs(scan.seconds)}`, visible(scan.package)].filter(Boolean);
  return (
    <>
      <PageHead title={<>{packageName(scan.name ?? scan.package)} {scan.version && <span className="text-muted-foreground">{visible(scan.version)}</span>}</>} text={facts.join(", ")}>
        <a className={buttonVariants({ variant: "secondary" })} download={`decoybox-scan-${scan.id}.json`}
          href={DEMO ? `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(scan, null, 2))}` : `/api/scans/${scan.id}/download`}>
          <DownloadIcon data-icon="inline-start" />Download JSON
        </a>
      </PageHead>
      <Verdict scan={scan} />
      {!failed && (
        <Tabs defaultValue="decoys" className="mt-6 gap-4">
          <div className="max-w-full overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
            <TabsList>
              <TabsTrigger value="decoys" className="px-3">Fake credentials</TabsTrigger>
              <TabsTrigger value="network" className="px-3">Network <span className="text-muted-foreground">{scan.events?.length ?? 0}</span></TabsTrigger>
              {scan.static && <TabsTrigger value="code" className="px-3">Code <span className="text-muted-foreground">{scan.static.findings.length}</span></TabsTrigger>}
              {scan.status?.errors && <TabsTrigger value="output" className="px-3">Output</TabsTrigger>}
              <TabsTrigger value="limits" className="px-3">Limits</TabsTrigger>
            </TabsList>
          </div>
          <Panel value="decoys"><Ledger scan={scan} /></Panel>
          <Panel value="network"><Network scan={scan} /></Panel>
          <Panel value="code"><Static scan={scan} /></Panel>
          <Panel value="output"><pre className="overflow-x-auto text-xs whitespace-pre-wrap">{visible(scan.status?.errors ?? "")}</pre></Panel>
          <Panel value="limits"><Limits wait={scan.wait} /></Panel>
        </Tabs>
      )}
    </>
  );
}

const Panel = ({ value, children }: { value: string; children: ReactNode }) => (
  <TabsContent value={value}><Card><CardContent>{children}</CardContent></Card></TabsContent>
);

function Verdict({ scan }: { scan: Scan }) {
  const v = VERDICT[scan.verdict] ?? VERDICT.ERROR;
  const level = { block: "bad", warn: "warn", info: "off" } as const;
  return (
    <Card>
      <CardHeader>
        <CardTitle className={`flex items-center gap-3 text-2xl tracking-[-0.02em] ${INK[v.tone]}`}><ToneIcon tone={v.tone} className="size-8" />{v.label}</CardTitle>
        <CardDescription className="text-foreground">{v.meaning}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {scan.verdict === "ERROR" ? (
          <>
            <p>{visible(scan.error ?? "")}</p>
            {scan.failed_stage && <p className="text-muted-foreground">Stopped during the {STAGE_NAMES[scan.failed_stage] ?? scan.failed_stage} stage</p>}
          </>
        ) : scan.reasons ? (
          <ul className="space-y-2">
            {scan.reasons.map((r, i) => <li key={i} className="flex gap-2"><ToneIcon tone={level[r.level]} className="mt-0.5 size-4" />{visible(r.text)}</li>)}
          </ul>
        ) : <p className="text-muted-foreground">The reasons were not recorded for this older scan</p>}
        {scan.status && !(scan.status.installed && scan.status.imported) && (
          <p className="text-warn">{scan.status.installed ? "The package installed but could not be imported" : "The package could not be installed"}</p>
        )}
      </CardContent>
    </Card>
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
