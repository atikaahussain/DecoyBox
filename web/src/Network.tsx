// The network tab of a report: every request the package tried to send.
// A request that carried a fake credential is marked in red; HTTPS attempts show as refused.
// Open a request to see its headers and body, each shown as plain text only.
// Bodies longer than 20,000 characters are cut; the JSON download has the full data.
// Nothing here is a link, so a hostile address cannot be opened by accident.
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import type { NetEvent, Scan } from "./api";
import { Notice } from "./states";
import { Copy, Tag, clock, decoyName, visible } from "./ui";

const BODY_LIMIT = 20000;

export function Network({ scan }: { scan: Scan }) {
  const events = scan.events ?? [];
  if (!events.length) return <Notice title="No network requests" detail="The package did not try to connect through the proxy" />;
  return (
    <Accordion multiple>
      {events.map((e, i) => {
        const taken = (scan.leaks ?? []).filter((l) => l.time === e.time && l.destination === e.url).map((l) => decoyName(l.decoy));
        return (
          <AccordionItem key={i} value={i}>
            <AccordionTrigger className="gap-3">
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-muted-foreground">{clock(e.time)}</span>
                <span>{visible(e.method)}</span>
                <span className="min-w-0 break-all">{visible(e.url)}</span>
                {taken.length > 0 ? <Tag tone="bad">Carried {taken.join(", ")}</Tag> : e.method === "CONNECT" && <Tag tone="off">HTTPS, refused</Tag>}
              </span>
            </AccordionTrigger>
            <AccordionContent><Request e={e} /></AccordionContent>
          </AccordionItem>
        );
      })}
    </Accordion>
  );
}

function Request({ e }: { e: NetEvent }) {
  return (
    <div className="space-y-3">
      <Table>
        <TableBody>
          {Object.entries(e.headers).map(([k, v]) => <TableRow key={k}><TableCell className="w-48 text-muted-foreground">{visible(k)}</TableCell><TableCell className="break-all whitespace-normal">{visible(String(v))}</TableCell></TableRow>)}
        </TableBody>
      </Table>
      <div className="flex items-center justify-between"><h3 className="font-medium">Body <span className="text-muted-foreground">{e.body.length} bytes</span></h3>{e.body && <Copy text={e.body} label="Copy body" />}</div>
      {e.body && <pre className="max-h-96 overflow-auto rounded-lg bg-background p-3 text-xs break-all whitespace-pre-wrap">{visible(e.body.slice(0, BODY_LIMIT))}</pre>}
      {e.body.length > BODY_LIMIT && <p className="text-xs text-muted-foreground">Showing the first 20,000 characters. Download the JSON for the rest</p>}
    </div>
  );
}
