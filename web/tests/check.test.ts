// Tests for the instant check. Run with: npm test (Node's own test runner, no extra packages).
// Covers reading each supported file format, version ranges, lookalike names and verdicts.
// The network is never used: verdict tests pass in made-up facts, and runCheck gets a fake fetch.
// The most important rule is tested directly: a failed source must never look like a clean result.
// Package names here are examples only and nothing is downloaded.
import assert from "node:assert/strict";
import test from "node:test";
import { judge, lookalike, type Facts } from "../src/check/judge.ts";
import { parse, shareQuery } from "../src/check/parse.ts";
import { runCheck } from "../src/check/run.ts";
import { compare, newest, satisfies } from "../src/check/versions.ts";

const brief = (text: string, eco: "PyPI" | "npm" = "PyPI") => parse(text, eco).deps.map((d) => `${d.eco} ${d.name} ${d.version ?? `(${d.spec})`}`);
const NOW = Date.parse("2026-12-26");
const release = (daysOld: number, extra = {}) => ({ time: NOW - daysOld * 86_400_000, pulled: "", deprecated: "", runsCode: false, files: [], ...extra });
const facts = (extra: Partial<Facts> = {}): Facts => ({
  dep: { eco: "PyPI", name: "thing", spec: "", version: null }, version: "1.0", ids: [], near: null, problem: "", now: NOW,
  listing: { releases: { "1.0": release(400) }, tags: {}, held: false }, ...extra,
});

test("reads requirements files", () => {
  const { skipped } = parse("-r base.txt\ngit+https://x.y/z\npkg @ https://x.y/z.whl\nhello world", "PyPI");
  assert.equal(skipped.length, 4);
  assert.deepEqual(brief("# note\nrequests==2.19.0  # old\nuvicorn[standard]>=0.30,<1 ; python_version > '3.8'\nnumpy\nsix==1.16.0 \\\n  --hash=sha256:aa\nDjango ~= 5.0\nrequests==2.19.0"),
    ["PyPI requests 2.19.0", "PyPI uvicorn (>=0.30,<1)", "PyPI numpy ()", "PyPI six 1.16.0", "PyPI Django (~=5.0)"]);
});

test("reads install commands and bare npm names", () => {
  assert.deepEqual(brief("$ pip install -U requests 'flask>=3'\nuv add httpx\nnpm i -D axios@1.14.1 @types/node@^22 left-pad"),
    ["PyPI requests ()", "PyPI flask (>=3)", "PyPI httpx ()", "npm axios 1.14.1", "npm @types/node (^22)", "npm left-pad ()"]);
  assert.deepEqual(brief("axios\n@scope/pkg", "npm"), ["npm axios ()", "npm @scope/pkg ()"]);
});

test("reads JSON and lock files", () => {
  assert.deepEqual(brief('{"dependencies":{"react":"^19.0.0","local":"file:../x","old":"npm:real@1.0.0"},"devDependencies":{"vite":"8.0.0"}}'),
    ["npm react (^19.0.0)", "npm real 1.0.0", "npm vite 8.0.0"]);
  assert.deepEqual(brief('{"lockfileVersion":3,"packages":{"":{"dependencies":{"b":"^2"}},"node_modules/a":{"version":"1.0.0"},"node_modules/b":{"version":"2.0.0"},"node_modules/b/node_modules/@s/c":{"version":"3.0.0"}}}'),
    ["npm b 2.0.0", "npm a 1.0.0", "npm @s/c 3.0.0"]);
  assert.deepEqual(brief('[[package]]\nname = "mine"\nversion = "0.1"\nsource = { editable = "." }\n\n[[package]]\nname = "six"\nversion = "1.17.0"\n'), ["PyPI six 1.17.0"]);
  assert.deepEqual(brief('[project]\nname = "x"\ndependencies = [\n  "uvicorn[standard]>=0.3",\n  "six",\n]\n'), ["PyPI uvicorn (>=0.3)", "PyPI six ()"]);
  assert.throws(() => parse('{"dependencies":', "npm"), /cut off/);
});

test("understands version ranges", () => {
  assert.ok(compare("1.10.0", "1.9.9", "npm") > 0 && compare("2.0rc1", "2.0", "PyPI") < 0 && compare("1.0", "1.0.0", "PyPI") === 0);
  const cases: [string, string, "npm" | "PyPI", boolean][] = [
    ["1.9.0", "^1.2.0", "npm", true], ["2.0.0", "^1.2.0", "npm", false], ["0.3.0", "^0.2.1", "npm", false], ["0.2.9", "^0.2.1", "npm", true],
    ["1.2.9", "~1.2.3", "npm", true], ["1.3.0", "~1.2.3", "npm", false], ["3.1.0", "1.x || >=3.0.0 <4", "npm", true], ["1.5.0", "1", "npm", true],
    ["2.3.0", "1.0.0 - 2.5.0", "npm", true], ["5.9", "~=5.0", "PyPI", true], ["6.0", "~=5.0", "PyPI", false], ["5.0.9", "~=5.0.1", "PyPI", true],
    ["2.1.5", "==2.1.*", "PyPI", true], ["2.0", ">=1,<2", "PyPI", false], ["1.5", ">=1,!=1.5", "PyPI", false],
  ];
  for (const [v, spec, eco, want] of cases) assert.equal(satisfies(v, spec, eco), want, `${v} ${spec}`);
  assert.equal(newest(["1.0.0", "2.0.0-beta.1", "1.2.0"], "npm"), "1.2.0");
});

test("spots lookalike names but not the popular ones", () => {
  const known = ["requests", "python-dateutil", "axios"];
  assert.equal(lookalike("PyPI", "reqeusts", known), "requests");
  assert.equal(lookalike("PyPI", "pythondateutil", known), "python-dateutil");
  assert.equal(lookalike("PyPI", "Requests", known), null);
  assert.equal(lookalike("PyPI", "flask", known), null);
});

test("judges each situation", () => {
  assert.equal(judge(facts()).verdict, "ALLOW");
  assert.equal(judge(facts({ ids: ["MAL-2026-1"] })).verdict, "BLOCK");
  assert.equal(judge(facts({ ids: ["GHSA-x"] })).verdict, "WARN");
  assert.equal(judge(facts({ listing: null, version: null })).verdict, "WARN");
  assert.equal(judge(facts({ version: "9.9" })).verdict, "WARN");
  assert.equal(judge(facts({ near: "things" })).verdict, "WARN");
  assert.match(judge(facts({ listing: { releases: { "0.9": release(400), "1.0": release(2) }, tags: {}, held: false } })).findings[0].title, /2 days ago/);
  assert.equal(judge(facts({ ids: null })).verdict, "INCONCLUSIVE");
  assert.equal(judge(facts({ listing: undefined, problem: "down" })).verdict, "INCONCLUSIVE");
});

test("suggests a cleaner version without going backwards or hiding a major change", async (t) => {
  const file = [{ upload_time_iso_8601: "2020-01-01T00:00:00Z", yanked: false, packagetype: "bdist_wheel", filename: "x.whl" }];
  t.mock.method(globalThis, "fetch", async (url: string, init: any) => {
    if (url.includes("pypi.org")) return Response.json({ releases: { "1.0": file, "1.1": file, "1.2": file, "2.0": file } });
    const flaws = (v: string) => (v === "1.1" || v === "1.2" ? 2 : 0);
    return Response.json({ results: JSON.parse(init.body).queries.map((q: any) => ({ vulns: Array.from({ length: flaws(q.version) }, (_, i) => ({ id: `GHSA-${i}` })) })) });
  });
  const [r, copycat] = await runCheck(parse("zz-example==1.1\nreqeusts==1.1", "PyPI").deps, () => {});
  assert.deepEqual([r.better, r.major], ["2.0", true]);
  assert.equal(copycat.verdict, "WARN");
  assert.equal(copycat.better, null);
});

test("a failed source never looks clean", async (t) => {
  const file = (time: string) => [{ upload_time_iso_8601: time, yanked: false, packagetype: "bdist_wheel", filename: "x.whl" }];
  const registry = { releases: { "1.0": file("2020-01-01T00:00:00Z"), "1.1": file("2021-01-01T00:00:00Z") } };
  let osvUp = true;
  t.mock.method(globalThis, "fetch", async (url: string, init: any) => {
    if (url.includes("pypi.org")) return url.includes("broken") ? Promise.reject(new TypeError("offline")) : Response.json(registry);
    if (!osvUp) throw new TypeError("offline");
    const { queries } = JSON.parse(init.body);
    return Response.json({ results: queries.map((q: any) => (q.version === "1.1" ? { vulns: [{ id: "MAL-1" }] } : {})) });
  });
  const deps = parse("good==1.0\nbad\nbroken", "PyPI").deps;
  const up = await runCheck(deps, () => {});
  assert.deepEqual(up.map((r) => r.verdict), ["ALLOW", "BLOCK", "INCONCLUSIVE"]);
  assert.equal(up[1].better, "1.0");
  osvUp = false;
  assert.deepEqual((await runCheck(deps, () => {})).map((r) => r.verdict), ["INCONCLUSIVE", "INCONCLUSIVE", "INCONCLUSIVE"]);
});

test("report links contain only replayable dependencies with their registry", () => {
  const { deps } = parse("axios\n@scope/tool@^1.0.0\npip install six==1.16.0 # private notes\n--index-url https://private.example", "npm");
  const query = shareQuery(deps);
  assert.equal(query, "npm install axios\nnpm install @scope/tool@^1.0.0\npip install six==1.16.0");
  assert.deepEqual(parse(query, "PyPI").deps, deps);
  assert.equal(shareQuery(parse('{"dependencies":{"foo":">=1 <3"}}', "npm").deps), null);
  assert.equal(shareQuery([]), null);
});
