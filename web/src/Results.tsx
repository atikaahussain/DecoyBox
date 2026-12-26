// What a check found: one headline, then every package that needs attention, worst first.
// Problem packages are open so the reason and the next step are visible without a click.
// Packages with no known problem are folded into one row, because they need no action.
// Copy report gives plain text for a pull request or chat; the safer version is one click to copy.
// A package can go on to Compare releases, or to the Docker sandbox when that is ready.
import { useEffect, useState } from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DEMO, api } from "./api";
import type { Outcome } from "./Check";
import { ago, type Result, type Verdict } from "./check/judge.ts";
import { DETAIL_LIMIT } from "./check/run.ts";
import { Copy, Tag, ToneIcon, plural, visible } from "./ui";

const ORDER: Verdict[] = ["BLOCK", "WARN", "INCONCLUSIVE", "ALLOW"];
const SHOWN = {
  BLOCK: { label: "Do not install", tone: "bad" }, WARN: { label: "Look first", tone: "warn" },
  INCONCLUSIVE: { label: "Not checked", tone: "off" }, ALLOW: { label: "No known problem", tone: "ok" },
} as const;

const install = (r: Result, v: string) => (r.dep.eco === "npm" ? `npm install ${r.dep.name}@${v}` : `pip install ${r.dep.name}==${v}`);
const labelOf = (r: Result) => `${r.dep.name}${r.version ? ` ${r.version}` : ""}`;
const keyOf = (r: Result) => `${r.dep.eco}${r.dep.name}${r.dep.spec}${r.version}`;
const compareLink = (r: Result) => `#/compare?${new URLSearchParams({ eco: r.dep.eco, name: r.dep.name, to: r.version! })}`;

function headline(count: Record<Verdict, number>, total: number) {
  if (count.BLOCK) return `Do not install ${count.BLOCK} of ${plural(total, "package")}`;
  if (count.WARN) return `Look at ${count.WARN} of ${plural(total, "package")} first`;
  if (count.INCONCLUSIVE) return `${plural(count.INCONCLUSIVE, "package")} could not be checked`;
  return `No known problem in ${plural(total, "package")}`;
}

function report(title: string, outcome: Outcome) {
  const lines = outcome.results.filter((r) => r.verdict !== "ALLOW").map((r) =>
    `- ${labelOf(r)} (${r.dep.eco}): ${SHOWN[r.verdict].label}. ${r.findings.map((f) => f.title).join("; ")}${r.better ? `. Use ${r.better} instead` : ""}`);
  const link = `${location.origin}${location.pathname}#/?q=${encodeURIComponent(outcome.text)}`;
  return [`DecoyBox check: ${title}`, ...lines, ...(DEMO && link.length < 2000 ? [link] : [])].join("\n");
}

function Problem({ r, sandbox }: { r: Result; sandbox: boolean }) {
  const s = SHOWN[r.verdict];
  const [failed, setFailed] = useState("");
  const send = () => api.start({ name: r.dep.name, version: r.version! }).then(() => { location.hash = "#/sandbox"; }, (e: Error) => setFailed(e.message));
  return (
    <AccordionItem value={keyOf(r)}>
      <AccordionTrigger className="items-center gap-3 py-3">
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          <Tag tone={s.tone}>{s.label}</Tag>
          <span className="min-w-0 break-all">{visible(r.dep.name)} <span className="text-muted-foreground">{visible(r.version ?? r.dep.spec)}</span></span>
          <span className="ml-auto text-xs font-normal text-muted-foreground">{r.dep.eco === "PyPI" ? "Python" : "npm"}</span>
        </span>
      </AccordionTrigger>
      <AccordionContent className="space-y-3 pb-4">
        <ul className="space-y-3">
          {r.findings.map((f) => (
            <li key={f.title}>
              <div className="font-medium">{visible(f.title)}</div>
              <div className="max-w-3xl text-muted-foreground">{visible(f.detail)}{f.link && <>. <a href={f.link} target="_blank" rel="noreferrer">See the record</a></>}</div>
            </li>
          ))}
        </ul>
        {r.better && <div>Use <b className="font-semibold">{r.better}</b> instead. It is over a week old with no malware report{r.major && ", but it is a new major version, so read its changes first"}</div>}
        <div className="flex flex-wrap gap-2">
          {r.better && <Copy text={install(r, r.better)} label="Copy install command" />}
          {r.time && r.verdict === "WARN" && <a className={`${buttonVariants({ variant: "secondary", size: "sm" })} no-underline!`} href={compareLink(r)}>See what changed</a>}
          {sandbox && r.dep.eco === "PyPI" && r.version && r.verdict !== "BLOCK" && <Button variant="secondary" size="sm" onClick={send}>Test in sandbox</Button>}
        </div>
        {failed && <div className="text-warn" role="alert">{failed}</div>}
      </AccordionContent>
    </AccordionItem>
  );
}

export function Results({ outcome }: { outcome: Outcome }) {
  const { results, skipped } = outcome;
  const [sandbox, setSandbox] = useState(false);
  useEffect(() => { if (!DEMO) api.status().then((s) => setSandbox(s.sandbox), () => {}); }, []);
  const count = { BLOCK: 0, WARN: 0, INCONCLUSIVE: 0, ALLOW: 0 };
  results.forEach((r) => { count[r.verdict] += 1; });
  const title = headline(count, results.length);
  const problems = results.filter((r) => r.verdict !== "ALLOW").sort((a, b) => ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict));
  const clean = results.filter((r) => r.verdict === "ALLOW");
  const worst = SHOWN[ORDER.find((v) => count[v])!];
  return (
    <Card aria-label="Results">
      <CardHeader>
        <CardTitle className="flex items-center gap-3 text-2xl font-semibold tracking-tight"><ToneIcon tone={worst.tone} className="size-7" />{title}</CardTitle>
        <CardDescription>{ORDER.filter((v) => count[v]).map((v) => `${count[v]} ${SHOWN[v].label.toLowerCase()}`).join(", ")}</CardDescription>
        <CardAction className="max-sm:hidden"><Copy text={report(title, outcome)} label="Copy report" /></CardAction>
      </CardHeader>
      <CardContent>
        <Accordion multiple defaultValue={problems.length ? problems.map(keyOf) : ["clean"]}>
          {problems.map((r) => <Problem key={keyOf(r)} r={r} sandbox={sandbox} />)}
          {clean.length > 0 && (
            <AccordionItem value="clean">
              <AccordionTrigger className="items-center gap-3 py-3"><span className="flex items-center gap-3"><Tag tone="ok">No known problem</Tag>{plural(clean.length, "package")}</span></AccordionTrigger>
              <AccordionContent>
                <ul className="space-y-1.5">
                  {clean.map((r) => (
                    <li key={keyOf(r)} className="flex flex-wrap gap-x-3">
                      <span className="font-medium">{visible(r.dep.name)}</span><span className="text-muted-foreground">{r.version}</span>
                      <span className="text-muted-foreground sm:ml-auto">{[r.time && `Released ${ago(Date.now() - r.time)}`, ...r.findings.map((f) => f.title)].filter(Boolean).join(", ")}</span>
                    </li>
                  ))}
                </ul>
              </AccordionContent>
            </AccordionItem>
          )}
        </Accordion>
        <p className="mt-4 text-xs text-muted-foreground">
          No known problem is not proof of safety: an attack nobody has reported yet will not show here.
          {results.length > DETAIL_LIMIT && ` Names and release dates were checked for the first ${DETAIL_LIMIT} packages, malware reports for all.`}
          {skipped.length > 0 && ` Skipped ${plural(skipped.length, "entry", "entries")} that cannot be looked up: ${visible(skipped.slice(0, 3).join(", ").slice(0, 160))}${skipped.length > 3 ? " and more" : ""}.`}
        </p>
      </CardContent>
    </Card>
  );
}
