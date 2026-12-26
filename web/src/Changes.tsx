// The result of comparing two releases: things to look at first, then every changed file.
// Each finding shows the exact new lines behind it, so a person can judge them.
// Nothing found is worded carefully, because well-hidden code can get past a text search.
// Long lines and long files are cut for display; the counts always describe the whole file.
// Package code is hostile until proven otherwise, so it is only ever shown as plain text.
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Comparison, FileChange, Line } from "./check/compare.ts";
import type { Eco } from "./check/parse.ts";
import type { Pair } from "./check/releases.ts";
import { Copy, ToneIcon, plural, visible } from "./ui";

const MOST_LINES = 200, MOST_FILES = 100, WIDEST = 300;

function Code({ lines, path }: { lines: Line[]; path?: boolean }) {
  return (
    <div className="max-h-96 overflow-auto rounded-lg bg-background p-3 text-xs">
      {lines.slice(0, MOST_LINES).map((l, i) => (
        <div key={i} className="flex gap-3">
          <span className="shrink-0 text-muted-foreground select-none">{path && visible(l.path)}{path && l.line > 0 && ":"}{l.line || ""}</span>
          <span className="break-all whitespace-pre-wrap">{visible(l.text.slice(0, WIDEST))}{l.text.length > WIDEST && " …"}</span>
        </div>
      ))}
      {lines.length > MOST_LINES && <div className="pt-2 text-muted-foreground">{lines.length - MOST_LINES} more lines not shown</div>}
    </div>
  );
}

function about(f: FileChange) {
  if (f.status === "removed") return "Removed";
  if (f.binary) return f.status === "added" ? "New, not readable" : "Changed, not readable";
  const lines = f.added.length ? plural(f.added.length, "new line") : "Only lines removed";
  return f.status === "added" ? `New file, ${lines}` : lines;
}

export function Changes({ result, eco, name, pair }: { result: Comparison; eco: Eco; name: string; pair: Pair }) {
  const { findings, files, same } = result;
  const link = `${location.origin}${location.pathname}#/compare?${new URLSearchParams({ eco, name, from: pair.from, to: pair.to })}`;
  return (
    <div className="space-y-4" aria-live="polite">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
            <ToneIcon tone={findings.length ? "warn" : "ok"} className="size-7" />
            {findings.length ? `${plural(findings.length, "thing")} to look at in ${pair.to}` : `Nothing stands out in ${pair.to}`}
          </CardTitle>
          <CardDescription>
            {findings.length ? "These are new since " : "No new reach for credentials, the internet or hidden code since "}{pair.from}. {findings.length ? "They can be harmless, so read the lines before deciding" : "Well-hidden code can still get past this"}
          </CardDescription>
          <CardAction className="max-sm:hidden"><Copy text={link} label="Copy link" /></CardAction>
        </CardHeader>
        {findings.length > 0 && (
          <CardContent>
            <Accordion multiple defaultValue={[findings[0].title]}>
              {findings.map((f) => (
                <AccordionItem key={f.title} value={f.title}>
                  <AccordionTrigger className="items-center gap-3 py-3"><span>{f.title}</span></AccordionTrigger>
                  <AccordionContent className="space-y-3 pb-4">
                    <div className="max-w-3xl text-muted-foreground">{f.detail}</div>
                    {f.deps && (
                      <div className="flex flex-wrap items-center gap-2">
                        {f.deps.map((d) => <Badge key={d} variant="secondary">{visible(d)}</Badge>)}
                        <a className={`${buttonVariants({ variant: "secondary", size: "sm" })} no-underline!`}
                          href={`#/?q=${encodeURIComponent(`${eco === "npm" ? "npm install" : "pip install"} ${f.deps.join(" ")}`)}`}>Check {f.deps.length === 1 ? "it" : "them"}</a>
                      </div>
                    )}
                    {f.lines.length > 0 && <Code lines={f.lines} path />}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </CardContent>
        )}
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{files.length ? `${plural(files.length, "file")} changed` : "The files are identical"}</CardTitle>
          <CardDescription>{plural(same, "file")} stayed the same</CardDescription>
        </CardHeader>
        {files.length > 0 && (
          <CardContent>
            <Accordion multiple>
              {files.slice(0, MOST_FILES).map((f) => (
                <AccordionItem key={f.path} value={f.path} disabled={!f.added.length}>
                  <AccordionTrigger className="gap-3 aria-disabled:opacity-100 aria-disabled:**:data-[slot=accordion-trigger-icon]:invisible">
                    <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-4"><span className="min-w-0 break-all">{visible(f.path)}</span><span className="font-normal text-muted-foreground">{about(f)}</span></span>
                  </AccordionTrigger>
                  <AccordionContent><Code lines={f.added} /></AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
            {files.length > MOST_FILES && <p className="mt-3 text-muted-foreground">{files.length - MOST_FILES} more files not listed. All of them were searched</p>}
          </CardContent>
        )}
      </Card>
    </div>
  );
}
