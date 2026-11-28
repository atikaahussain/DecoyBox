// Small shared pieces used on every page.
// VERDICT holds each verdict's label, colour and meaning; Icon draws line icons, Mark the logo.
// visible() makes hidden or direction-changing characters in captured data readable as codes.
// One home for formatters (times, durations, plurals), Stamp timestamps and the copy button.
// Swap crossfades between icons or labels so a change reads as a morph, not a glitch.
import { useEffect, useState, type ReactNode } from "react";
import type { Verdict } from "./api";
import { Decrypt } from "./motion";

export const VERDICT_ORDER: Verdict[] = ["BLOCK", "WARN", "ALLOW", "INCONCLUSIVE", "ERROR"];

export const VERDICT: Record<Verdict, { label: string; tone: string; meaning: string }> = {
  BLOCK: { label: "Block", tone: "red", meaning: "A decoy credential left the sandbox. This is strong evidence of credential theft." },
  WARN: { label: "Warn", tone: "amber", meaning: "Suspicious behaviour was observed, but no decoy was sent out" },
  ALLOW: { label: "Allow", tone: "green", meaning: "Nothing suspicious was observed in this run. This is not proof that the package is safe." },
  INCONCLUSIVE: { label: "Inconclusive", tone: "gray", meaning: "The package did not run, so no conclusion can be drawn" },
  ERROR: { label: "Failed", tone: "muted", meaning: "The analysis did not complete" },
};

const PATHS: Record<Verdict, string> = {
  BLOCK: "M5.5 1.5h5l4 4v5l-4 4h-5l-4-4v-5zM6 6l4 4M10 6l-4 4",
  WARN: "M8 1.8 15 14H1zM8 6.5V10M8 11.8v.4",
  ALLOW: "M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM5.2 8.2l1.9 1.9 3.7-4",
  INCONCLUSIVE: "M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM5.5 8h5",
  ERROR: "M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM3.4 12.6l9.2-9.2",
};

export function Icon({ path, size = 16 }: { path: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" stroke="currentColor"
      strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d="M32 5 55 18.5v27L32 59 9 45.5v-27zM9 18.5 32 32l23-13.5M32 32v27" strokeWidth="6" />
      <path d="M17 33.5 25 38v8l-8-4.5z" fill="currentColor" strokeWidth="2" />
      <path d="M44 27v15" strokeWidth="2.5" />
      <circle cx="44" cy="25" r="3" fill="currentColor" stroke="none" />
      <circle cx="44" cy="44" r="3" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function VerdictMark({ verdict, size = 16, decrypt = false }: { verdict: Verdict; size?: number; decrypt?: boolean }) {
  const v = VERDICT[verdict] ?? VERDICT.ERROR;
  return (
    <span className={`mark tone-${v.tone}`}>
      <Icon path={PATHS[verdict] ?? PATHS.ERROR} size={size} />
      {decrypt ? <Decrypt text={v.label} animate /> : v.label}
    </span>
  );
}

const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;

export const visible = (s: string) =>
  s.replace(HIDDEN, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);

const timeOnly = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const hourMinute = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dayOnly = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const dayHour = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const asDate = (t: number) => new Date(t * 1000);
export const clock = (t: number) => timeOnly.format(asDate(t));
export const day = (t: number) => dayOnly.format(asDate(t));
export const dayAndTime = (t: number) => dayHour.format(asDate(t));
export const short = (t: number) =>
  asDate(t).toDateString() === new Date().toDateString() ? hourMinute.format(asDate(t)) : day(t);
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
export const secs = (s?: number | null) => (s == null ? "–" : `${s.toFixed(1)} s`);

const pad = (n: number) => String(n).padStart(2, "0");

export function Stamp({ t }: { t: number }) {
  const d = new Date(t * 1000);
  return (
    <span className="stamp" title={d.toLocaleString()}>
      <span className="stamp-date">{d.getFullYear()}-{pad(d.getMonth() + 1)}-{pad(d.getDate())}</span>
      <span className="stamp-time">{pad(d.getHours())}:{pad(d.getMinutes())}:{pad(d.getSeconds())}</span>
    </span>
  );
}

export function Swap({ index, items }: { index: number; items: ReactNode[] }) {
  return (
    <span className="swap">
      {items.map((c, i) => <span key={i} className={i === index ? "on" : ""} aria-hidden={i !== index}>{c}</span>)}
    </span>
  );
}

const COPY = "M5.5 5.5h7v8h-7zM3.5 10.5v-8h7";

const CHECK = "M3.5 8.5l3 3 6-7";

export function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const t = setTimeout(() => setState("idle"), 1600);
    return () => clearTimeout(t);
  }, [state]);
  const i = state === "done" ? 1 : state === "fail" ? 2 : 0;
  return (
    <button type="button" className={`copy ${state === "done" ? "is-done pulse" : ""} ${state !== "idle" ? "is-active" : ""}`}
      aria-label={label || "Copy"}
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard.writeText(text).then(() => setState("done"), () => setState("fail"));
      }}>
      <Swap index={i} items={[<Icon path={COPY} size={16} />, <Icon path={CHECK} size={16} />, <Icon path={COPY} size={16} />]} />
      <span aria-live="polite"><Swap index={i} items={[label, "Copied", "Failed"]} /></span>
    </button>
  );
}
