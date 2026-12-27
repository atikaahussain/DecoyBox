// Small shared pieces used on every page, built on the shadcn/ui components.
// VERDICT holds each sandbox verdict's label, colour and meaning; Tag draws any result as a badge.
// visible() makes hidden or direction-changing characters in captured data readable as codes.
// PageHead is the title row of every page, so titles, help text and actions always line up.
// One home for formatters (times, durations, plurals), the logo and the copy button.
import { type ReactNode } from "react";
import { CircleCheckIcon, CircleMinusIcon, OctagonXIcon, TriangleAlertIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
export { Copy } from "@/components/ui/feedback";
import type { ScanSummary, Verdict } from "./api";

export type Tone = "bad" | "warn" | "ok" | "off";
export const VERDICT: Record<Verdict, { label: string; tone: Tone; meaning: string }> = {
  BLOCK: { label: "Blocked", tone: "bad", meaning: "A fake credential left the sandbox. This is strong evidence of credential theft" },
  WARN: { label: "Suspicious", tone: "warn", meaning: "Something suspicious happened, but no fake credential was sent out" },
  ALLOW: { label: "Clean", tone: "ok", meaning: "Nothing suspicious happened in this run. That is not proof that the package is safe" },
  INCONCLUSIVE: { label: "Inconclusive", tone: "off", meaning: "The package did not run, so nothing can be concluded" },
  ERROR: { label: "Failed", tone: "off", meaning: "The scan did not complete" },
};
export const VERDICT_ORDER: Verdict[] = ["BLOCK", "WARN", "ALLOW", "INCONCLUSIVE", "ERROR"];

const ICON = { bad: OctagonXIcon, warn: TriangleAlertIcon, ok: CircleCheckIcon, off: CircleMinusIcon };
export const INK: Record<Tone, string> = { bad: "text-bad", warn: "text-warn", ok: "text-ok", off: "text-muted-foreground" };
const FILL: Record<Tone, string> = { bad: "bg-bad/15", warn: "bg-warn/15", ok: "bg-ok/15", off: "bg-muted" };

export function ToneIcon({ tone, className = "size-5" }: { tone: Tone; className?: string }) {
  const Icon = ICON[tone];
  return <Icon className={`shrink-0 ${INK[tone]} ${className}`} aria-hidden="true" />;
}

export function Tag({ tone, children }: { tone: Tone; children: ReactNode }) {
  const Icon = ICON[tone];
  return <Badge className={`${FILL[tone]} ${INK[tone]}`}><Icon data-icon="inline-start" aria-hidden="true" />{children}</Badge>;
}

export function StatusLabel({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-2 font-semibold ${INK[tone]}`}>
    <span aria-hidden className="size-2 shrink-0 rounded-full bg-current" />{children}
  </span>;
}

export const VerdictTag = ({ verdict }: { verdict: Verdict }) => {
  const v = VERDICT[verdict] ?? VERDICT.ERROR;
  return <Tag tone={v.tone}>{v.label}</Tag>;
};

type PageHeadProps = {
  title: ReactNode;
  text?: ReactNode;
  children?: ReactNode;
};

export function PageHead({ title, text, children }: PageHeadProps) {
  return (
    <header className="relative mb-7 flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0 max-w-2xl space-y-2.5">
        <h1 className="break-words">{title}</h1>
        {text && <div className="text-[0.9375rem] leading-relaxed text-muted-foreground lg:text-base">{text}</div>}
      </div>
      {children}
    </header>
  );
}

export const Privacy = ({ children, ...props }: { id?: string; children: ReactNode }) => (
  <p className="mt-3 text-xs leading-relaxed text-muted-foreground" {...props}>{children}</p>
);

export function Mark({ className = "size-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d="M32 5 55 18.5v27L32 59 9 45.5v-27zM9 18.5 32 32l23-13.5M32 32v27" strokeWidth="6" />
      <path d="M17 33.5 25 38v8l-8-4.5z" fill="currentColor" strokeWidth="2" />
      <path d="M44 27v15" strokeWidth="2.5" />
      <circle cx="44" cy="25" r="3" fill="currentColor" stroke="none" />
      <circle cx="44" cy="44" r="3" fill="currentColor" stroke="none" />
    </svg>
  );
}

const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;
export const visible = (s: string) => s.replace(HIDDEN, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);

const format = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat(undefined, { ...o, hourCycle: "h23" });
  return (t: number) => f.format(new Date(t * 1000));
};
export const clock = format({ hour: "2-digit", minute: "2-digit", second: "2-digit" });
export const when = format({ month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
export const secs = (s?: number | null) => (s == null ? "–" : `${s.toFixed(1)} s`);

export function scanEvidence(scan: ScanSummary) {
  if (scan.verdict === "ERROR") return visible(scan.error || "The scan failed");
  const parts = [
    scan.leaks && plural(scan.leaks, "credential transmission"),
    scan.reads && plural(scan.reads, "credential file read"),
    scan.requests && plural(scan.requests, "network request"),
    scan.static_flagged && "suspicious code",
  ].filter(Boolean);
  const text = parts.join(" · ");
  if (!text) {
    if (scan.verdict === "INCONCLUSIVE") return "Package did not run";
    return scan.verdict === "ALLOW" ? "Nothing suspicious" : "See report";
  }
  return text[0].toUpperCase() + text.slice(1);
}

export const packageName = (s: string) => visible(s.replace(/^(.+?)-(\d[^-]*?)(-.*)?(\.tar\.gz|\.whl|\.zip)$/, "$1 $2"));

const DECOYS: Record<string, string> = { aws_file_secret: "AWS credentials file", netrc_password: ".netrc password", ssh_key: "SSH private key" };
export const decoyName = (name: string) => DECOYS[name] ?? name;

export function SectionHeading({ title, action, children }: { title: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2 className="min-w-0 text-lg font-semibold tracking-tight sm:text-xl">{title}</h2>
      {action}
      {children && <div className="w-full text-sm leading-relaxed text-muted-foreground">{children}</div>}
    </header>
  );
}
