// The Overview page: what all stored scans add up to, so the important facts show at once.
// Top strip: scans by verdict, blocked scans, decoys sent out, decoy files opened, hosts contacted.
// Below: outbound paths, targeted decoys, scan duration and recent activity.
// On the first visit numbers count up and lines draw in; later visits appear instantly.
// Every figure comes from the scan history; nothing is estimated or invented.
import { useEffect, useState } from "react";
import { api, type Overview as Data } from "./api";
import { CountUp } from "./motion";
import { Stamp, VERDICT, VERDICT_ORDER, plural, visible } from "./ui";
import { Welcome } from "./Launcher";
import { Decoys, Durations, useTip } from "./Charts";
import { Paths } from "./Paths";
import { WireGlyph, type WireState } from "./Tripwire";

const KIND_WIRE: Record<string, WireState> = { leak: "snapped", block: "snapped", warn: "disturbed", allow: "intact", inconclusive: "unset", error: "unset" };

let last: Data | null = null;

let introPlayed = false;

export function Overview({ refresh }: { refresh: number }) {
  const [data, setData] = useState<Data | null>(last);
  const [error, setError] = useState("");
  useEffect(() => { api.overview().then((d) => { last = d; setData(d); }, (e: Error) => setError(e.message)); }, [refresh]);

  if (error) return <p className="empty">Could not load the overview. {error}</p>;
  if (!data) return <p className="dim">Loading overview…</p>;
  if (data.total === 0) return <Welcome />;
  return <Dashboard data={data} />;
}

function Dashboard({ data }: { data: Data }) {
  const [intro] = useState(() => !introPlayed);
  useEffect(() => { introPlayed = true; }, []);
  return (
    <div className={`ov-layout ${intro ? "intro" : ""}`}>
      <Stats data={data} intro={intro} />
      <div className="ov-row">
        <Paths data={data} />
        <Activity data={data} />
      </div>
      <div className="ov-row">
        <Durations data={data} />
        <Decoys data={data} />
      </div>
    </div>
  );
}

function Stats({ data, intro }: { data: Data; intro: boolean }) {
  const tip = useTip();
  const blocked = data.verdicts.BLOCK ?? 0;
  const planted = data.decoys.reduce((n, d) => n + d.planted, 0);
  const sent = data.decoys.reduce((n, d) => n + d.sent, 0);
  const filesPlanted = data.decoys.filter((d) => d.kind === "file").reduce((n, d) => n + d.planted, 0);
  const opened = data.decoys.reduce((n, d) => n + d.opened, 0);
  const segs = VERDICT_ORDER.filter((v) => data.verdicts[v]).map((v) => ({ v, n: data.verdicts[v]!, ...VERDICT[v] }));
  const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
  const cells = [
    { label: "Blocked", value: blocked, of: data.total, unit: "scans", tone: "red" },
    { label: "Decoys sent out", value: sent, of: planted, unit: "planted", tone: "red" },
    { label: "Decoy files opened", value: opened, of: filesPlanted, unit: "planted", tone: "amber" },
    { label: "Hosts contacted", value: data.hosts.length, of: 0, unit: "", tone: "cyan",
      sub: data.hosts[0] && (data.hosts.length > 1 ? `${data.hosts[0].host} and ${data.hosts.length - 1} more` : data.hosts[0].host) },
  ];
  return (
    <section className="panel stats" aria-label="At a glance">
      <div className="stat is-lit">
        <span className="caps">Scans</span>
        <span className="stat-value"><CountUp value={data.total} animate={intro} /></span>
        <div className="chart" ref={tip.ref}>
          <div className="vbar" role="img" aria-label={segs.map((s) => `${s.label} ${s.n}`).join(", ")}>
            {segs.map((s) => (
              <span key={s.v} className={`vbar-seg tone-${s.tone}`} style={{ flexGrow: s.n }}
                {...tip.bind(`${s.label}: ${plural(s.n, "scan")}, ${pct(s.n, data.total)}%`)} />
            ))}
          </div>
          {tip.node}
        </div>
        <span className="stat-legend">
          {segs.map((s) => <span key={s.v}><span className={`square tone-${s.tone}`} aria-hidden="true" />{s.n} {s.label.toLowerCase()}</span>)}
        </span>
      </div>
      {cells.map((c) => (
        <div key={c.label} className={`stat ${c.tone === "cyan" ? "is-lit" : ""}`}>
          <span className="caps">{c.label}</span>
          <span className="stat-value">
            <CountUp value={c.value} animate={intro} />
            {c.of > 0 && <span className="stat-of">/ {c.of} {c.unit}</span>}
          </span>
          {"sub" in c && c.sub && <span className="stat-sub ident">{visible(c.sub)}</span>}
        </div>
      ))}
    </section>
  );
}

const seenActivity = new Set<string>();

function Activity({ data }: { data: Data }) {
  const items = data.activity.slice(0, 6).map((a) => ({ ...a, key: `${a.scan_id}:${a.time}:${a.text}` }));
  const firstLoad = seenActivity.size === 0;
  const fresh = new Set(firstLoad ? [] : items.filter((a) => !seenActivity.has(a.key)).map((a) => a.key));
  useEffect(() => { items.forEach((a) => seenActivity.add(a.key)); });
  return (
    <section className="panel" aria-label="Recent activity">
      <div className="panel-head">
        <h2>Recent activity</h2>
        <a className="panel-link" href="#/scans">All scans</a>
      </div>
      <ol className="activity">
        {items.map((a, i) => (
          <li key={a.key} className={fresh.has(a.key) ? "is-new" : ""} style={{ ["--i" as string]: i }}>
            <a href={`#/scan/${a.scan_id}`}>
              <WireGlyph state={KIND_WIRE[a.kind] ?? "unset"} />
              <span className="act-body">
                <span className={`act-text ${a.kind === "allow" ? "is-quiet" : ""}`}>{visible(a.text)}</span>
                <span className="act-meta"><span className="ident">{visible(a.label)}</span><Stamp t={a.time} /></span>
              </span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
