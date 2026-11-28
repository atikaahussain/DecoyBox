// The Scans page: every stored scan in one table, newest first.
// Verdict filters and the top-bar search narrow the rows instantly, without a server call.
// Each row shows the verdict, package, version, a short evidence summary, duration and time.
// Pointing at a row starts loading its report, so opening it feels instant.
// short() formats a time as hh:mm for today or as a date for older scans.
import { useState } from "react";
import type { Job, ScanSummary, Verdict } from "./api";
import { Stamp, VERDICT, VerdictMark, secs, visible } from "./ui";
import { useSlider } from "./motion";
import { loadScan } from "./Report";

const FILTERS: ("ALL" | Verdict)[] = ["ALL", "BLOCK", "WARN", "ALLOW", "INCONCLUSIVE", "ERROR"];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const timeOnly = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

const dayOnly = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

export const short = (t: number) => {
  const d = new Date(t * 1000);
  return d.toDateString() === new Date().toDateString() ? timeOnly.format(d) : dayOnly.format(d);
};

function evidence(s: ScanSummary) {
  if (s.verdict === "ERROR") return <span className="dim">{s.error ?? "Analysis failed"}</span>;
  const parts: [string, string][] = [];
  if (s.leaks) parts.push([`${plural(s.leaks, "decoy")} sent out`, "tone-red"]);
  if (s.reads) parts.push([`${plural(s.reads, "decoy file")} opened`, "tone-amber"]);
  if (s.requests) parts.push([plural(s.requests, "request"), ""]);
  if (s.static_flagged) parts.push(["static flag", ""]);
  if (!parts.length) return <span className="dim">Nothing observed</span>;
  return <span className="evidence">{parts.map(([t, c], i) => <span key={i} className={c}>{t}</span>)}</span>;
}

export function ScanTable({ scans, loadError, query, job }: {
  scans: ScanSummary[] | null; loadError: string; query: string; job: Job | null;
}) {
  const [filter, setFilter] = useState<"ALL" | Verdict>("ALL");
  const count = (f: "ALL" | Verdict) => (f === "ALL" ? scans?.length : scans?.filter((s) => s.verdict === f).length) ?? 0;
  const filters = FILTERS.filter((f) => f === "ALL" || f === filter || count(f) > 0);
  const filtersRef = useSlider<HTMLDivElement>(`${filter}:${filters.length}`);
  const q = query.trim().toLowerCase();
  const shown = (scans ?? []).filter((s) =>
    (filter === "ALL" || s.verdict === filter) &&
    (!q || `${s.name ?? ""} ${s.version ?? ""} ${s.package} ${VERDICT[s.verdict]?.label}`.toLowerCase().includes(q)));

  return (
    <section className="panel">
      <div className="panel-head">
        <div className="filters slider" role="group" aria-label="Filter by verdict" ref={filtersRef}>
          {filters.map((f) => (
            <button key={f} type="button" className="filter" aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f === "ALL" ? "All" : VERDICT[f].label}
              <span className="count">{count(f)}</span>
            </button>
          ))}
        </div>
        {q && <span className="note">{plural(shown.length, "match")} for “{query.trim()}”</span>}
      </div>
      {loadError ? (
        <p className="empty">Could not load the history. {loadError}</p>
      ) : scans === null ? (
        <p className="empty">Loading history…</p>
      ) : shown.length === 0 ? (
        <p className="empty">{scans.length === 0 ? "No scans yet. Analyse a package or run a test sample to see a detection." : "No scans match"}</p>
      ) : (
        <div className="table-wrap">
          <table className="table history">
            <thead>
              <tr><th>Verdict</th><th>Package</th><th>Version</th><th>Evidence</th><th className="num">Duration</th><th className="num">Scanned</th></tr>
            </thead>
            <tbody>
              {shown.map((s) => (
                <tr key={s.id} className={`clickable ${s.id === job?.scan_id && job?.state !== "running" ? "is-new" : ""}`}
                  onClick={() => (location.hash = `#/scan/${s.id}`)} onPointerEnter={() => loadScan(s.id).catch(() => {})}>
                  <td><VerdictMark verdict={s.verdict} /></td>
                  <td>
                    <a className="mono" href={`#/scan/${s.id}`} onFocus={() => loadScan(s.id).catch(() => {})}>{visible(s.name ?? s.package)}</a>
                    {s.source === "sample" && <span className="note"> sample</span>}
                  </td>
                  <td className="mono dim">{s.version ? visible(s.version) : "–"}</td>
                  <td>{evidence(s)}</td>
                  <td className="num">{secs(s.seconds)}</td>
                  <td className="num"><Stamp t={s.time} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
