// Two evidence tabs of a report.
// Ledger: every planted fake credential, whether it was sent out or opened, and where it went.
// Older scans that did not record what was planted show only the credentials with evidence.
// Static: lines of code that matched a rule, by file and line, in plain words.
// Captured data is hostile, so it is only ever shown as text, never as HTML or links.
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Decoy, Scan } from "./api";
import { Notice } from "./states";
import { Tag, clock, decoyName, visible } from "./ui";

const RULES: Record<string, string> = {
  network: "Can connect to the internet",
  "env-access": "Reads environment variables",
  "secret-reference": "Names a place where credentials are kept",
  "dynamic-code": "Builds code while running",
};

export function Ledger({ scan }: { scan: Scan }) {
  const leaks = scan.leaks ?? [], reads = scan.reads ?? [];
  const known = new Map<string, Decoy>();
  for (const l of leaks) known.set(l.decoy_id, { id: l.decoy_id, name: l.decoy, kind: "env", location: "" });
  for (const r of reads) known.set(r.decoy_id, { id: r.decoy_id, name: r.decoy, kind: "file", location: r.path });
  const rank = (d: Decoy) => (leaks.some((l) => l.decoy_id === d.id) ? 0 : reads.some((r) => r.decoy_id === d.id) ? 1 : 2);
  const decoys = [...(scan.decoys ?? known.values())].sort((a, b) => rank(a) - rank(b));
  if (!decoys.length) return <Notice title="No fake credential was touched" detail="What was planted was not recorded for this older scan" />;
  const sent = (id: string) => leaks.filter((l) => l.decoy_id === id).map((l, i) => (
    <div key={i} className="break-words">{visible(l.destination)} <span className="text-muted-foreground">as {l.encoding}, {clock(l.time)}</span></div>
  ));
  return (
    <>
      <Table>
        <TableHeader><TableRow><TableHead>What happened</TableHead><TableHead>Credential</TableHead><TableHead className="hidden md:table-cell">Kept in</TableHead><TableHead className="hidden md:table-cell">Sent to</TableHead></TableRow></TableHeader>
        <TableBody>
          {decoys.map((d) => (
            <TableRow key={d.id}>
              <TableCell className="w-28 md:w-36">{rank(d) === 0 ? <Tag tone="bad">Sent out</Tag> : rank(d) === 1 ? <Tag tone="warn">File opened</Tag> : <span className="text-muted-foreground">Not touched</span>}</TableCell>
              <TableCell className="whitespace-normal"><span className="font-medium">{decoyName(d.name)}</span><div className="md:hidden">{sent(d.id)}</div></TableCell>
              <TableCell className="hidden text-muted-foreground md:table-cell">{!d.location ? "–" : d.kind === "env" ? "Environment variable" : `~/${d.location}`}</TableCell>
              <TableCell className="hidden whitespace-normal md:table-cell">{sent(d.id)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="mt-4 text-xs text-muted-foreground">Reading an environment variable cannot be seen; only sending its value is detected</p>
    </>
  );
}

export function Static({ scan }: { scan: Scan }) {
  const findings = [...(scan.static?.findings ?? [])].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  if (!findings.length) return <Notice title="No line of code matched a rule" detail="Code that hides what it does can evade these rules" />;
  return (
    <>
      <p className="mb-4 max-w-3xl text-muted-foreground">
        {scan.static!.flagged ? "Suspicious: one file can connect to the internet and also touches credentials or builds code while running" : "Not suspicious on its own: no file combines internet access with credentials or hidden code"}
      </p>
      <Table>
        <TableHeader><TableRow><TableHead>File</TableHead><TableHead className="text-right">Line</TableHead><TableHead>What it does</TableHead></TableRow></TableHeader>
        <TableBody>
          {findings.map((f, i) => (
            <TableRow key={i}><TableCell className="font-medium">{visible(f.file)}</TableCell><TableCell className="w-16 text-right text-muted-foreground">{f.line}</TableCell><TableCell>{RULES[f.rule] ?? visible(f.rule)}</TableCell></TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
