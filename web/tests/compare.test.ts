// Tests for comparing two releases. Run with: npm test.
// Uses the harmless sample packages in samples/dist plus small archives built here in memory.
// Checks that new behaviour is reported and that unchanged or old behaviour is not.
// Checks that a file with the wrong checksum, wrong host or huge size is never opened.
// Nothing is downloaded: the download tests use a fake fetch.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gzipSync, strToU8, zipSync } from "fflate";
import { download, unpack, untar, type Files } from "../src/check/archive.ts";
import { compareFiles } from "../src/check/compare.ts";
import { defaultPair, pick, previous } from "../src/check/releases.ts";

const files = (o: Record<string, string>): Files => new Map(Object.entries(o).map(([k, v]) => [k, strToU8(v)]));
const titles = (a: Record<string, string>, b: Record<string, string>, eco: "PyPI" | "npm" = "PyPI") => compareFiles(files(a), files(b), eco).findings.map((f) => f.title);
const sample = (name: string) => unpack(new Uint8Array(readFileSync(new URL(`../../samples/dist/${name}-0.1.tar.gz`, import.meta.url))), "source");

test("reports what a stealer added to a clean sample", () => {
  const { findings, files: changed } = compareFiles(sample("benign"), sample("direct"), "PyPI");
  assert.deepEqual(findings.map((f) => f.title), ["Now reads places where credentials are kept", "Now connects to the internet", "Now reads environment variables"]);
  assert.match(findings[0].lines[0].text, /OPENAI_API_KEY/);
  assert.ok(changed.some((f) => f.path === "sample_direct.py" && f.status === "added"));
});

test("stays quiet about unchanged, moved, commented and long-standing code", () => {
  const net = "import urllib.request\nx = 1\n";
  assert.deepEqual(titles({ "a.py": net }, { "a.py": net }), []);
  assert.deepEqual(titles({ "a.py": net }, { "a.py": "x = 1\nimport urllib.request\n" }), []);
  assert.deepEqual(titles({ "a.py": net }, { "a.py": `${net}import urllib.parse\n` }), []);
  assert.deepEqual(titles({ "a.py": "x = 1" }, { "a.py": "x = 1\n# exec(payload)" }), []);
  assert.deepEqual(titles({ "a.js": "a" }, { "a.js": "a\nconst m = re.exec(s)" }, "npm"), []);
  assert.deepEqual(titles({ "a.js": "eval(a)" }, { "a.js": `eval(b)${" ".repeat(1000)};` }, "npm"), []);
  assert.deepEqual(titles({ "a.py": "exec(a)" }, { "a.py": "exec(a)\nexec(b)" }), ["Has more code that builds or unpacks code while running"]);
});

test("reports new dependencies, install scripts, start-up hooks and compiled files", () => {
  const found = compareFiles(files({ "package.json": '{"dependencies":{"a":"1"}}' }),
    files({ "package.json": '{"dependencies":{"a":"1","plain-crypto-js":"4"},"scripts":{"postinstall":"node x.js","test":"y"}}' }), "npm").findings;
  assert.deepEqual(found.map((f) => f.title), ["Installs a new package", "Runs a new script during install"]);
  assert.deepEqual(found[0].deps, ["plain-crypto-js"]);
  const meta = "Name: x\nRequires-Dist: Six_Two (>=1)\nRequires-Dist: pytest; extra == 'test'\n\nRequires-Dist: fake";
  assert.deepEqual(titles({ "dist-info/METADATA": "Name: x\n" }, { "dist-info/METADATA": meta, "z.pth": "import evil", "m.so": "\0" }),
    ["Installs a new package", "Runs every time Python starts", "Adds compiled files"]);
});

test("reads wheels and long tar names, and lines up versioned folders", () => {
  const wheel = unpack(zipSync({ "x-1.0.dist-info/METADATA": strToU8("a"), "x/__init__.py": strToU8("b") }), "wheel");
  assert.deepEqual([...wheel.keys()].sort(), ["dist-info/METADATA", "x/__init__.py"]);
  const entry = (name: string, type: string, body: string) => {
    const block = new Uint8Array(512 + Math.ceil(body.length / 512) * 512);
    block.set(strToU8(name)); block.set(strToU8(body.length.toString(8).padStart(11, "0")), 124); block.set(strToU8(type), 156); block.set(strToU8(body), 512);
    return [...block];
  };
  const long = `package/${"d/".repeat(80)}a.js`;
  assert.deepEqual([...untar(new Uint8Array([...entry("p", "x", `${long.length + 10} path=${long}\n`), ...entry("cut", "0", "hi"), ...entry("package/b.js", "0", "yo")])).keys()], [long, "package/b.js"]);
});

test("refuses files that are not what the registry published", async (t) => {
  const data = gzipSync(new Uint8Array(1024));
  t.mock.method(globalThis, "fetch", async () => new Response(data));
  const url = "https://registry.npmjs.org/x/-/x-1.0.0.tgz";
  const good = `sha512-${createHash("sha512").update(data).digest("base64")}`;
  assert.equal((await download({ url, hash: good, size: 0, kind: "npm" })).size, 0);
  assert.equal((await download({ url, hash: `sha256:${createHash("sha256").update(data).digest("hex")}`, size: 0, kind: "npm" })).size, 0);
  await assert.rejects(download({ url, hash: `sha256:${"0".repeat(64)}`, size: 0, kind: "npm" }), /checksum/);
  await assert.rejects(download({ url, hash: "", size: 0, kind: "npm" }), /checksum/);
  await assert.rejects(download({ url: "https://evil.example/x.tgz", hash: good, size: 0, kind: "npm" }), /not hosted/);
  await assert.rejects(download({ url, hash: good, size: 99_000_000, kind: "npm" }), /too large/);
  const bomb = gzipSync(new Uint8Array(1024)); new DataView(bomb.buffer).setUint32(bomb.length - 4, 4_000_000_000, true);
  assert.throws(() => unpack(bomb, "npm"), /too large/);
});

test("picks sensible releases to compare", () => {
  const data = { releases: {}, tags: { latest: "2.0.0" }, held: false };
  const versions = ["3.0.0-beta.1", "2.0.0", "2.0.0-rc.1", "1.9.0"];
  assert.deepEqual(defaultPair(data, versions, "npm"), { from: "1.9.0", to: "2.0.0" });
  assert.equal(previous(versions, "3.0.0-beta.1", "npm"), "2.0.0");
  assert.throws(() => defaultPair(data, versions, "npm", "9.9.9"), /not on npm/);
  const file = (kind: "wheel" | "source") => ({ url: "", hash: "", size: 0, kind });
  assert.equal(pick([file("source"), file("wheel")], [file("source")])[0].kind, "source");
  assert.throws(() => pick([file("wheel")], [file("source")]), /file type/);
});
