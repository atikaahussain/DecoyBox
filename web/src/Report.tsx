// One scan's full report page: header, verdict, evidence sections and known limits.
// Reports are fetched once and kept in memory, since a stored scan never changes.
// The first time a report opens, its package name and verdict decrypt into place.
// Exposure shows one tick per planted decoy: red if sent out, amber if only opened.
// Limits lists what a sandbox run cannot see, so the verdict is never oversold.
import { useEffect, useState } from "react";
import { DEMO, api, type Scan } from "./api";
import { Decrypt } from "./motion";
import { Icon, Stamp, VERDICT, VerdictMark, secs, visible } from "./ui";
import { Ledger, Static } from "./Evidence";
import { Tripwire, wireFor } from "./Tripwire";
import { Disclosure, Network } from "./Network";
import { Notice } from "./states";

const STAGE_NAMES: Record<string, string> = { download: "download", static: "static scan", sandbox: "sandbox run", detect: "detection" };

const loaded = new Map<number, Scan>();
const opened = new Set<number>();
const pending = new Map<number, Promise<Scan>>();

export function loadScan(id: number) {
  if (!pending.has(id)) {
    pending.set(id, api.scan(id).then((s) => { loaded.set(id, s); return s; },
      (e) => { pending.delete(id); throw e; }));
  }
  return pending.get(id)!;
}

export function Report({ id }: { id: number }) {
  const [scan, setScan] = useState<Scan | null>(() => loaded.get(id) ?? null);
  const [fresh] = useState(() => !opened.has(id));
  useEffect(() => { if (scan) opened.add(id); }, [scan, id]);
  const [error, setError] = useState("");

  useEffect(() => {
    setError("");
    loadScan(id).then(setScan, (e: Error) => setError(e.message));
  }, [id]);

  const crumbs = (
    <nav className="crumbs" aria-label="Back to history">
      <a className="back" href="#/scans"><Icon path="M10 4l-4 4 4 4" size={16} />Scans</a>
      <span className="case-tag">Case {String(id).padStart(3, "0")}</span>
    </nav>
  );
  if (error) {
    return <>{crumbs}<section className="panel"><Notice tone="error" title={`Scan ${id} could not open`} detail={error}
      action={<a className="btn btn-secondary btn-small" href="#/scans">All scans</a>} /></section></>;
  }
  if (!scan) return crumbs;

  const v = VERDICT[scan.verdict] ?? VERDICT.ERROR;
  const yes = (b?: boolean) => (b ? "Yes" : <span className="tone-amber">No</span>);

  return (
    <div className="report">
      {crumbs}
      <header className="report-head">
        <div>
          <h1 className="ident pkg">
            <Decrypt text={visible(scan.name ?? scan.package)} animate={fresh} />{" "}
            {scan.version && <span className="dim">{visible(scan.version)}</span>}
          </h1>
          <dl className="meta">
            <div><dt>Scanned</dt><dd><Stamp t={scan.time} /></dd></div>
            <div><dt>Duration</dt><dd>{secs(scan.seconds)}</dd></div>
            <div><dt>Source</dt><dd>{scan.source === "sample" ? "Built-in sample" : scan.source === "pypi" ? "PyPI" : scan.source === "file" ? "Local file" : "Not recorded"}</dd></div>
            {scan.status && <div><dt>Installed</dt><dd>{yes(scan.status.installed)}</dd></div>}
            {scan.status && <div><dt>Imported</dt><dd>{yes(scan.status.imported)}</dd></div>}
            <div><dt>File</dt><dd className="ident">{visible(scan.package)}</dd></div>
          </dl>
        </div>
        <a className="btn btn-secondary" download={`decoybox-scan-${scan.id}.json`}
          href={DEMO ? `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(scan, null, 2))}` : `/api/scans/${scan.id}/download`}>
          Download JSON
        </a>
      </header>

      <section className={`verdict verdict-${v.tone}`} aria-label="Verdict">
        <div className="verdict-head">
          <VerdictMark verdict={scan.verdict} size={28} decrypt={fresh} />
          <p>{v.meaning}</p>
        </div>
        {scan.verdict !== "ERROR" && <Tripwire state={wireFor(scan.verdict)} />}
        {scan.verdict === "ERROR" ? (
          <>
            <p className="verdict-detail">{scan.error}</p>
            {scan.failed_stage && <p className="footnote">Stopped during the {STAGE_NAMES[scan.failed_stage] ?? scan.failed_stage} stage</p>}
          </>
        ) : scan.reasons ? (
          <>
            <ul className="reasons">
              {scan.reasons.map((r, i) => <li key={i} className={`reason level-${r.level}`}>{r.text}</li>)}
            </ul>
            {scan.decoys && <Exposure scan={scan} />}
          </>
        ) : (
          <p className="dim">The reasons behind this verdict were not recorded for this older scan</p>
        )}
      </section>

      {scan.verdict !== "ERROR" && (
        <>
          <Ledger scan={scan} />
          <Network scan={scan} />
          <Static scan={scan} />
          {scan.status?.errors && (
            <section className="section">
              <Disclosure summary={<span className="disclosure-title">Sandbox output (install and import errors)</span>}>
                <pre className="code">{visible(scan.status.errors)}</pre>
              </Disclosure>
            </section>
          )}
        </>
      )}
      <Limits wait={scan.wait} />
    </div>
  );
}

function Exposure({ scan }: { scan: Scan }) {
  const sent = new Set((scan.leaks ?? []).map((l) => l.decoy_id));
  const opened = new Set((scan.reads ?? []).map((r) => r.decoy_id));
  const decoys = scan.decoys ?? [];
  const touched = decoys.filter((d) => sent.has(d.id) || opened.has(d.id)).length;
  return (
    <div className="exposure">
      <span className="ticks ticks-large" role="img" aria-label={`${touched} of ${decoys.length} decoys touched`}>
        {decoys.map((d) => <i key={d.id} className={sent.has(d.id) ? "on" : opened.has(d.id) ? "on-amber" : ""} />)}
      </span>
      <span className="note">{touched} of {decoys.length} decoys touched</span>
    </div>
  );
}

function Limits({ wait }: { wait?: number }) {
  return (
    <section className="section limits">
      <h2>What this run could not see</h2>
      <ul>
        <li>HTTPS connections are refused and only their destination is logged. Their contents are not decrypted</li>
        <li>Only traffic sent through the HTTP proxy is captured. Raw sockets and DNS lookups are not</li>
        <li>Reading an environment variable is not observable, only sending its value</li>
        <li>Dependencies are not installed, and only import is exercised, not the package's functions</li>
        <li>Secrets that are reversed, encrypted, compressed or split, and code that waits for a date or detects the sandbox, can go unnoticed</li>
        <li>Behaviour was observed for {wait ?? 10} seconds after import</li>
      </ul>
    </section>
  );
}
