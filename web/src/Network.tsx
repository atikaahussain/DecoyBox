// The network tab of a report: every request the package tried to send.
// A request that carried a fake credential is marked in red; HTTPS attempts show as refused.
// Open a request to see its headers and body, each shown as plain text only.
// Bodies longer than 20,000 characters are cut; the JSON download has the full data.
// Nothing here is a link, so a hostile address cannot be opened by accident.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import type { NetEvent, Scan } from "./api";
import { Notice } from "./states";
import { Copy, StatusLabel, clock, decoyName, plural, visible } from "./ui";

const BODY_LIMIT = 20000;

export function Network({ scan }: { scan: Scan }) {
  const [leaksOnly, setLeaksOnly] = useState(false);
  const events = (scan.events ?? []).map((event, index) => ({ event, index, taken: (scan.leaks ?? [])
    .filter(l => l.time === event.time && l.destination === event.url).map(l => decoyName(l.decoy)) }));
  const carrying = events.filter(e => e.taken.length);
  if (!scan.events) return <Notice plain title="Network activity unavailable" detail="This report has no recorded request log." />;
  if (!events.length) return <Notice plain title="No network requests recorded" detail="No connection attempts were captured by the proxy." />;
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground" role="status">
          {plural(leaksOnly ? carrying.length : events.length, "request")}{!leaksOnly && carrying.length > 0 && ` · ${carrying.length} carried credentials`}
        </p>
        {carrying.length > 0 && carrying.length < events.length && <Button variant="secondary" size="sm" aria-pressed={leaksOnly} onClick={() => setLeaksOnly(!leaksOnly)}>{leaksOnly ? "Show all requests" : "Show transmissions only"}</Button>}
      </div>
      <Accordion multiple>
        {(leaksOnly ? carrying : events).map(({ event: e, index: i, taken }) => {
          return (
            <AccordionItem key={i} value={i}>
              <AccordionTrigger className="gap-3">
                <span className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 lg:grid-cols-[6ch_minmax(0,1fr)_auto]">
                  <span className="font-mono text-xs text-muted-foreground">{visible(e.method)}</span>
                  <span className="wrap-anywhere">{visible(e.url)}</span>
                  <span className="col-span-full flex flex-wrap items-center gap-x-2 gap-y-1 text-xs lg:col-auto lg:justify-end">
                    {taken.length > 0 ? <StatusLabel tone="bad">Carried {taken.join(", ")}</StatusLabel> : e.method === "CONNECT" && <StatusLabel tone="off">HTTPS refused</StatusLabel>}
                    <span className="text-muted-foreground">{clock(e.time)}</span>
                  </span>
                </span>
              </AccordionTrigger>
              <AccordionContent><Request e={e} /></AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
    </>
  );
}

function Request({ e }: { e: NetEvent }) {
  return (
    <div className="space-y-3">
      <Table className="table-fixed">
        <TableBody>
          {Object.entries(e.headers).map(([k, v]) => <TableRow key={k}><TableCell className="w-1/3 wrap-anywhere whitespace-normal text-muted-foreground">{visible(k)}</TableCell><TableCell className="break-all whitespace-normal">{visible(String(v))}</TableCell></TableRow>)}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-medium">Body <span className="text-muted-foreground">{new TextEncoder().encode(e.body).length} bytes</span></h3>{e.body && <Copy text={e.body} label="Copy body" />}</div>
      {e.body && <pre className="max-h-96 overflow-auto rounded-lg bg-background p-3 text-xs break-all whitespace-pre-wrap">{visible(e.body.slice(0, BODY_LIMIT))}</pre>}
      {e.body.length > BODY_LIMIT && <p className="text-xs text-muted-foreground">Showing the first 20,000 characters. Download the JSON for the rest</p>}
    </div>
  );
}
