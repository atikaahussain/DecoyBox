// Runs a whole check: registry details first, then the malware and vulnerability list, then the verdicts.
// Twelve registry lookups run at once, and each finished package is reported so progress is true.
// Registry details cover the first 150 packages; the malware list always covers every package.
// Where a package has a problem, it looks for a release at least 7 days old with a cleaner record.
// The list of popular names (known.json) loads only when a check starts.
import { COOLDOWN, DAY, judge, lookalike, type Result } from "./judge.ts";
import type { Dep } from "./parse.ts";
import { advisories, lookup, type Listing } from "./sources.ts";
import { compare, isPre, newest } from "./versions.ts";

export const DETAIL_LIMIT = 150;

type Row = { dep: Dep; version: string | null; listing: Listing | null | undefined; problem: string };

function installed(dep: Dep, listing: Listing) {
  if (dep.version) return listing.releases[dep.version] ? dep.version : Object.keys(listing.releases).find((v) => v.replace(/(\.0)+$/, "") === dep.version!.replace(/(\.0)+$/, "")) ?? dep.version;
  if (listing.tags[dep.spec || "latest"]) return listing.tags[dep.spec || "latest"];
  const usable = Object.keys(listing.releases).filter((v) => !listing.releases[v].pulled);
  return newest(usable, dep.eco, dep.spec);
}

async function detail(dep: Dep): Promise<Row> {
  try {
    const listing = await lookup(dep);
    return { dep, listing, version: listing ? installed(dep, listing) : dep.version, problem: "" };
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    return { dep, listing: undefined, version: dep.version, problem: /HTTP|rule/.test(message) ? message : `${dep.eco} did not answer. Check your connection and try again` };
  }
}

const major = (v: string) => v.replace(/^\d+!/, "").split(".")[0];

function candidates(row: Row, result: Result, now: number) {
  const { listing, dep, version } = row;
  if (!listing || listing.held || result.verdict === "ALLOW" || result.findings.some((f) => f.kind === "name")) return [];
  const recent = !!result.time && now - result.time < COOLDOWN * DAY;
  const flawed = !!version && !recent && result.findings.some((f) => f.kind === "flaws");
  const old = Object.keys(listing.releases).filter((v) => {
    const r = listing.releases[v];
    return v !== version && !isPre(v, dep.eco) && !r.pulled && !r.deprecated && now - r.time >= COOLDOWN * DAY
      && !(flawed && compare(v, version!, dep.eco) < 0);
  });
  const near = version ? newest(old.filter((v) => major(v) === major(version)), dep.eco) : null;
  return [...new Set([near, newest(old, dep.eco)])].filter((v) => v !== null).map((v) => ({ row, result, version: v, flawed }));
}

export async function runCheck(deps: Dep[], onDone: (finished: number) => void): Promise<Result[]> {
  const { default: known } = await import("./known.json", { with: { type: "json" } });
  const now = Date.now();
  const rows: Row[] = deps.map((dep) => ({ dep, version: dep.version, listing: undefined, problem: "" }));
  const total = Math.min(deps.length, DETAIL_LIMIT);
  let next = 0, finished = 0;
  await Promise.all(Array.from({ length: 12 }, async () => {
    while (next < total) {
      const i = next++;
      rows[i] = await detail(deps[i]);
      onDone(++finished);
    }
  }));
  const query = (row: Row, version: string | null) => ({ eco: row.dep.eco, name: row.dep.name, version });
  const askable = rows.filter((r) => r.version || r.listing === null);
  const lists = await advisories(askable.map((r) => query(r, r.version))).catch(() => null);
  const ids = new Map(askable.map((r, i) => [r, lists?.[i] ?? null]));
  const results = rows.map((row) => judge({
    ...row, now, near: lookalike(row.dep.eco, row.dep.name, known[row.dep.eco]),
    ids: ids.has(row) ? ids.get(row)! : row.listing || row.problem ? [] : null,
  }));
  const options = rows.flatMap((row, i) => candidates(row, results[i], now));
  const records = await advisories(options.map((o) => query(o.row, o.version))).catch(() => null);
  options.forEach(({ row, result, version, flawed }, i) => {
    const mine = ids.get(row)?.length ?? 0, theirs = records?.[i];
    if (result.better || !theirs || theirs.some((id) => id.startsWith("MAL-"))) return;
    if (flawed ? theirs.length >= mine : theirs.length > mine) return;
    result.better = version;
    result.major = !!row.version && major(version) !== major(row.version);
  });
  return results;
}
