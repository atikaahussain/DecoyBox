// Every stored scan in one table, newest first, used on the dashboard and on the All scans page.
// On the dashboard it shows the latest eight with a link to the rest.
// Verdict tabs and the search box (press /) narrow the rows instantly, without a server call.
// Each row shows the verdict, package, what was seen, how long it took and when it ran.
// Pointing at a row starts loading its report, so opening it feels instant.
import { useEffect, useRef, useState } from "react";
import { ChevronRightIcon, SearchIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ScanSummary, Verdict } from "./api";
import { loadScan } from "./Report";
import { Notice, Retry } from "./states";
import { VERDICT, VERDICT_ORDER, VerdictTag, packageName, plural, secs, visible, when } from "./ui";

const RECENT = 8;
type Filter = "ALL" | Verdict;

function evidence(s: ScanSummary) {
  if (s.verdict === "ERROR") return s.error ?? "The scan failed";
  const parts = [
    s.leaks && `${plural(s.leaks, "credential")} sent out`, s.reads && `${plural(s.reads, "credential file")} opened`,
    s.requests && plural(s.requests, "network request"), s.static_flagged && "suspicious code",
  ].filter(Boolean);
  const text = parts.join(", ") || "Nothing suspicious";
  return text[0].toUpperCase() + text.slice(1);
}

export function ScanTable({ scans, loadError, onRetry, recent }: {
  scans: ScanSummary[] | null; loadError: string; onRetry: () => void; recent: boolean;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || !box.current || (e.target as HTMLElement).closest("input, textarea, select")) return;
      e.preventDefault();
      box.current.focus();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  if (loadError) return <Card><Notice tone="error" title="The scan history could not load" detail={loadError} action={<Retry onClick={onRetry} />} /></Card>;
  if (!scans) return <Skeleton className="h-80" />;
  if (!scans.length) return <Card><Notice title="No scans yet" detail="Start a scan, or run a test sample to see a detection" /></Card>;

  const count = (f: Filter) => (f === "ALL" ? scans.length : scans.filter((s) => s.verdict === f).length);
  const filters: Filter[] = ["ALL", ...VERDICT_ORDER.filter(count)];
  const q = query.trim().toLowerCase();
  const found = scans.filter((s) => (filter === "ALL" || s.verdict === filter) &&
    (!q || `${s.name ?? ""} ${s.version ?? ""} ${s.package} ${VERDICT[s.verdict]?.label}`.toLowerCase().includes(q)));
  const shown = recent ? found.slice(0, RECENT) : found;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{recent ? "Latest scans" : plural(found.length, "scan")}</CardTitle>
        {recent && scans.length > RECENT && <CardAction><a className={buttonVariants({ variant: "secondary", size: "sm" })} href="#/scans">See all {scans.length}</a></CardAction>}
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)} className="max-w-full overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
            <TabsList aria-label="Filter by result">
              {filters.map((f) => <TabsTrigger key={f} value={f} className="px-2.5">{f === "ALL" ? "All" : VERDICT[f].label}<span className="text-muted-foreground">{count(f)}</span></TabsTrigger>)}
            </TabsList>
          </Tabs>
          {!recent && (
            <InputGroup className="w-full sm:w-64">
              <InputGroupAddon><SearchIcon /></InputGroupAddon>
              <InputGroupInput ref={box} type="search" value={query} placeholder="Search scans" aria-label="Search scans" spellCheck={false}
                onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setQuery(""); }} />
            </InputGroup>
          )}
        </div>
        {!shown.length ? <Notice title="No scans match" detail="Search by package name, version or result" /> : (
          <Table>
            <TableHeader>
              <TableRow><TableHead>Result</TableHead><TableHead>Package</TableHead><TableHead className="hidden md:table-cell">What was seen</TableHead><TableHead className="hidden text-right lg:table-cell">Took</TableHead><TableHead className="hidden text-right sm:table-cell">When</TableHead><TableHead className="hidden sm:table-cell"><span className="sr-only">Open</span></TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((s) => (
                <TableRow key={s.id} className="cursor-pointer" onClick={() => { location.hash = `#/scan/${s.id}`; }} onPointerEnter={() => { loadScan(s.id).catch(() => {}); }}>
                  <TableCell className="w-32"><VerdictTag verdict={s.verdict} /></TableCell>
                  <TableCell className="max-w-56 truncate">
                    <a className="font-medium underline-offset-4 hover:underline" href={`#/scan/${s.id}`}>{packageName(s.name ?? s.package)}</a>{" "}
                    <span className="text-muted-foreground">{s.version && visible(s.version)}{s.source === "sample" && " test sample"}</span>
                  </TableCell>
                  <TableCell className="hidden max-w-96 truncate text-muted-foreground md:table-cell">{evidence(s)}</TableCell>
                  <TableCell className="hidden text-right text-muted-foreground lg:table-cell">{secs(s.seconds)}</TableCell>
                  <TableCell className="hidden text-right text-muted-foreground sm:table-cell">{when(s.time)}</TableCell>
                  <TableCell className="hidden w-8 text-right sm:table-cell"><ChevronRightIcon className="ml-auto size-4 text-muted-foreground" aria-hidden="true" /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
