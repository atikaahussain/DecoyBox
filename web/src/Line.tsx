// The tripwire drawn across a whole check: one stretch of wire per package, in the order pasted.
// Intact means no known problem, a kink means look first, a break means do not install.
// While a check runs, stretches turn solid as packages are looked up, so progress is true.
// Very long lists keep every problem and thin out the clean ones, so breaks stay visible.
// LineKey is the same wire used as a legend, shown on the front page before the first check.
export type Cell = { state: "intact" | "disturbed" | "snapped" | "unset" | "waiting"; name: string };

const SHAPE: Record<Cell["state"], string> = {
  intact: "M0 12h40", unset: "M0 12h40", waiting: "M0 12h40",
  disturbed: "M0 12h13l7 8 7-8h13", snapped: "M0 12h10q5 0 7 8M40 12H30q-5 0-7 8",
};
const MOST = 120;

const KEY: [Cell["state"], string, string, string][] = [
  ["snapped", "tone-red", "Do not install", "This version is reported as malware"],
  ["disturbed", "tone-amber", "Look first", "The name does not exist or copies a popular one, the release is under a week old, or it has known weaknesses"],
  ["intact", "tone-green", "No known problem", "Nothing on record against it. That is not proof of safety"],
];

export function LineKey() {
  return (
    <section className="line-key" aria-label="How to read a result">
      {KEY.map(([state, tone, title, text]) => (
        <div key={state}>
          <span className={`line-cell wire-${state}`}><svg viewBox="0 0 40 24" preserveAspectRatio="none" aria-hidden="true"><path d={SHAPE[state]} /></svg></span>
          <h2 className={tone}>{title}</h2>
          <p>{text}</p>
        </div>
      ))}
    </section>
  );
}

export function Line({ cells, label }: { cells: Cell[]; label: string }) {
  const step = Math.ceil(cells.length / MOST);
  const shown = cells.filter((c, i) => c.state === "snapped" || c.state === "disturbed" || i % step === 0);
  return (
    <div className="line" role="img" aria-label={label}>
      {shown.map((c, i) => (
        <span key={i} className={`line-cell wire-${c.state}`} title={c.name}>
          <svg viewBox="0 0 40 24" preserveAspectRatio="none" aria-hidden="true"><path d={SHAPE[c.state]} /></svg>
        </span>
      ))}
    </div>
  );
}
