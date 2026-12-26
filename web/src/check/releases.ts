// Finds which two releases to compare and which published file to use for each.
// By default that is the newest release and the one just before it.
// Both sides use the same kind of file, because a wheel and a source package always differ.
// A release published only as compiled files cannot be compared, and the message says so.
// The network calls themselves live in sources.ts and archive.ts.
import { download, type ReleaseFile } from "./archive.ts";
import { compareFiles, type Comparison } from "./compare.ts";
import type { Eco } from "./parse.ts";
import { lookup, type Listing } from "./sources.ts";
import { compare, isPre, newest } from "./versions.ts";

export type Pair = { from: string; to: string };

export async function listing(eco: Eco, name: string): Promise<{ data: Listing; versions: string[] }> {
  const data = await lookup({ eco, name, spec: "", version: null });
  if (!data) throw new Error(`No package called ${name} exists on ${eco}`);
  const versions = Object.keys(data.releases).filter((v) => data.releases[v].files.length).sort((a, b) => compare(b, a, eco));
  if (versions.length < 2) throw new Error(`${name} has only ${versions.length ? "one release" : "no releases"}, so there is nothing to compare`);
  return { data, versions };
}

export function previous(versions: string[], to: string, eco: Eco) {
  const older = versions.slice(versions.indexOf(to) + 1);
  return (isPre(to, eco) ? older[0] : older.find((v) => !isPre(v, eco)) ?? older[0]) ?? null;
}

export function defaultPair(data: Listing, versions: string[], eco: Eco, wanted?: string): Pair {
  if (wanted && !versions.includes(wanted)) throw new Error(`Version ${wanted} is not on ${eco} any more, so it cannot be opened`);
  const latest = versions.includes(data.tags.latest) ? data.tags.latest : newest(versions, eco)!;
  const to = wanted ?? latest;
  const from = previous(versions, to, eco);
  if (from) return { from, to };
  if (wanted) throw new Error(`${wanted} is the first release, so there is nothing older to compare it with`);
  return { from: versions[1], to: versions[0] };
}

export function pick(a: ReleaseFile[], b: ReleaseFile[]): [ReleaseFile, ReleaseFile] {
  for (const kind of ["npm", "wheel", "source"] as const) {
    const x = a.find((f) => f.kind === kind), y = b.find((f) => f.kind === kind);
    if (x && y) return [x, y];
  }
  throw new Error("These two releases do not share a file type that can be read here");
}

export async function compareReleases(eco: Eco, data: Listing, { from, to }: Pair): Promise<Comparison> {
  const [a, b] = pick(data.releases[from].files, data.releases[to].files);
  const [before, after] = await Promise.all([download(a), download(b)]);
  return compareFiles(before, after, eco);
}
