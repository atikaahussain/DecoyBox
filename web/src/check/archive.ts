// Downloads one published release and unpacks it in memory, without installing or running anything.
// The file must come from PyPI or npm, and its checksum must match the one the registry published.
// Wheels are zip files; source packages and npm packages are compressed tar files.
// Size limits stop a huge or booby-trapped archive from freezing the page.
// The result maps each path to its bytes, with version numbers removed from folder names so releases line up.
import { gunzipSync, unzipSync } from "fflate";

export type ReleaseFile = { url: string; hash: string; size: number; kind: "wheel" | "source" | "npm" };
export type Files = Map<string, Uint8Array>;

const HOSTS = /^https:\/\/(files\.pythonhosted\.org|registry\.npmjs\.org)\//;
const MAX_PACKED = 25_000_000, MAX_UNPACKED = 150_000_000;
const TOO_BIG = "This release is too large to compare in a browser";
const decode = (b: Uint8Array) => new TextDecoder().decode(b);

async function verify(data: Uint8Array<ArrayBuffer>, expected: string) {
  const [, algo, , want] = expected.match(/^sha(1|256|512)([-:])(\S+)/) ?? [];
  if (!want) throw new Error("The registry gave no checksum for this release, so it was not opened");
  const sum = new Uint8Array(await crypto.subtle.digest(`SHA-${algo}`, data));
  const hex = [...sum].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (want !== hex && want !== btoa(String.fromCharCode(...sum))) {
    throw new Error("The download does not match the registry's checksum, so it was not opened");
  }
}

export function untar(data: Uint8Array): Files {
  const files: Files = new Map();
  let longName = "";
  for (let at = 0; at + 512 <= data.length && data[at];) {
    const text = (from: number, length: number) => decode(data.subarray(at + from, at + from + length)).split("\0")[0];
    const size = parseInt(text(124, 12).trim() || "0", 8);
    if (!(size >= 0)) throw new Error("This release's archive could not be read");
    const body = data.subarray(at + 512, at + 512 + size);
    const type = text(156, 1) || "0";
    if (type === "x") longName = decode(body).match(/(?:^|\n)\d+ path=([^\n]*)/)?.[1] ?? "";
    else if (type === "L") longName = decode(body).split("\0")[0];
    else {
      const prefix = text(257, 5) === "ustar" ? text(345, 155) : "";
      if (type === "0") files.set(longName || (prefix ? `${prefix}/` : "") + text(0, 100), body);
      if (type !== "g") longName = "";
    }
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}

export function unpack(data: Uint8Array, kind: ReleaseFile["kind"]): Files {
  const files: Files = new Map();
  if (kind === "wheel") {
    let total = 0;
    const entries = unzipSync(data, { filter: (f) => {
      if ((total += f.originalSize) > MAX_UNPACKED) throw new Error(TOO_BIG);
      return !f.name.endsWith("/");
    } });
    for (const [path, body] of Object.entries(entries)) files.set(path.replace(/^[^/]+\.(dist-info|data)\//, "$1/"), body);
    return files;
  }
  const size = new DataView(data.buffer, data.byteOffset + data.length - 4, 4).getUint32(0, true);
  if (size > MAX_UNPACKED) throw new Error(TOO_BIG);
  for (const [path, body] of untar(gunzipSync(data))) files.set(path.replace(/^(\.\/)?[^/]+\//, ""), body);
  return files;
}

export async function download(file: ReleaseFile): Promise<Files> {
  if (!HOSTS.test(file.url)) throw new Error("This release is not hosted by its registry, so it was not opened");
  if (file.size > MAX_PACKED) throw new Error(TOO_BIG);
  const res = await fetch(file.url, { signal: AbortSignal.timeout(120000), referrerPolicy: "no-referrer", credentials: "omit" });
  if (!res.ok) throw new Error(`The registry answered with HTTP ${res.status}`);
  if (Number(res.headers.get("content-length")) > MAX_PACKED) throw new Error(TOO_BIG);
  const data = new Uint8Array(await res.arrayBuffer());
  await verify(data, file.hash);
  return unpack(data, file.kind);
}
