// Smaller overview charts, drawn as plain SVG and HTML with no chart library.
// Decoys: how often each fake credential was sent out, as a tick meter.
// Durations: seconds per scan as a smooth line, with a dot per scan coloured by verdict.
// useTip is the small hover tooltip every chart shares; it flips near the right edge.
// ORDER and plural are shared helpers for the overview files.
import { useRef, useState, type MouseEvent } from "react";
import type { Overview as Data, Verdict } from "./api";
import { VERDICT, visible } from "./ui";
import { short } from "./ScanTable";

export const ORDER: Verdict[] = ["BLOCK", "WARN", "ALLOW", "INCONCLUSIVE", "ERROR"];

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const dayTime = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function useTip() {
  const ref = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ x: number; y: number; text: string; flip: boolean } | null>(null);
  const bind = (text: string) => ({
    onMouseMove: (e: MouseEvent) => {
      const r = ref.current!.getBoundingClientRect();
      setTip({ x: e.clientX - r.left, y: e.clientY - r.top, text, flip: e.clientX - r.left > r.width * 0.55 });
    },
    onMouseLeave: () => setTip(null),
  });
  const node = tip && <div className={`tip ${tip.flip ? "is-flipped" : ""}`} style={{ left: tip.x, top: tip.y }}>{visible(tip.text)}</div>;
  return { ref, bind, node };
}

export function Decoys({ data }: { data: Data }) {
  const tip = useTip();
  const TICKS = 14;
  return (
    <section className="panel" aria-label="Most targeted decoys">
      <div className="panel-head">
        <div><h2>Targeted decoys</h2><p className="panel-sub">Times each fake credential was sent out</p></div>
        <span className="note">Sent / planted</span>
      </div>
      <div className="chart" ref={tip.ref}>
        <ol className="decoys">
          {data.decoys.map((d) => {
            const on = d.sent ? Math.max(1, Math.round((d.sent / Math.max(d.planted, d.sent)) * TICKS)) : 0;
            return (
              <li key={d.name} {...tip.bind(`${d.name}: sent out in ${d.sent} of ${plural(d.planted, "scan")}${d.opened ? `, file opened in ${d.opened}` : ""}`)}>
                <span className="mono decoy-name">{d.name}</span>
                <span className="ticks" aria-hidden="true">
                  {Array.from({ length: TICKS }, (_, i) => <i key={i} className={i < on ? "on" : ""} />)}
                </span>
                <span className="decoy-num">{d.sent}<span className="dim">/{d.planted}</span></span>
              </li>
            );
          })}
        </ol>
        {tip.node}
      </div>
    </section>
  );
}

function smooth(pts: [number, number][]) {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[i - 1] ?? pts[i], pts[i], pts[i + 1], pts[i + 2] ?? pts[i + 1]];
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`;
  }
  return d;
}

export function Durations({ data }: { data: Data }) {
  const tip = useTip();
  const pts = data.timeline.filter((t) => t.seconds != null);
  const W = 760, H = 170, L = 40, B = 26, T = 14, R = 12;
  const max = Math.max(10, Math.ceil(Math.max(...pts.map((p) => p.seconds!), 0) / 10) * 10);
  const x = (i: number) => L + ((i + 0.5) * (W - L - R)) / Math.max(pts.length, 1);
  const y = (s: number) => H - B - (s / max) * (H - B - T);
  const xy = pts.map((p, i) => [x(i), y(p.seconds!)] as [number, number]);
  const line = smooth(xy);
  const present = ORDER.filter((v) => pts.some((p) => p.verdict === v));

  return (
    <section className="panel" aria-label="Scan duration">
      <div className="panel-head">
        <div><h2>Scan duration</h2><p className="panel-sub">Seconds per scan, oldest first</p></div>
        <ul className="legend legend-inline">
          {present.map((v) => <li key={v}><span className={`square tone-${VERDICT[v].tone}`} aria-hidden="true" />{VERDICT[v].label}</li>)}
        </ul>
      </div>
      <div className="chart" ref={tip.ref}>
        <div className="chart-scroll">
          <svg viewBox={`0 0 ${W} ${H}`} className="durations" role="img" aria-label="Scan duration in seconds, oldest first">
            <defs>
              <linearGradient id="wave-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--cyan)" stopOpacity="0.22" />
                <stop offset="1" stopColor="var(--cyan)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0, max / 2, max].map((s) => (
              <g key={s}>
                <line x1={L} x2={W - R} y1={y(s)} y2={y(s)} className="grid" />
                <text x={L - 8} y={y(s)} className="axis" textAnchor="end">{s} s</text>
              </g>
            ))}
            {pts.map((p, i) => <line key={p.id} x1={x(i)} x2={x(i)} y1={H - B} y2={y(p.seconds!)} className="drop" />)}
            {line && <>
              <path d={`${line} L${xy[xy.length - 1][0]} ${H - B} L${xy[0][0]} ${H - B} Z`} fill="url(#wave-fill)" />
              <path d={line} className="wave" pathLength={1} />
            </>}
            {pts.length > 0 && <>
              <text x={x(0)} y={H - 6} className="axis" textAnchor="start">{short(pts[0].time)}</text>
              <text x={x(pts.length - 1)} y={H - 6} className="axis" textAnchor="end">{short(pts[pts.length - 1].time)}</text>
            </>}
            {pts.map((p, i) => (
              <a key={p.id} href={`#/scan/${p.id}`}
                {...tip.bind(`${p.label}, ${VERDICT[p.verdict].label}, ${p.seconds!.toFixed(1)} s, ${dayTime.format(new Date(p.time * 1000))}`)}>
                <circle cx={x(i)} cy={y(p.seconds!)} r={12} className="dot-hit" />
                <circle cx={x(i)} cy={y(p.seconds!)} r={4.5} className={`dot tone-${VERDICT[p.verdict].tone}`} />
              </a>
            ))}
          </svg>
        </div>
        {tip.node}
      </div>
    </section>
  );
}
