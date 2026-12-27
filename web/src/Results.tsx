// What a check found: one headline, then every package that needs attention, worst first.
// The leading finding is visible on each row. Open a result to see its evidence and next steps.
// Packages with no known problem are folded into one row, because they need no action.
// Copy report gives plain text for a pull request or chat; the safer version is one click to copy.
// A package can go on to Compare releases, or to the Docker sandbox when that is ready.
import { useEffect, useMemo, useState } from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Spinner } from "@/components/ui/spinner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Segments } from "@/components/ui/segments";
import { shareQuery } from "./check/parse.ts";
import { DEMO, api } from "./api";
import type { Outcome } from "./Check";
import { DETAIL_LIMIT } from "./check/run.ts";
import { ago, type Result, type Verdict } from "./check/judge.ts";
import { Copy, SectionHeading, StatusLabel, plural, visible } from "./ui";

const ORDER: Verdict[] = ["BLOCK", "WARN", "INCONCLUSIVE", "ALLOW"];
const SHOWN = {
  BLOCK: { label: "Do not install", tone: "bad" }, WARN: { label: "Review", tone: "warn" },
  INCONCLUSIVE: { label: "Not checked", tone: "off" }, ALLOW: { label: "No known problem", tone: "ok" },
} as const;

const install = (r: Result, v: string) => (r.dep.eco === "npm" ? `npm install ${r.dep.name}@${v}` : `pip install ${r.dep.name}==${v}`);
const labelOf = (r: Result) => `${r.dep.name}${r.version ? ` ${r.version}` : ""}`;
const keyOf = (r: Result) => JSON.stringify([r.dep.eco, r.dep.name, r.dep.spec, r.version]);
const compareLink = (r: Result) => `#/compare?${new URLSearchParams({ eco: r.dep.eco, name: r.dep.name, to: r.version! })}`;

function headline(count: Record<Verdict, number>, total: number) {
  if (count.BLOCK) return `Do not install ${count.BLOCK} of ${plural(total, "package")}`;
  if (count.WARN) return `Review ${count.WARN} of ${plural(total, "package")}`;
  if (count.INCONCLUSIVE) return `${plural(count.INCONCLUSIVE, "package")} could not be checked`;
  return `No known problem in ${plural(total, "package")}`;
}

function report(title: string, outcome: Outcome) {
  const lines = outcome.results.filter((r) => r.verdict !== "ALLOW").map((r) =>
    `- ${labelOf(r)} (${r.dep.eco}): ${SHOWN[r.verdict].label}. ${r.findings.map((f) => f.title).join("; ")}${r.better ? `. Use ${r.better} instead` : ""}`);
  const query = DEMO ? shareQuery(outcome.results.map(r => r.dep)) : null;
  const link = query && `${location.origin}${location.pathname}#/?q=${encodeURIComponent(query)}`;
  return [`DecoyBox check: ${title}`, ...lines, ...(outcome.skipped.length ? [`Skipped ${plural(outcome.skipped.length, "entry", "entries")}`] : []), ...(link && link.length < 2000 ? [link] : [])].join("\n");
}

function Problem({ r, sandbox }: { r: Result; sandbox: boolean }) {
  const s = SHOWN[r.verdict];
  const [failed, setFailed] = useState("");
  const [sending, setSending] = useState(false);
  const send = () => {
    setSending(true);
    setFailed("");
    api.start({ name: r.dep.name, version: r.version! }).then(() => { location.hash = "#/sandbox"; }, (e: Error) => { setSending(false); setFailed(e.message); });
  };
  return (
    <AccordionItem value={keyOf(r)}>
      <AccordionTrigger className="gap-2 py-2.5">
        <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 @min-[680px]:grid-cols-[minmax(0,1fr)_8rem_minmax(0,1.4fr)]">
          <span className="min-w-0 wrap-anywhere">
            <span className="font-medium">{visible(r.dep.name)}</span>
            {(r.version || r.dep.spec) && <> <span className="ml-1 font-mono text-xs text-muted-foreground">{visible(r.version ?? r.dep.spec)}</span></>}
            <span className="block text-xs font-normal text-muted-foreground">{r.dep.eco === "PyPI" ? "Python" : "npm"}</span>
          </span>
          <span className="text-xs"><StatusLabel tone={s.tone}>{s.label}</StatusLabel></span>
          {r.findings[0] && <span className="col-span-full text-xs font-normal text-muted-foreground @min-[680px]:col-auto">{visible(r.findings[0].title)}</span>}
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
        {r.better && <div><span className="font-medium text-ok">Suggested version {visible(r.better)}</span>
          <p className="text-muted-foreground">It is over a week old with no malware report.{r.major && " Review the changes before upgrading to this new major version."}</p>
        </div>}
        <div className="flex flex-wrap gap-2">
          {r.better && <Copy text={install(r, r.better)} label="Copy install command" />}
          {!!r.time && r.verdict === "WARN" && <a className={`${buttonVariants({ variant: "secondary", size: "sm" })} no-underline!`} href={compareLink(r)}>See what changed</a>}
          {sandbox && r.dep.eco === "PyPI" && r.version && r.verdict !== "BLOCK" && <Button variant="secondary" size="sm" disabled={sending} onClick={send}>{sending ? <><Spinner />Starting…</> : "Test in sandbox"}</Button>}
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
  const categories = ORDER.filter(v => count[v]);
  const title = headline(count, results.length);
  const reportText = useMemo(() => report(title, outcome), [title, outcome]);
  const [filter, setFilter] = useState<"ALL" | Verdict>("ALL");
  const shown = filter === "ALL" ? results : results.filter(r => r.verdict === filter);
  const problems = shown.filter((r) => r.verdict !== "ALLOW").sort((a, b) => ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict));
  const clean = shown.filter((r) => r.verdict === "ALLOW");
  return (
    <section aria-label="Results" className="@container wrap-anywhere">
      <SectionHeading title={<span role="status"><StatusLabel tone={SHOWN[categories[0] ?? "INCONCLUSIVE"].tone}>{title}</StatusLabel></span>}
        action={<Copy text={reportText} label="Copy report" />} />
      {categories.length > 1 && <div className="mb-2.5">
        <Segments wrap compact label="Filter packages by result" value={filter} onChange={setFilter} options={[
          { value: "ALL", label: <>All <span className="text-muted-foreground">{results.length}</span></> },
          ...categories.map(v => ({
            value: v,
            label: <><StatusLabel tone={SHOWN[v].tone}>{v === "ALLOW" ? "No known issue" : SHOWN[v].label}</StatusLabel> <span className="text-muted-foreground">{count[v]}</span></>,
          })),
        ]} />
      </div>}
      <div className="border-t">
        <Accordion key={filter} multiple defaultValue={problems.length ? [keyOf(problems[0])] : ["clean"]}>
          {problems.map((r) => <Problem key={keyOf(r)} r={r} sandbox={sandbox} />)}
          {clean.length > 0 && (
            <AccordionItem value="clean">
              <AccordionTrigger className="items-center gap-3 py-3"><span className="flex flex-wrap items-center gap-3"><StatusLabel tone="ok">No known problem</StatusLabel>{plural(clean.length, "package")}</span></AccordionTrigger>
              <AccordionContent>
                <ul className="divide-y">
                  {clean.map((r) => (
                    <li key={keyOf(r)} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
                      <span className="font-medium">{visible(r.dep.name)}</span>
                      <span className="text-xs text-muted-foreground">{[r.version && visible(r.version), r.dep.eco].filter(Boolean).join(" · ")}</span>
                      {r.time != null && <span className="text-xs text-muted-foreground sm:ml-auto">Released {ago(Date.now() - r.time)}</span>}
                      {r.findings.length > 0 && <span className="w-full text-xs text-muted-foreground">{r.findings.map(f => visible(f.title)).join(" · ")}</span>}
                    </li>
                  ))}
                </ul>
              </AccordionContent>
            </AccordionItem>
          )}
        </Accordion>
        <p className="mt-4 text-xs text-muted-foreground">
          These results only cover reported issues. Unreported attacks can go undetected.
          {results.length > DETAIL_LIMIT && ` Names and release dates were checked for the first ${DETAIL_LIMIT} packages, malware reports for all.`}
          {skipped.length > 0 && ` Skipped ${plural(skipped.length, "entry", "entries")} that cannot be looked up: ${visible(skipped.slice(0, 3).join(", ").slice(0, 160))}${skipped.length > 3 ? " and more" : ""}.`}
        </p>
      </div>
    </section>
  );
}
