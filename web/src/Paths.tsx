// Outbound paths: which hosts each package contacted, drawn as linked cards.
// Packages are on the left, destination hosts on the right, joined by curves.
// Red curves carried a decoy out; a pulse runs along them in the direction of the theft.
// Pointing at a card dims everything it is not connected to; a package card opens its scan.
// Card sizes are fixed, so curve positions are computed directly without measuring.
import { useState } from "react";
import type { Overview as Data } from "./api";
import { Icon, VERDICT, visible } from "./ui";
import { plural } from "./Charts";

const BOX_ICON = "M2.5 5 8 2l5.5 3v6L8 14l-5.5-3zM2.5 5 8 8l5.5-3M8 8v6";

const HOST_ICON = "M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM1.5 8h13M8 1.5c2 2 2 11 0 13M8 1.5c-2 2-2 11 0 13";

export function Paths({ data }: { data: Data }) {
  const [focus, setFocus] = useState<string | null>(null);
  const labels = [...new Set(data.paths.map((p) => p.label))];
  const pkg = labels.map((label) => {
    const mine = data.paths.filter((p) => p.label === label);
    const latest = [...data.timeline].reverse().find((t) => t.label === label);
    return { label, requests: mine.reduce((n, p) => n + p.requests, 0), leaks: mine.reduce((n, p) => n + p.leaks, 0), latest };
  });
  const CARD = 52, STEP = 60, W = 110;
  const H = Math.max(pkg.length, data.hosts.length, 1) * STEP - (STEP - CARD);
  const y = (i: number, n: number) => (H - (n * STEP - (STEP - CARD))) / 2 + i * STEP + CARD / 2;
  const related = (label: string, host: string) => !focus || focus === label || focus === host;

  return (
    <section className="panel paths-panel" aria-label="Outbound paths">
      <div className="panel-head">
        <div><h2>Outbound paths</h2><p className="panel-sub">Which hosts each package contacted</p></div>
        <ul className="legend legend-inline">
          <li><span className="swatch-line tone-red" aria-hidden="true" />Carried a decoy</li>
          <li><span className="swatch-line tone-gray" aria-hidden="true" />Request only</li>
        </ul>
      </div>
      {data.paths.length === 0 ? (
        <p className="empty">No package has made an outbound request yet</p>
      ) : (
        <div className="link-map">
          <div className="link-col">
            <span className="caps col-label">Packages</span>
            <div className="link-cards" style={{ height: H }}>
              {pkg.map((p) => (
                <a key={p.label} href={p.latest ? `#/scan/${p.latest.id}` : undefined}
                  className={`node-card ${focus && focus !== p.label && !data.paths.some((x) => x.label === p.label && x.host === focus) ? "is-dim" : ""}`}
                  onMouseEnter={() => setFocus(p.label)} onMouseLeave={() => setFocus(null)}>
                  <span className="node-icon"><Icon path={BOX_ICON} /></span>
                  <span className="node-body">
                    <span className="node-name mono">{visible(p.label)}</span>
                    <span className="node-sub">{p.leaks ? <span className="tone-red">{plural(p.leaks, "decoy")} sent</span> : plural(p.requests, "request")}</span>
                  </span>
                  {p.latest && <span className={`chip tone-${VERDICT[p.latest.verdict].tone}`}><i className="chip-dot" />{VERDICT[p.latest.verdict].label}</span>}
                </a>
              ))}
            </div>
          </div>
          <svg className="links" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
            {data.paths.map((p) => {
              const a = y(labels.indexOf(p.label), labels.length), b = y(data.hosts.findIndex((h) => h.host === p.host), data.hosts.length);
              const d = `M0 ${a} C${W / 2} ${a} ${W / 2} ${b} ${W} ${b}`;
              const dim = related(p.label, p.host) ? "" : "is-dim";
              return (
                <g key={p.label + p.host}>
                  <path d={d} className={`link ${p.leaks ? "is-leak" : ""} ${dim}`}
                    style={{ strokeWidth: 1.25 + Math.min(p.requests, 4) * 0.4 }} />
                  {p.leaks > 0 && <path d={d} pathLength={1} className={`beam ${dim}`} />}
                </g>
              );
            })}
          </svg>
          <div className="link-col">
            <span className="caps col-label">Destinations</span>
            <div className="link-cards" style={{ height: H }}>
              {data.hosts.map((h) => (
                <div key={h.host} className={`node-card ${focus && focus !== h.host && !data.paths.some((p) => p.host === h.host && p.label === focus) ? "is-dim" : ""}`}
                  onMouseEnter={() => setFocus(h.host)} onMouseLeave={() => setFocus(null)}>
                  <span className="node-icon"><Icon path={HOST_ICON} /></span>
                  <span className="node-body">
                    <span className="node-name mono">{visible(h.host)}</span>
                    <span className="node-sub">{h.leaks ? <span className="tone-red">{plural(h.leaks, "request")} with decoys</span> : "No decoys received"}</span>
                  </span>
                  <span className={`chip ${h.leaks ? "tone-red" : "tone-gray"}`}><i className="chip-dot" />{h.requests}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
