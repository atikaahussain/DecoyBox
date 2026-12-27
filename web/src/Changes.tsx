// The result of comparing two releases: things to look at first, then every changed file.
// Each finding shows the exact new lines behind it, so a person can judge them.
// Nothing found is worded carefully, because well-hidden code can get past a text search.
// Long lines and long files are cut for display; the counts always describe the whole file.
// Package code is hostile until proven otherwise, so it is only ever shown as plain text.
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button, buttonVariants } from "@/components/ui/button";
import { useState } from "react";
import type { Comparison, FileChange, Line } from "./check/compare.ts";
import type { Eco } from "./check/parse.ts";
import type { Pair } from "./check/releases.ts";
import { Copy, SectionHeading, StatusLabel, plural, visible } from "./ui";

const MOST_LINES = 200, MOST_FILES = 50, WIDEST = 300;

function Code({ lines, path }: { lines: Line[]; path?: boolean }) {
  return (
    <div className="max-h-96 overflow-auto border-l border-border bg-editor py-2 pl-3 font-mono text-xs">
      {lines.slice(0, MOST_LINES).map((l, i) => (
        <div key={i} className="flex gap-3">
          <span className="max-w-[45%] shrink-0 wrap-anywhere text-muted-foreground select-none">{path && visible(l.path)}{path && l.line > 0 && ":"}{l.line || ""}</span>
          <span className="min-w-0 break-all whitespace-pre-wrap">{visible(l.text.slice(0, WIDEST))}{l.text.length > WIDEST && " …"}</span>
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
  const [limit, setLimit] = useState(MOST_FILES);
  const link = `${location.origin}${location.pathname}#/compare?${new URLSearchParams({ eco, name, from: pair.from, to: pair.to })}`;
  return (
    <div className="@container my-6 space-y-6 wrap-anywhere motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-250">
      <section>
        <SectionHeading title={<span role="status"><StatusLabel tone={findings.length ? "warn" : "ok"}>
          {findings.length ? `${plural(findings.length, "finding")} to review` : "No new warning signs"}
        </StatusLabel></span>} action={<Copy text={link} label="Copy link" />}>
          <span className="font-mono text-xs">{visible(pair.from)} → {visible(pair.to)}</span>
          {!findings.length && <p className="mt-1 text-xs">A code comparison can still miss threats.</p>}
        </SectionHeading>
        {findings.length > 0 && (
          <div className="border-t">
            <Accordion multiple defaultValue={[findings[0].title]}>
              {findings.map((f) => (
                <AccordionItem key={f.title} value={f.title}>
                  <AccordionTrigger className="items-start gap-3 py-2.5">
                    <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <span>{visible(f.title)}</span>
                      {f.lines.length > 0 && <span className="text-xs font-normal text-muted-foreground">{plural(f.lines.length, "matching line")}</span>}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="space-y-2.5 pb-3">
                    <div className="max-w-3xl text-muted-foreground">{f.detail}</div>
                    {f.deps && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground">{f.deps.map(visible).join(" · ")}</span>
                        <a className={`${buttonVariants({ variant: "secondary", size: "sm" })} no-underline!`}
                          href={`#/?q=${encodeURIComponent(`${eco === "npm" ? "npm install" : "pip install"} ${f.deps.join(" ")}`)}`}>Check {f.deps.length === 1 ? "dependency" : "dependencies"}</a>
                      </div>
                    )}
                    {f.lines.length > 0 && <Code lines={f.lines} path />}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        )}
      </section>
      <section>
        <SectionHeading title={files.length ? `${plural(files.length, "file")} changed` : "The files are identical"} action={<span className="text-muted-foreground">{same} unchanged</span>} />
        {files.length > 0 && (
          <div className="border-t">
            <Accordion multiple>
              {files.slice(0, limit).map((f) => (
                <AccordionItem key={f.path} value={f.path} disabled={!f.added.length}>
                  <AccordionTrigger className="gap-3 aria-disabled:opacity-100 aria-disabled:**:data-[slot=accordion-trigger-icon]:invisible">
                    <span className="grid min-w-0 flex-1 gap-x-4 gap-y-1 @min-[480px]:grid-cols-[minmax(0,1fr)_auto]">
                      <span className="min-w-0 font-mono text-xs wrap-anywhere">{visible(f.path)}</span>
                      <span className="text-xs font-normal text-muted-foreground">{about(f)}</span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent><Code lines={f.added} /></AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
            {files.length > limit && <Button variant="secondary" className="mt-3" onClick={() => setLimit(n => n + MOST_FILES)}>Show {Math.min(MOST_FILES, files.length - limit)} more files</Button>}
          </div>
        )}
      </section>
    </div>
  );
}
