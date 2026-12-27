// Two evidence tabs of a report.
// Ledger: every planted fake credential, whether it was sent out or opened, and where it went.
// Older scans that did not record what was planted show only the credentials with evidence.
// Static: lines of code that matched a rule, by file and line, in plain words.
// Captured data is hostile, so it is only ever shown as text, never as HTML or links.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Decoy, Scan } from "./api";
import { Notice } from "./states";
import { StatusLabel, clock, decoyName, visible } from "./ui";

const RULES: Record<string, string> = {
  network: "Can connect to the internet",
  "env-access": "Reads environment variables",
  "secret-reference": "Names a place where credentials are kept",
  "dynamic-code": "Builds code while running",
};

export function Ledger({ scan }: { scan: Scan }) {
  const [showAll, setShowAll] = useState(false);
  const leaks = scan.leaks ?? [], reads = scan.reads ?? [];
  const known = new Map<string, Decoy>();
  for (const l of leaks) known.set(l.decoy_id, { id: l.decoy_id, name: l.decoy, kind: "env", location: "" });
  for (const r of reads) known.set(r.decoy_id, { id: r.decoy_id, name: r.decoy, kind: "file", location: r.path });
  const rank = (d: Decoy) => (leaks.some((l) => l.decoy_id === d.id) ? 0 : reads.some((r) => r.decoy_id === d.id) ? 1 : 2);
  for (const d of scan.decoys ?? []) known.set(d.id, d);
  const decoys = [...known.values()].sort((a, b) => rank(a) - rank(b));
  const touched = decoys.filter(d => rank(d) < 2);
  const shown = showAll || !touched.length ? decoys : touched;
  if (!decoys.length) return <Notice plain title="No credential records" detail="This scan has no recorded credential list or activity." />;
  const location = (d: Decoy) => !d.location ? "–" : d.kind === "env" ? "Environment variable" : `~/${visible(d.location)}`;
  const sent = (id: string) => leaks.filter((l) => l.decoy_id === id).map((l, i) => (
    <div key={i} className="wrap-anywhere">{visible(l.destination)} <span className="text-muted-foreground">as {l.encoding}, {clock(l.time)}</span></div>
  ));
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{touched.length} {scan.decoys?.length ? `of ${decoys.length} ` : ""}credentials affected</p>
        {touched.length > 0 && touched.length < decoys.length && <Button variant="secondary" size="sm" aria-pressed={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? "Show affected only" : "Show all credentials"}
        </Button>}
      </div>
      {shown.length > 0 && <Table className="max-lg:table-fixed">
        <TableHeader><TableRow><TableHead scope="col" className="max-lg:w-25">Result</TableHead><TableHead scope="col">Credential</TableHead><TableHead scope="col" className="hidden lg:table-cell">Location</TableHead><TableHead scope="col" className="hidden lg:table-cell">Destination</TableHead></TableRow></TableHeader>
        <TableBody>
          {shown.map((d) => (
            <TableRow key={d.id} className="[&>td]:py-2">
              <TableCell className="w-25 text-xs whitespace-normal lg:w-32 lg:text-sm">{rank(d) === 0 ? <StatusLabel tone="bad">Sent out</StatusLabel> : rank(d) === 1 ? <StatusLabel tone="warn">File opened</StatusLabel> : <span className="text-muted-foreground">Untouched</span>}</TableCell>
              <TableCell className="wrap-anywhere whitespace-normal"><span className="font-medium">{decoyName(d.name)}</span><div className="text-xs text-muted-foreground lg:hidden">{d.location && location(d)}{sent(d.id)}</div></TableCell>
              <TableCell className="hidden wrap-anywhere whitespace-normal text-muted-foreground lg:table-cell">{location(d)}</TableCell>
              <TableCell className="hidden whitespace-normal lg:table-cell">{sent(d.id)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>}
    </>
  );
}

export function Static({ scan }: { scan: Scan }) {
  const findings = [...(scan.static?.findings ?? [])].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  if (!findings.length) return <Notice plain title="No code matched a detection rule" detail="Obfuscated code can evade these rules." />;
  return (
    <>
      <p className="mb-4 max-w-3xl text-muted-foreground">
        {scan.static!.flagged ? "Suspicious: one file can connect to the internet and also touches credentials or builds code while running" : "Not suspicious on its own: no file combines internet access with credentials or hidden code"}
      </p>
      <Table className="table-fixed">
        <TableHeader><TableRow><TableHead className="w-2/5">File</TableHead><TableHead className="w-16 text-right">Line</TableHead><TableHead>What it does</TableHead></TableRow></TableHeader>
        <TableBody>
          {findings.map((f, i) => (
            <TableRow key={i}><TableCell className="font-mono text-xs wrap-anywhere whitespace-normal">{visible(f.file)}</TableCell><TableCell className="w-16 text-right text-muted-foreground">{f.line}</TableCell><TableCell className="whitespace-normal">{RULES[f.rule] ?? visible(f.rule)}</TableCell></TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
