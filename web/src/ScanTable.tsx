// The Scans page: every stored scan in one table, newest first.
// Verdict filters and the search box (press /) narrow the rows instantly, without a server call.
// Each row shows the verdict, package, version, a short evidence summary, duration and time.
// Pointing at a row starts loading its report, so opening it feels instant.
// Rows are grouped under a day heading, newest first; a finished scan's row flashes once.
import { Fragment, useEffect, useRef, useState } from "react";
import type { Job, ScanSummary, Verdict } from "./api";
import { Icon, VERDICT, VerdictMark, clock, day, plural, secs, visible } from "./ui";
import { useSlider } from "./motion";
import { loadScan } from "./Report";
import { Notice, Retry } from "./states";

const SEARCH = "M7 2.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM10.5 10.5l3 3";
const FILTERS: ("ALL" | Verdict)[] = ["ALL", "BLOCK", "WARN", "ALLOW", "INCONCLUSIVE", "ERROR"];
function evidence(s: ScanSummary) {
  if (s.verdict === "ERROR") return <span className="dim">{s.error ?? "Analysis failed"}</span>;
  const parts: [string, string][] = [];
  if (s.leaks) parts.push([`${plural(s.leaks, "decoy")} sent out`, "tone-red"]);
  if (s.reads) parts.push([`${plural(s.reads, "decoy file")} opened`, "tone-amber"]);
  if (s.requests) parts.push([plural(s.requests, "request"), ""]);
  if (s.static_flagged) parts.push(["static flag", ""]);
  if (!parts.length) return <span className="dim">Clean run</span>;
  return <span className="evidence">{parts.map(([t, c], i) => <span key={i} className={c}>{t}</span>)}</span>;
}

export function ScanTable({ scans, loadError, job, onRetry }: {
  scans: ScanSummary[] | null; loadError: string; job: Job | null; onRetry: () => void;
}) {
  const [query, setQuery] = useState("");
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || ["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement).tagName)) return;
      e.preventDefault();
      box.current?.focus();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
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
        <label className="search">
          <Icon path={SEARCH} />
          <input ref={box} type="search" value={query} placeholder="Search scans" aria-label="Search scans" spellCheck={false}
            onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQuery("")} />
          {!query && <kbd aria-hidden="true">/</kbd>}
        </label>
        {q && <span className="note">{plural(shown.length, "match", "matches")} for “{query.trim()}”</span>}
      </div>
      {loadError ? (
        <Notice tone="error" title="The scan history could not load" detail={loadError} action={<Retry onClick={onRetry} />} />
      ) : scans === null ? null : shown.length === 0 ? (
        scans.length === 0
          ? <Notice title="No scans yet" detail="Analyse a package or run a test sample to see a detection" />
          : <Notice title="No scans match" detail={q ? "Search by package name, version or verdict" : "No scan has this verdict"} />
      ) : (
        <div className="table-wrap">
          <table className="table history">
            <thead>
              <tr><th>Verdict</th><th>Package</th><th>Version</th><th>Evidence</th><th className="num">Duration</th><th className="num">Time</th></tr>
            </thead>
            <tbody>
              {shown.map((s, i) => (
                <Fragment key={s.id}>
                {(i === 0 || day(s.time) !== day(shown[i - 1].time)) && (
                  <tr className="day-row"><th colSpan={6} scope="colgroup">{day(s.time)}</th></tr>
                )}
                <tr className={`clickable ${s.id === job?.scan_id && job?.state !== "running" ? "is-new" : ""}`}
                  onClick={() => (location.hash = `#/scan/${s.id}`)} onPointerEnter={() => loadScan(s.id).catch(() => {})}>
                  <td><VerdictMark verdict={s.verdict} /></td>
                  <td>
                    <a className="ident" href={`#/scan/${s.id}`} onFocus={() => loadScan(s.id).catch(() => {})}>{visible(s.name ?? s.package)}</a>
                    {s.source === "sample" && <span className="note"> sample</span>}
                  </td>
                  <td className="ident dim">{s.version ? visible(s.version) : "–"}</td>
                  <td>{evidence(s)}</td>
                  <td className="num">{secs(s.seconds)}</td>
                  <td className="num dim">{clock(s.time)}</td>
                </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
