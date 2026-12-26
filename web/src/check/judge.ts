// Decides what to tell the visitor about one package, from facts already collected.
// Block: this exact version is reported as malware. Warn: a person should look before installing.
// Inconclusive: a source could not be reached, so nothing is claimed. Allow: no known problem.
// A release younger than 7 days is a warning, because most hijacked releases are caught within days.
// Every finding says why it matters, and links to the public record behind it where there is one.
import { plainName, type Dep, type Eco } from "./parse.ts";
import type { Listing } from "./sources.ts";

export type Verdict = "BLOCK" | "WARN" | "ALLOW" | "INCONCLUSIVE";
export type Finding = { level: "block" | "warn" | "info" | "unknown"; title: string; detail: string; link?: string; kind?: "flaws" | "name" };
export type Result = {
  dep: Dep; version: string | null; time: number | null; verdict: Verdict; findings: Finding[]; better: string | null; major: boolean;
};
export type Facts = {
  dep: Dep; version: string | null; listing: Listing | null | undefined; ids: string[] | null;
  near: string | null; problem: string; now: number;
};

export const DAY = 86_400_000;
export const COOLDOWN = 7;
const record = (id: string) => `https://osv.dev/vulnerability/${encodeURIComponent(id)}`;
export const ago = (ms: number) => {
  const d = Math.floor(ms / DAY);
  return d < 1 ? "today" : d === 1 ? "yesterday" : d < 60 ? `${d} days ago` : d < 730 ? `${Math.round(d / 30.4)} months ago` : `${Math.floor(d / 365)} years ago`;
};

function distance(a: string, b: string) {
  let before: number[] = [], row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    before = row; row = next;
  }
  return row[b.length];
}

export function lookalike(eco: Eco, name: string, known: string[]) {
  const own = plainName(eco, name).toLowerCase();
  if (own.length < 4 || known.includes(own)) return null;
  const bare = (s: string) => s.replace(/[-_.]/g, "");
  return known.slice(0, 1500).find((k) => k.length > 3 && Math.abs(k.length - own.length) < 2
    && (bare(k) === bare(own) || distance(k, own) === 1)) ?? null;
}

export function judge(f: Facts): Result {
  const { dep, listing, version, now } = f;
  const registry = dep.eco;
  const out: Finding[] = [];
  const add = (level: Finding["level"], title: string, detail: string, link?: string, kind?: "flaws" | "name") => out.push({ level, title, detail, link, kind });
  const malware = f.ids?.filter((id) => id.startsWith("MAL-")) ?? [];
  const flaws = f.ids?.filter((id) => !id.startsWith("MAL-")) ?? [];
  const release = version ? listing?.releases[version] : undefined;
  const dates = Object.values(listing?.releases ?? {}).map((r) => r.time).filter(Boolean);
  const born = dates.length ? Math.min(...dates) : null;

  if (malware.length) {
    add("block", version ? "This version is reported as malware" : "This package is reported as malware",
      "If it is already installed anywhere, treat every password and key on that machine as stolen", record(malware[0]));
  }
  if (f.ids === null) add("unknown", "The malware list could not be reached", "OSV.dev did not answer, so this package is unchecked. Try again");
  if (f.problem) add("unknown", `${registry} details are missing`, f.problem);
  if (listing === null && !malware.length) {
    add("warn", `No package with this name exists on ${registry}`,
      `${f.near ? `Did you mean ${f.near}? ` : ""}AI assistants often invent names like this, and an attacker can register one at any time. If it is a private package, make sure your installer only looks in your own registry`);
  }
  if (listing) {
    if (listing.held) add("warn", "npm took this package down for security reasons", "The name now points to an empty placeholder");
    else if (!version) add("warn", "No release fits this version rule", dep.spec || "The package has no installable releases");
    else if (!release && !malware.length) add("warn", `Version ${version} is not on ${registry}`, "It was removed or never existed. Registries remove releases that turn out to be malicious");
    if (f.near && born) {
      add("warn", `The name is almost identical to ${f.near}`, `${f.near} is one of the most installed packages on ${registry}. Check that you meant this one, first published ${ago(now - born)}`, undefined, "name");
    }
    if (born && now - born < 30 * DAY) add("warn", `Brand-new package, first published ${ago(now - born)}`, "There has been little time for anyone to review it");
    else if (release && now - release.time < COOLDOWN * DAY) {
      add("warn", `Released ${ago(now - release.time)}`, `Hijacked releases are usually caught within days. Waiting ${COOLDOWN} days avoids most of them`);
    }
    if (release?.pulled) add("warn", "The maintainers withdrew this version", release.pulled);
    if (release?.deprecated) add("info", "Marked as deprecated", release.deprecated);
    if (release?.runsCode) add("info", "Runs code while installing", registry === "npm" ? "It has an install script. Add --ignore-scripts to stop it" : "It ships only as source, so pip runs its build code");
  }
  if (flaws.length && !malware.length) {
    add("warn", `Listed in ${flaws.length} security ${flaws.length === 1 ? "advisory" : "advisories"}`, "Public records describe known security problems in this version", record(flaws[0]), "flaws");
  }
  const has = (l: Finding["level"]) => out.some((x) => x.level === l);
  const verdict: Verdict = has("block") ? "BLOCK" : has("warn") ? "WARN" : has("unknown") ? "INCONCLUSIVE" : "ALLOW";
  return { dep, version, time: release?.time ?? null, verdict, findings: out, better: null, major: false };
}
