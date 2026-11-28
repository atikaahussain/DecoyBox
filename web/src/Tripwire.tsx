// The tripwire: DecoyBox's signature line, taken from the logo's tripwire pin.
// A thin wire between two posts shows what happened to the bait at a glance.
// watching: a pulse runs along it while the sandbox works. intact: nothing touched the bait.
// disturbed: something suspicious, the wire kinks. snapped: a decoy left the box, the wire breaks.
// It is drawn in SVG, scales to any width, and carries a short label for screen readers.
import type { Verdict } from "./api";

export type WireState = "watching" | "intact" | "disturbed" | "snapped" | "unset";

const FROM_VERDICT: Record<Verdict, WireState> = {
  BLOCK: "snapped", WARN: "disturbed", ALLOW: "intact", INCONCLUSIVE: "unset", ERROR: "unset",
};
const LABEL: Record<WireState, string> = {
  watching: "Tripwire armed", intact: "Tripwire intact", disturbed: "Tripwire disturbed",
  snapped: "Tripwire snapped", unset: "Tripwire never reached",
};

export const wireFor = (v: Verdict) => FROM_VERDICT[v];

const GLYPH: Record<WireState, string> = {
  watching: "M1 5h16", intact: "M1 5h16", unset: "M1 5h16",
  disturbed: "M1 5h6l2 3 2-3h6", snapped: "M1 5h6q1.5 0 2 3M17 5h-5q-1 0-1.5 3",
};

export function WireGlyph({ state }: { state: WireState }) {
  return (
    <svg className={`wire-glyph wire-${state}`} width="18" height="10" viewBox="0 0 18 10" aria-hidden="true">
      <path d={`M1 2v6M17 2v6 ${GLYPH[state]}`} />
    </svg>
  );
}

export function Tripwire({ state }: { state: WireState }) {
  return (
    <div className={`wire wire-${state}`} role="img" aria-label={LABEL[state]}>
      <svg viewBox="0 0 400 20" preserveAspectRatio="none" aria-hidden="true">
        <path d="M2 4v12M398 4v12" className="wire-post" />
        {state === "snapped" ? (
          <path d="M2 10h226q8 0 10 6M398 10H262q-8 0-10 6" className="wire-line" />
        ) : state === "disturbed" ? (
          <path d="M2 10h228l15 5 15-5h138" className="wire-line" />
        ) : (
          <path d="M2 10h396" className="wire-line" />
        )}
      </svg>
      <span className="wire-label">{LABEL[state]}</span>
    </div>
  );
}
