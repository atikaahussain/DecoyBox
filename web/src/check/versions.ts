// Compares version numbers and works out which release a range such as ^1.2.0 or >=2,<3 would install.
// Covers the everyday rules of pip and npm: exact, ranges, caret, tilde, wildcards and "or" lists.
// Pre-releases are only chosen when nothing stable fits, which is what the installers do as well.
// A rule it cannot read is reported as unreadable, so the page never guesses a version.
// Pure functions with no network access, tested in web/tests/check.test.ts.
import type { Eco } from "./parse.ts";

const numbers = (v: string) => (v.replace(/^[v=\s]+/, "").replace(/^\d+!/, "").match(/^\d+(?:\.\d+)*/)?.[0] ?? "0").split(".").map(Number);
export const isPre = (v: string, eco: Eco) => (eco === "npm" ? v.split("+")[0].includes("-") : /\d[._-]?(a|b|c|rc|alpha|beta|pre|preview|dev)[._-]?\d*/i.test(v));

export function compare(a: string, b: string, eco: Eco) {
  const x = numbers(a), y = numbers(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  }
  if (isPre(a, eco) !== isPre(b, eco)) return isPre(a, eco) ? -1 : 1;
  const tail = (v: string) => v.replace(/^[v=\s]+/, "").replace(/^\d+(?:\.\d+)*/, "").split("+")[0];
  return tail(a).localeCompare(tail(b), "en", { numeric: true });
}

const samePrefix = (v: string, want: number[]) => { const n = numbers(v); return want.every((w, i) => (n[i] ?? 0) === w); };

function rule(v: string, text: string, eco: Eco): boolean {
  const m = text.match(/^(===?|!=|~=|>=|<=|>|<|\^|~>?|=)?\s*v?(\d[\w.*+!-]*|[*xX])$/);
  if (!m) throw new Error(`Unreadable version rule ${text}`);
  const [, op = "", want] = m;
  const wild = want.split(".").findIndex((p) => /^[*xX]$/.test(p));
  const given = numbers(want.replace(/\.?[*xX].*$/, "") || "0");
  if (wild === 0) return true;
  if (wild > 0 && op !== "^" && !/[<>]/.test(op)) return samePrefix(v, given.slice(0, wild)) !== (op === "!=");
  const order = compare(v, want.replace(/\.[*xX].*$/, ""), eco);
  switch (op) {
    case ">=": return order >= 0;
    case "<=": return order <= 0;
    case ">": return order > 0;
    case "<": return order < 0 && !(isPre(v, eco) && samePrefix(v, given));
    case "!=": return order !== 0;
    case "~=": return order >= 0 && samePrefix(v, given.slice(0, -1));
    case "~": case "~>": return order >= 0 && samePrefix(v, given.slice(0, 2));
    case "^": {
      const lead = given.findIndex((n) => n > 0);
      return order >= 0 && samePrefix(v, given.slice(0, (lead < 0 ? given.length - 1 : lead) + 1));
    }
    case "": return eco === "npm" && given.length < 3 ? samePrefix(v, given) : order === 0;
    default: return order === 0;
  }
}

export function satisfies(v: string, spec: string, eco: Eco) {
  return spec.split("||").some((part) => {
    const text = part.trim().replace(/^(\S+)\s+-\s+(\S+)$/, ">=$1 <=$2").replace(/([<>=~^])\s+/g, "$1");
    return text.split(/[\s,]+/).filter(Boolean).every((r) => rule(v, r, eco));
  });
}

export function newest(versions: string[], eco: Eco, spec = "") {
  const fit = versions.filter((v) => satisfies(v, spec, eco)).sort((a, b) => compare(b, a, eco));
  return fit.find((v) => !isPre(v, eco)) ?? fit[0] ?? null;
}
