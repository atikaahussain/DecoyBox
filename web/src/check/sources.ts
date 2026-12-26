// Asks PyPI, the npm registry and OSV.dev about packages; all are public and free.
// Only package names and versions are sent. The pasted file itself never leaves the browser.
// lookup() returns every release with its date, or null when the registry has no such package.
// advisories() asks OSV.dev which exact versions are reported as malware (MAL-) or vulnerable.
// Each request gives up after 20 seconds, and a failure is reported instead of being treated as safe.
import type { ReleaseFile } from "./archive.ts";
import type { Dep, Eco } from "./parse.ts";
import { plainName } from "./parse.ts";

export type Release = { time: number; pulled: string; deprecated: string; runsCode: boolean; files: ReleaseFile[] };
export type Listing = { releases: Record<string, Release>; tags: Record<string, string>; held: boolean };
export type Query = { eco: Eco; name: string; version: string | null };

const get = (url: string, init?: RequestInit) => fetch(url, { ...init, signal: AbortSignal.timeout(20000), referrerPolicy: "no-referrer", credentials: "omit" });

async function pypi(name: string): Promise<Listing | null> {
  const res = await get(`https://pypi.org/pypi/${encodeURIComponent(name)}/json`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`PyPI answered with HTTP ${res.status}`);
  const data = await res.json();
  const releases: Listing["releases"] = {};
  for (const [version, files] of Object.entries<any[]>(data.releases ?? {})) {
    if (!files.length) continue;
    releases[version] = {
      time: Math.min(...files.map((f) => Date.parse(f.upload_time_iso_8601))),
      pulled: files.every((f) => f.yanked) ? files[0].yanked_reason || "No reason given" : "",
      deprecated: "", runsCode: files.every((f) => f.packagetype === "sdist"),
      files: files.filter((f) => /-none-any\.whl$|\.tar\.gz$/.test(f.filename)).map((f) => ({
        url: f.url, hash: `sha256:${f.digests?.sha256}`, size: f.size, kind: f.filename.endsWith(".whl") ? "wheel" : "source" })),
    };
  }
  return { releases, tags: {}, held: false };
}

async function npm(name: string): Promise<Listing | null> {
  const res = await get(`https://registry.npmjs.org/${name.replace("/", "%2F")}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`npm answered with HTTP ${res.status}`);
  const data = await res.json();
  const releases: Listing["releases"] = {};
  for (const [version, v] of Object.entries<any>(data.versions ?? {})) {
    releases[version] = {
      time: Date.parse(data.time?.[version] ?? ""), pulled: "",
      deprecated: typeof v.deprecated === "string" ? v.deprecated : "",
      runsCode: ["preinstall", "install", "postinstall"].some((s) => v.scripts?.[s]),
      files: v.dist?.tarball ? [{ url: v.dist.tarball, hash: v.dist.integrity ?? `sha1:${v.dist.shasum}`, size: 0, kind: "npm" }] : [],
    };
  }
  const tags = data["dist-tags"] ?? {};
  return { releases, tags, held: /-security/.test(tags.latest ?? "") };
}

export const lookup = (dep: Dep) => (dep.eco === "PyPI" ? pypi(dep.name) : npm(dep.name));

export async function advisories(queries: Query[]): Promise<string[][]> {
  const found: string[][] = queries.map(() => []);
  let todo = queries.map((q, i) => ({ i, page: "", q }));
  while (todo.length) {
    const batch = todo.splice(0, 500);
    const res = await get("https://api.osv.dev/v1/querybatch", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ queries: batch.map(({ q, page }) => ({
        package: { name: plainName(q.eco, q.name), ecosystem: q.eco },
        ...(q.version && { version: q.version }), ...(page && { page_token: page }),
      })) }),
    });
    if (!res.ok) throw new Error(`OSV.dev answered with HTTP ${res.status}`);
    const { results } = await res.json();
    if (results?.length !== batch.length) throw new Error("OSV.dev sent an incomplete answer");
    results.forEach((r: any, k: number) => {
      found[batch[k].i].push(...(r.vulns ?? []).map((v: any) => String(v.id)));
      if (r.next_page_token) todo.push({ ...batch[k], page: r.next_page_token });
    });
  }
  return found;
}
