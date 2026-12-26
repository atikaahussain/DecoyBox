// What a check found: one headline, the wire, then every package that needs attention, worst first.
// Problem packages are open so the reason and the next step are visible without a click.
// Packages with no known problem are folded into one line, because they need no action.
// Copy report gives plain text for a pull request or chat; the safer version is one click to copy.
// When the Docker sandbox is ready, a Python package can be sent straight to it for a deeper test.
import { useEffect, useState } from "react";
import { DEMO, api } from "./api";
import { ago, type Result, type Verdict } from "./check/judge.ts";
import { DETAIL_LIMIT } from "./check/run.ts";
import type { Outcome } from "./Check";
import { Line } from "./Line";
import { WireGlyph } from "./Tripwire";
import { Copy, plural, visible } from "./ui";

const ORDER: Verdict[] = ["BLOCK", "WARN", "INCONCLUSIVE", "ALLOW"];
const SHOWN = {
  BLOCK: { label: "Do not install", tone: "red", wire: "snapped" },
  WARN: { label: "Look first", tone: "amber", wire: "disturbed" },
  INCONCLUSIVE: { label: "Not checked", tone: "gray", wire: "unset" },
  ALLOW: { label: "No known problem", tone: "green", wire: "intact" },
} as const;

const install = (r: Result, v: string) => (r.dep.eco === "npm" ? `npm install ${r.dep.name}@${v}` : `pip install ${r.dep.name}==${v}`);
const labelOf = (r: Result) => `${r.dep.name}${r.version ? ` ${r.version}` : ""}`;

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
    <details className="result" open>
      <summary>
        <WireGlyph state={s.wire} />
        <span className="result-name"><span className="ident">{visible(r.dep.name)}</span> <span className="dim">{r.version ? visible(r.version) : r.dep.spec}</span></span>
        <span className={`result-verdict tone-${s.tone}`}>{s.label}</span>
        <span className="result-eco">{r.dep.eco === "PyPI" ? "Python" : "npm"}</span>
      </summary>
      <ul className="findings">
        {r.findings.map((f) => (
          <li key={f.title} className={`finding level-${f.level}`}>
            <p>{visible(f.title)}</p>
            <p className="finding-detail">{visible(f.detail)}{f.link && <> <a href={f.link} target="_blank" rel="noreferrer">See the record</a></>}</p>
          </li>
        ))}
      </ul>
      {(r.better || (sandbox && r.dep.eco === "PyPI" && r.version)) && (
        <div className="result-next">
          {r.better && <><span>Use <b className="ident">{r.better}</b> instead. It is over a week old with no malware report{r.major && ", but it is a new major version, so read its changes first"}</span><Copy text={install(r, r.better)} label="Copy install command" /></>}
          {sandbox && r.dep.eco === "PyPI" && r.version && r.verdict !== "BLOCK" && <button type="button" className="btn btn-secondary btn-small" onClick={send}>Test in sandbox</button>}
          {failed && <span className="form-error" role="alert">{failed}</span>}
        </div>
      )}
    </details>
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
  const worst = ORDER.find((v) => count[v])!;
  return (
    <section className="panel results" aria-label="Results">
      <div className="panel-head">
        <h2 className={`results-title tone-${SHOWN[worst].tone}`}>{title}</h2>
        <Copy text={report(title, outcome)} label="Copy report" />
      </div>
      <Line cells={results.map((r) => ({ state: SHOWN[r.verdict].wire, name: `${labelOf(r)}: ${SHOWN[r.verdict].label}` }))} label={title} />
      {problems.map((r) => <Problem key={`${r.dep.eco}${r.dep.name}${r.dep.spec}${r.version}`} r={r} sandbox={sandbox} />)}
      {clean.length > 0 && (
        <details className="result" open={!problems.length && clean.length < 9}>
          <summary><WireGlyph state="intact" /><span className="result-name">{plural(clean.length, "package")} with no known problem</span></summary>
          <ul className="clean">
            {clean.map((r) => (
              <li key={`${r.dep.eco}${r.dep.name}${r.version}`}>
                <span className="ident">{visible(r.dep.name)}</span> <span className="dim">{r.version}</span>
                <span className="clean-note">{[r.time && `Released ${ago(Date.now() - r.time)}`, ...r.findings.map((f) => f.title)].filter(Boolean).join(", ")}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="footnote">
        No known problem is not proof of safety: an attack nobody has reported yet will not show here.
        {results.length > DETAIL_LIMIT && ` Names and release dates were checked for the first ${DETAIL_LIMIT} packages, malware reports for all.`}
        {skipped.length > 0 && ` Skipped ${plural(skipped.length, "entry", "entries")} that cannot be looked up: ${visible(skipped.slice(0, 3).join(", ").slice(0, 160))}${skipped.length > 3 ? " and more" : ""}.`}
      </p>
    </section>
  );
}
