// Compares two releases of a package and says what the newer one can do that the older one could not.
// Only new lines of code are searched, so long-standing behaviour is not reported again.
// It also reports new dependencies, install scripts, start-up hooks and compiled files.
// This is reading, not running: code that hides its purpose well enough can get past it.
// Pure functions over unpacked files, tested in web/tests/compare.test.ts.
import type { Files } from "./archive.ts";
import type { Eco } from "./parse.ts";

export type Line = { path: string; line: number; text: string };
export type Finding = { title: string; detail: string; lines: Line[]; deps?: string[] };
export type FileChange = { path: string; status: "added" | "changed" | "removed"; added: Line[]; binary: boolean };
export type Comparison = { findings: Finding[]; files: FileChange[]; same: number };

const CODE = /\.(py|pth|js|cjs|mjs|ts|cts|mts|jsx|tsx|sh|ps1|bat)$/i;
const COMPILED = /\.(so|pyd|dll|exe|node|dylib|wasm|pyc)$/i;
const MINIFIED = 1000;
const COMMENT = /^\s*(#|\/\/|\*|\/\*)/;
const RULES = [
  { always: true, able: "reads places where credentials are kept", re: /\.aws\/|\.netrc|id_(rsa|ed25519|ecdsa)|\.npmrc|\.pypirc|\.kube\/|\.docker\/config|\.git-credentials|['"/]\.env['"]|\.ssh\b|(SECRET_ACCESS_KEY|GITHUB_TOKEN|NPM_TOKEN|_API_KEY)\b/,
    detail: "Files and variables such as ~/.aws and API keys are what credential stealers look for" },
  { always: true, able: "builds or unpacks code while running", re: /(?<![.\w])(exec|eval)\s*\(|new Function\s*\(|b64decode|\batob\s*\(|fromCharCode|marshal\.loads|zlib\.decompress|,\s*['"]base64['"]\s*\)/,
    detail: "Malware often hides its real code this way. Honest packages sometimes do it too" },
  { always: false, able: "starts other programs", re: /\bsubprocess\b|os\.(system|popen|exec)|child_process|\b(execSync|spawnSync|spawn|execFile)\s*\(/,
    detail: "It can run commands on the machine that installs or imports it" },
  { always: false, able: "connects to the internet", re: /\burllib|\brequests\.(get|post|put|request|Session)|http\.client|\bsocket\.(socket|create_connection)|\bfetch\s*\(|XMLHttpRequest|\bhttps?\.(request|get)\s*\(|\b(aiohttp|httpx)\b/,
    detail: "New network access is worth understanding, especially in a package that had no need for it" },
  { always: false, able: "reads environment variables", re: /os\.environ|os\.getenv|process\.env/,
    detail: "Environment variables often hold passwords and keys" },
];

const text = (b: Uint8Array | undefined) => (b ? new TextDecoder().decode(b) : "");
const isBinary = (b: Uint8Array) => b.subarray(0, 8000).includes(0);
const equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

function newLines(path: string, before: string, after: string): Line[] {
  const seen = new Map<string, number>();
  for (const l of before.split(/\r?\n/)) seen.set(l.trim(), (seen.get(l.trim()) ?? 0) + 1);
  return after.split(/\r?\n/).flatMap((l, i) => {
    const key = l.trim(), left = seen.get(key) ?? 0;
    if (left) seen.set(key, left - 1);
    return left || !key ? [] : [{ path, line: i + 1, text: l }];
  });
}

function manifest(files: Files) {
  try { return JSON.parse(text(files.get("package.json"))) ?? {}; } catch { return {}; }
}

function dependencies(files: Files, eco: Eco): string[] {
  if (eco === "npm") {
    const m = manifest(files);
    return Object.keys({ ...m.dependencies, ...m.optionalDependencies });
  }
  const meta = text(files.get("dist-info/METADATA") ?? files.get("PKG-INFO")).split(/\r?\n\r?\n/)[0];
  return [...meta.matchAll(/^Requires-Dist:\s*([\w.-]+)(?!.*extra\s*==)/gm)].map((m) => m[1].toLowerCase().replace(/[-_.]+/g, "-"));
}

export function compareFiles(before: Files, after: Files, eco: Eco): Comparison {
  const files: FileChange[] = [];
  let same = 0;
  for (const [path, body] of after) {
    const old = before.get(path);
    if (old && equal(old, body)) { same += 1; continue; }
    if (path === "dist-info/RECORD") continue;
    const binary = isBinary(body);
    files.push({ path, status: old ? "changed" : "added", binary, added: binary ? [] : newLines(path, text(old), text(body)) });
  }
  for (const path of before.keys()) if (!after.has(path)) files.push({ path, status: "removed", binary: false, added: [] });

  const findings: Finding[] = [];
  const had = new Set(dependencies(before, eco));
  const deps = [...new Set(dependencies(after, eco))].filter((d) => !had.has(d));
  if (deps.length) findings.push({ title: `Installs ${deps.length === 1 ? "a new package" : `${deps.length} new packages`}`, detail: "Attackers often hide the harmful part in an added dependency", lines: [], deps });

  const was = manifest(before).scripts ?? {}, now = manifest(after).scripts ?? {};
  const hooks = eco === "npm" ? ["preinstall", "install", "postinstall"].filter((k) => typeof now[k] === "string" && now[k] !== was[k]) : [];
  if (hooks.length) findings.push({ title: "Runs a new script during install", detail: "This runs as soon as the package is installed, before you use it", lines: hooks.map((k) => ({ path: "package.json", line: 0, text: `${k}: ${now[k]}` })) });

  const startup = files.filter((f) => f.path.endsWith(".pth") && f.added.some((l) => /^\s*import\b/.test(l.text)));
  if (startup.length) findings.push({ title: "Runs every time Python starts", detail: "A .pth file runs its code even if you never import the package", lines: startup.flatMap((f) => f.added) });

  const compiled = files.filter((f) => f.status === "added" && COMPILED.test(f.path));
  if (compiled.length) findings.push({ title: "Adds compiled files", detail: "Compiled code cannot be read here", lines: compiled.map((f) => ({ path: f.path, line: 0, text: "" })) });

  const oldCode = [...before].filter(([p, b]) => CODE.test(p) && !isBinary(b)).flatMap(([, b]) => text(b).split(/\r?\n/)).filter((l) => !COMMENT.test(l));
  const newCode = files.filter((f) => CODE.test(f.path)).flatMap((f) => f.added).filter((l) => !COMMENT.test(l.text));
  for (const r of RULES) {
    const before = oldCode.some((l) => r.re.test(l));
    const lines = newCode.filter((l) => r.re.test(l.text) && !(before && l.text.length > MINIFIED));
    if (!lines.length || (before && !r.always)) continue;
    findings.push({ title: before ? `Has more code that ${r.able}` : `Now ${r.able}`, detail: r.detail, lines });
  }
  const rank = { added: 0, changed: 1, removed: 2 };
  files.sort((a, b) => rank[a.status] - rank[b.status] || a.path.localeCompare(b.path));
  return { findings, files, same };
}
