// Search and sort the scan history. The URL preserves the view when opening a report.
// Verdict filters and the search box (press /) narrow the rows instantly, without a server call.
// Each row shows the verdict, package, what was seen, how long it took and when it ran.
// Pointing at a row starts loading its report, so opening it feels instant.
import { useEffect, useRef } from "react";
import { SearchIcon } from "lucide-react";
import { Keycap } from "@/components/Shortcuts";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Segments } from "@/components/ui/segments";
import type { ScanSummary, Verdict } from "./api";
import { loadScan } from "./Report";
import { Notice, Retry } from "./states";
import { VERDICT, VERDICT_ORDER, INK, StatusLabel, packageName, plural, scanEvidence, secs, visible, when } from "./ui";

type Filter = "ALL" | Verdict;

// Restore the originating row on return, after the history has loaded.
let returnTo: { id: number; search: string } | null = null;

export function ScanTable({ scans, loadError, onRetry, params, onQueryChange }: {
  scans: ScanSummary[] | null;
  loadError: string;
  onRetry: () => void;
  params: URLSearchParams;
  onQueryChange: (next: URLSearchParams) => void;
}) {
  const query = params.get("q") ?? "";
  const filter: Filter = VERDICT_ORDER.find(v => v === params.get("verdict")) ?? "ALL";
  const oldest = params.get("sort") === "oldest";
  const search = params.toString();
  const box = useRef<HTMLInputElement>(null);

  function update(changes: Partial<Record<"q" | "verdict" | "sort", string>>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    onQueryChange(next);
  }

  function clearFilters() {
    update({ q: "", verdict: "" });
    box.current?.focus();
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.key !== "/" || !box.current || (e.target as HTMLElement).closest("input, textarea, select, [role=dialog]")) return;
      e.preventDefault();
      box.current.focus();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!scans || !returnTo) return;
    const target = returnTo;
    returnTo = null;
    if (target.search !== search) return;
    const link = document.getElementById(`scan-link-${target.id}`);
    link?.focus({ preventScroll: true });
    link?.scrollIntoView({ block: "nearest" });
  }, [scans, search]);

  if (loadError) return <Notice plain tone="error" title="The scan history could not load" detail={loadError} action={<Retry onClick={onRetry} />} />;
  if (!scans) return <Skeleton className="h-80" role="status" aria-label="Loading scans" />;
  if (!scans.length) return <Notice plain title="No scans yet" detail="Start a scan or run a test sample to see a detection." />;

  const count = (f: Filter) => (f === "ALL" ? scans.length : scans.filter((s) => s.verdict === f).length);
  const filters: Filter[] = ["ALL", ...VERDICT_ORDER.filter(v => count(v) || v === filter)];
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = scans.filter(s => {
    if (filter !== "ALL" && s.verdict !== filter) return false;
    const indexed = `${s.name ?? ""} ${s.version ?? ""} ${s.package} ${VERDICT[s.verdict]?.label} #${s.id}`.toLowerCase();
    return terms.every(term => term.startsWith("#") ? term === `#${s.id}` : indexed.includes(term));
  });
  found.sort((a, b) => oldest ? a.time - b.time || a.id - b.id : b.time - a.time || b.id - a.id);
  const direction = oldest ? "ascending" : "descending";
  return (
    <section aria-label="Scan history" className="@container">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Segments wrap label="Filter by result" value={filter} onChange={value => update({ verdict: value === "ALL" ? "" : value })} options={filters.map(f => ({
          value: f,
          label: <>
            {f !== "ALL" && <span aria-hidden className={`size-2 shrink-0 rounded-full bg-current max-[370px]:hidden ${INK[VERDICT[f].tone]}`} />}
            {f === "ALL" ? "All" : VERDICT[f].label}
            <span className="text-muted-foreground">{count(f)}</span>
          </>,
        }))} />
        <div className="flex w-full flex-wrap items-center gap-2 @min-[840px]:w-auto">
          <InputGroup className="min-w-44 flex-1 @min-[840px]:w-54">
            <InputGroupAddon><SearchIcon /></InputGroupAddon>
            <InputGroupInput ref={box} type="search" value={query} placeholder="Package or #ID" aria-label="Search scans" spellCheck={false}
              onChange={e => update({ q: e.target.value })} onKeyDown={e => { if (e.key === "Escape") update({ q: "" }); }} />
            {!query && <InputGroupAddon align="inline-end" className="hidden pointer-fine:flex"><Keycap>/</Keycap></InputGroupAddon>}
          </InputGroup>
          <NativeSelect aria-label="Sort scans by date" className="ml-auto @max-[400px]:w-full"
            value={oldest ? "oldest" : "newest"} onChange={e => update({ sort: e.target.value === "oldest" ? "oldest" : "" })}>
            <NativeSelectOption value="newest">Newest first</NativeSelectOption>
            <NativeSelectOption value="oldest">Oldest first</NativeSelectOption>
          </NativeSelect>
        </div>
      </div>
      <div className="mb-1 flex min-h-8 flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span role="status">{found.length === scans.length ? plural(scans.length, "scan") : `${found.length} of ${plural(scans.length, "scan")}`}</span>
        {(query || filter !== "ALL") && <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>}
      </div>
      {!found.length ? <div className="border-t"><Notice plain title="No scans match" detail="Try a different search or clear the filters." /></div> : (
        <Table className="table-fixed @max-[620px]:block">
          <TableHeader className="@max-[620px]:sr-only">
            <TableRow>
              <TableHead scope="col" className="w-[30%]">Package</TableHead>
              <TableHead scope="col" className="w-29">Verdict</TableHead>
              <TableHead scope="col">Evidence</TableHead>
              <TableHead scope="col" aria-sort={direction} className="w-30 text-right">Scanned</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="@max-[620px]:block @max-[620px]:border-t">
            {found.map(s => {
              const url = `#/scan/${s.id}${search ? "?" + search : ""}`;
              const verdict = VERDICT[s.verdict] ?? VERDICT.ERROR;
              return (
                <TableRow key={s.id} className="group/scan cursor-pointer [&>td]:py-2 @max-[620px]:grid @max-[620px]:grid-cols-[minmax(0,1fr)_auto] @max-[620px]:py-2.5 @max-[620px]:hover:bg-muted/60 @max-[620px]:[&>td]:h-auto @max-[620px]:[&>td]:bg-transparent! @max-[620px]:[&>td]:px-3 @max-[620px]:[&>td]:py-0.5" onClick={e => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                  const link = (e.target as HTMLElement).closest("a");
                  if (!link && window.getSelection()?.toString()) return;
                  returnTo = { id: s.id, search };
                  if (!link) location.hash = url;
                }}>
                  <TableCell className="min-w-0 whitespace-normal">
                    <a id={`scan-link-${s.id}`} className="font-medium wrap-anywhere group-hover/scan:text-primary hover:underline" href={url}
                      onPointerEnter={() => { loadScan(s.id).catch(() => {}); }}
                      onFocus={() => { loadScan(s.id).catch(() => {}); }}>{packageName(s.name ?? s.package)}</a>
                    <div className="mt-0.5 text-xs text-muted-foreground wrap-anywhere">
                      {[s.name && s.version && visible(s.version), s.source === "sample" && "Sample", "#" + s.id].filter(Boolean).join(" · ")}
                    </div>
                  </TableCell>
                  <TableCell className="px-1 text-xs whitespace-nowrap @min-[620px]:text-sm"><StatusLabel tone={verdict.tone}>{verdict.label}</StatusLabel></TableCell>
                  <TableCell className="col-span-full text-xs wrap-anywhere whitespace-normal text-muted-foreground">
                    {scanEvidence(s)}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground @max-[620px]:col-span-full @min-[620px]:text-right">
                    <span>{when(s.time)}</span>
                    {s.seconds != null && <span className="@max-[620px]:before:content-['·'] @max-[620px]:before:mx-1.5 @min-[620px]:mt-0.5 @min-[620px]:block">{secs(s.seconds)}</span>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
