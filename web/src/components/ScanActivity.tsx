import { useState } from "react";
import type { ScanSummary } from "../api";
import { StatusLabel, VERDICT, packageName, plural, secs, when } from "../ui";
import { NativeSelect, NativeSelectOption } from "./ui/native-select";
import { Segments } from "./ui/segments";

const metrics = {
  seconds: { label: "Duration", unit: "s" },
  requests: { label: "Requests", unit: "" },
  leaks: { label: "Transmissions", unit: "" },
} as const;
type Metric = keyof typeof metrics;

function tickInterval(max: number) {
  if (max <= 4) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(max / 4));
  const step = [1, 2, 5, 10].find(value => value * magnitude >= max / 4) ?? 10;
  return Math.max(1, step * magnitude);
}

function describeValue(metric: Metric, scan: ScanSummary) {
  if (metric === "seconds") return scan.seconds == null ? "Duration unavailable" : secs(scan.seconds);
  return plural(scan[metric], metric === "requests" ? "request" : "transmission");
}

export function ScanActivity({ scans }: { scans: ScanSummary[] }) {
  const [metric, setMetric] = useState<Metric>("seconds");
  const [limit, setLimit] = useState(8);
  const [highlighted, setHighlighted] = useState<number | null>(null);
  const recent = scans.slice(0, limit).reverse();
  const active = recent.find(scan => scan.id === highlighted) ?? recent.at(-1)!;
  const verdict = VERDICT[active.verdict] ?? VERDICT.ERROR;
  const max = Math.max(0, ...recent.map(scan => scan[metric] ?? 0));
  const step = tickInterval(max);
  const intervals = Math.max(1, Math.ceil(max / step));
  const ceiling = intervals * step;
  const ticks = Array.from({ length: intervals + 1 }, (_, index) => (intervals - index) * step);

  const positionX = (index: number) => (index + 0.5) / recent.length * 100;
  const positionY = (value: number) => (1 - value / ceiling) * 100;
  const points = recent.map((scan, index) => {
    const value = scan[metric];
    return value == null ? null : { x: positionX(index), y: positionY(value) };
  });
  const path = points.map((point, index) => {
    if (!point) return "";
    return `${points[index - 1] ? "L" : "M"} ${point.x} ${point.y}`;
  }).join(" ");

  return (
    <section aria-labelledby="activity-heading" className="min-w-0 rounded-xl border p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="activity-heading">Scan activity</h2>
        <NativeSelect aria-label="Scan activity range" size="sm" value={limit} onChange={event => {
          setLimit(Number(event.target.value));
          setHighlighted(null);
        }}>
          <NativeSelectOption value={8}>Latest 8 scans</NativeSelectOption>
          <NativeSelectOption value={16}>Latest 16 scans</NativeSelectOption>
        </NativeSelect>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <Segments compact label="Scan activity metric" value={metric} onChange={setMetric}
          options={(Object.keys(metrics) as Metric[]).map(value => ({ value, label: metrics[value].label }))} />
      </div>
      <div className="mt-4 overflow-x-auto px-1 pt-2 pb-1">
        <div style={{ minWidth: Math.max(0, recent.length * 24 + 40) }}>
          <div className="relative h-32">
            {ticks.map((tick, index) => (
              <div key={tick} aria-hidden className="absolute inset-x-0 flex -translate-y-1/2 items-center gap-2"
                style={{ top: index / intervals * 100 + "%" }}>
                <span className="w-8 shrink-0 text-right font-mono text-[11px] text-muted-foreground">{tick}{metrics[metric].unit}</span>
                <span className="flex-1 border-t border-border" />
              </div>
            ))}
            <div className="absolute inset-y-0 right-0 left-10" onPointerLeave={() => setHighlighted(null)}>
              <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full overflow-visible">
                <path d={path} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke"
                  className="text-primary" strokeLinejoin="round" />
              </svg>
              <div className="absolute inset-0 flex">
                {recent.map((scan, index) => {
                  const point = points[index];
                  const selected = scan.id === active.id;
                  return (
                    <a key={scan.id} href={`#/scan/${scan.id}`}
                      aria-label={`Open scan ${scan.id}, ${packageName(scan.name ?? scan.package)}, ${describeValue(metric, scan)}`}
                      onFocus={() => setHighlighted(scan.id)} onBlur={() => setHighlighted(null)}
                      onPointerEnter={() => setHighlighted(scan.id)}
                      className="relative min-w-0 flex-1 rounded-sm hover:bg-muted/50 focus-visible:bg-muted/50">
                      <span aria-hidden style={{ top: (point?.y ?? 100) + "%" }}
                        className={`absolute left-1/2 -translate-1/2 rounded-full ${selected ? "size-2.5 bg-primary outline-2 outline-background" : "size-1.5 bg-primary"} ${point ? "" : "border border-muted-foreground bg-background!"}`} />
                    </a>
                  );
                })}
              </div>
            </div>
          </div>
          <div aria-hidden className="ml-10 mt-3 grid grid-cols-3 text-center font-mono text-[11px] text-muted-foreground">
            <span className="justify-self-start">{recent.length > 1 && `#${recent[0].id}`}</span>
            <span>Scan ID</span>
            <span className="justify-self-end">#{recent.at(-1)!.id}</span>
          </div>
        </div>
      </div>
      <div className="mt-2 flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 border-t pt-2 text-xs">
        <StatusLabel tone={verdict.tone}>{verdict.label}</StatusLabel>
        <a href={`#/scan/${active.id}`} className="min-w-0 wrap-anywhere font-medium hover:underline">
          {packageName(active.name ?? active.package)}
        </a>
        <time className="text-muted-foreground" dateTime={new Date(active.time * 1000).toISOString()}>{when(active.time)}</time>
        <span className="ml-auto font-medium">{describeValue(metric, active)}</span>
      </div>
    </section>
  );
}
