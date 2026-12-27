// Turns pasted text into a list of packages to check. Everything here runs in the browser.
// Understands requirements.txt, pyproject.toml, uv.lock, poetry.lock, package.json and package-lock.json.
// Also understands install commands such as pip install, uv add, npm install, pnpm add and yarn add.
// A bare name on its own line belongs to whichever registry the visitor picked.
// Links, local folders and lines that make no sense are returned as skipped, never silently dropped.
export type Eco = "PyPI" | "npm";
export type Dep = { eco: Eco; name: string; spec: string; version: string | null };
export type Parsed = { deps: Dep[]; skipped: string[] };

const REQUIREMENT = /^([A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?)\s*(?:\[[^\]]*\])?\s*\(?((?:(?:===?|[<>!~]=|[<>])\s*[\w.*+!-]+\s*,?\s*)*)\)?$/;
const NPM = /^((?:@[a-z0-9~-][\w.~-]*\/)?[A-Za-z0-9~_-][\w.~-]*)(?:@(.+))?$/;
const EXACT = /^[=v\s]*(\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?)$/;
const PY_COMMAND = /^(?:sudo\s+)?(?:python3?\s+-m\s+)?(?:uv\s+)?(?:pip3?\s+install|pipx\s+install|uv\s+add|add|poetry\s+add|uvx)\s+/;
const JS_COMMAND = /^(?:sudo\s+)?(?:(?:npm|pnpm|bun)\s+(?:install|i|add)|yarn\s+add|npx|pnpm\s+dlx)\s+/;
const TAKES_VALUE = /^(?:-r|-c|-i|-t|-e|--requirement|--constraint|--index-url|--extra-index-url|--target|--group)$/;

export const plainName = (eco: Eco, name: string) => (eco === "PyPI" ? name.toLowerCase().replace(/[-_.]+/g, "-") : name);

function python(text: string): Dep | null {
  const m = text.split(";")[0].trim().match(REQUIREMENT);
  if (!m) return null;
  const spec = m[2].replace(/\s+/g, "").replace(/,$/, "");
  const exact = spec.match(/^===?([^,*]+)$/);
  return { eco: "PyPI", name: m[1], spec, version: exact ? exact[1] : null };
}

function node(name: string, spec: string): Dep | null {
  if (spec.startsWith("npm:")) return token(spec.slice(4));
  if (/[:/]/.test(spec) || !NPM.test(name)) return null;
  return { eco: "npm", name, spec, version: spec.match(EXACT)?.[1] ?? null };
}

function token(text: string): Dep | null {
  const m = text.match(NPM);
  return m ? node(m[1], m[2] ?? "") : null;
}

function fromJson(text: string): Parsed {
  const data = JSON.parse(text);
  const deps: Dep[] = [], skipped: string[] = [];
  const direct = { ...data.dependencies, ...data.devDependencies, ...data.optionalDependencies };
  if (data.packages && typeof data.packages === "object") {
    const root = data.packages[""] ?? {};
    const first = new Set(Object.keys({ ...root.dependencies, ...root.devDependencies }));
    for (const [path, p] of Object.entries<any>(data.packages)) {
      if (!path.includes("node_modules/") || p.link || !p.version) continue;
      const name = p.name ?? path.slice(path.lastIndexOf("node_modules/") + 13);
      const dep = node(name, String(p.version));
      if (!dep) skipped.push(name);
      else if (first.has(name)) deps.unshift(dep);
      else deps.push(dep);
    }
    return { deps, skipped };
  }
  for (const [name, value] of Object.entries<any>(direct)) {
    const dep = node(name, String(typeof value === "object" ? value?.version ?? "" : value));
    if (dep) deps.push(dep); else skipped.push(name);
  }
  return { deps, skipped };
}

function fromLock(text: string): Parsed {
  const deps: Dep[] = [];
  for (const block of text.split(/^\[\[package\]\]\s*$/m).slice(1)) {
    const name = block.match(/^name\s*=\s*"([^"]+)"/m)?.[1];
    const version = block.match(/^version\s*=\s*"([^"]+)"/m)?.[1];
    if (name && version && !/^source\s*=\s*\{\s*(editable|virtual|directory)/m.test(block)) {
      deps.push({ eco: "PyPI", name, spec: `==${version}`, version });
    }
  }
  return { deps, skipped: [] };
}

function fromProject(text: string): Parsed {
  const deps: Dep[] = [], skipped: string[] = [];
  for (const list of text.matchAll(/^\s*dependencies\s*=\s*\[([\s\S]*?)\]\s*$/gm)) {
    for (const [, , item] of list[1].matchAll(/(["'])(.*?)\1/g)) {
      const dep = python(item);
      if (dep) deps.push(dep); else skipped.push(item);
    }
  }
  return { deps, skipped };
}

function fromLines(text: string, fallback: Eco): Parsed {
  const deps: Dep[] = [], skipped: string[] = [];
  const add = (dep: Dep | null, source: string) => { if (dep) deps.push(dep); else skipped.push(source); };
  for (const raw of text.replace(/\\\r?\n/g, " ").split(/\r?\n/)) {
    const line = raw.replace(/(^|\s)#.*$/, "").replace(/\s--hash=\S+/g, "").replace(/^\s*(?:[$>]|PS>)\s+/, "").trim();
    if (!line) continue;
    const js = JS_COMMAND.test(line);
    if (js || PY_COMMAND.test(line)) {
      const words = line.replace(js ? JS_COMMAND : PY_COMMAND, "").split(/\s+/).map((w) => w.replace(/^["']|["']$/g, ""));
      words.forEach((w, i) => {
        if (w.startsWith("-") || !w) return;
        if (TAKES_VALUE.test(words[i - 1] ?? "")) skipped.push(`${words[i - 1]} ${w}`);
        else add(js ? token(w) : python(w), w);
      });
    } else if (line.startsWith("-")) {
      skipped.push(line);
    } else if (line.startsWith("@") || /^[\w.-]+@[\d^~<>=vl]/.test(line)) {
      add(token(line), line);
    } else {
      add(fallback === "npm" && !/[<>=!~]/.test(line) ? token(line) : python(line), line);
    }
  }
  return { deps, skipped };
}

export function parse(text: string, fallback: Eco): Parsed {
  const body = text.trim();
  let found: Parsed;
  if (body.startsWith("{")) {
    try { found = fromJson(body); } catch { throw new Error("This looks like JSON but it is cut off or invalid. Paste the whole file"); }
  } else if (/^\[\[package\]\]/m.test(body)) found = fromLock(body);
  else if (/^\[(project|build-system|tool\.)/m.test(body)) found = fromProject(body);
  else found = fromLines(body, fallback);
  const seen = new Set<string>();
  const deps = found.deps.filter((d) => {
    const key = `${d.eco}:${plainName(d.eco, d.name)}:${d.version ?? d.spec}`;
    return !seen.has(key) && seen.add(key);
  });
  return { deps, skipped: found.skipped };
}

// Build a replayable query from parsed dependencies only. Never share a raw manifest,
// comments, skipped URLs or specs that would change meaning as install commands.
export function shareQuery(deps: Dep[]): string | null {
  if (!deps.length || deps.length > 150) return null;
  const commands: string[] = [];
  for (const { eco, name, spec } of deps) {
    if (eco === "npm" && !/^[\w.~^+*-]*$/.test(spec)) return null;
    commands.push(eco === "npm" ? `npm install ${name}${spec ? "@" + spec : ""}` : `pip install ${name}${spec}`);
  }
  const query = commands.join("\n");
  if (query.length > 2000) return null;
  const replay = parse(query, "PyPI");
  if (replay.skipped.length || replay.deps.length !== deps.length || replay.deps.some((d, i) =>
    d.eco !== deps[i].eco || d.name !== deps[i].name || d.spec !== deps[i].spec || d.version !== deps[i].version
  )) return null;
  return query;
}
