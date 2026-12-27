// Compare releases: what a new version of a package can do that the one before it could not.
// It works without Docker: both releases are downloaded, unpacked and read in the browser, never run.
// Typing a name is enough; it compares the newest release with the previous one until told otherwise.
// A link such as #/compare?eco=npm&name=axios opens a comparison directly, which is how results are shared.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { ActionLabel } from "@/components/ui/feedback";
import { EcoPicker } from "./components/Registry";
import type { Comparison } from "./check/compare.ts";
import { compareReleases, defaultPair, listing, type Pair } from "./check/releases.ts";
import type { Eco } from "./check/parse.ts";
import { ago } from "./check/judge.ts";
import type { Listing } from "./check/sources.ts";
import { Changes } from "./Changes";
import { PageHead, Privacy } from "./ui";

type Found = { eco: Eco; name: string; data: Listing; versions: string[]; pair: Pair };
const EXAMPLES: [Eco, string][] = [["PyPI", "requests"], ["npm", "axios"], ["PyPI", "fastapi"]];
const NAME = /^(@[\w.-]+\/)?[\w.-]+$/;

export function Compare({ name: linked, eco: linkedEco, from, to }: Record<"name" | "eco" | "from" | "to", string | null>) {
  const input = useRef<HTMLInputElement>(null);
  const [eco, setEco] = useState<Eco>(linkedEco === "npm" ? "npm" : "PyPI");
  const [name, setName] = useState(linked ?? "");
  const [found, setFound] = useState<Found | null>(null);
  const [result, setResult] = useState<Comparison | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const run = useRef(0);

  async function attempt(work: (current: () => boolean) => Promise<void>) {
    const id = ++run.current;
    const current = () => run.current === id;
    setError("");
    setResult(null);
    try { await work(current); } catch (e) {
      const { name: kind, message } = e as Error;
      if (current()) setError(kind === "TimeoutError" ? "This took too long to download. Try again on a faster connection" : kind === "TypeError" ? "The registry did not answer. Check your connection and try again" : message);
    }
    if (current()) setBusy("");
  }

  async function read(next: Found, current: () => boolean) {
    setFound(next);
    setBusy(`Downloading and reading ${next.pair.from} and ${next.pair.to}`);
    const r = await compareReleases(next.eco, next.data, next.pair);
    if (current()) setResult(r);
  }

  const search = (e: Eco, wanted: string, version?: string, older?: string) => attempt(async (current) => {
    const n = wanted.trim();
    setEco(e); setName(n); setFound(null);
    if (!NAME.test(n) || (e === "PyPI" && n.includes("/"))) {
      input.current?.focus();
      throw new Error(e === "npm" ? "Enter one npm package name, such as axios" : "Enter one Python package name, such as requests");
    }
    setBusy(`Looking up ${n}`);
    const { data, versions } = await listing(e, n);
    if (older && (!versions.includes(older) || older === version)) throw new Error("This link has an unavailable or duplicate release. Compare again to load the latest pair.");
    const pair = older && version && versions.includes(version)
      ? { from: older, to: version }
      : defaultPair(data, versions, e, version);
    if (current()) await read({ eco: e, name: n, data, versions, pair }, current);
  });
  const change = (pair: Pair) => attempt((current) => read({ ...found!, pair }, current));

  useEffect(() => {
    if (linked) search(eco, linked, to ?? undefined, from ?? undefined);
    return () => { run.current++; };
  }, []);

  function edit(next: string, registry: Eco) {
    run.current++;
    setName(next);
    setEco(registry);
    setError("");
    setBusy("");
    setFound(null);
    setResult(null);
  }

  const picker = (label: string, side: keyof Pair) => (
    <Field className="min-w-0 gap-1.5">
      <FieldLabel htmlFor={`compare-${side}`}>{label}</FieldLabel>
      <NativeSelect id={`compare-${side}`} className="w-full min-w-0" value={found!.pair[side]} onChange={(e) => change({ ...found!.pair, [side]: e.target.value })}>
        {found!.versions.map((v) => (
          <NativeSelectOption key={v} value={v} disabled={v === found!.pair[side === "from" ? "to" : "from"]}>{v} ({ago(Date.now() - found!.data.releases[v].time)})</NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );

  return (
    <>
      <PageHead title="Compare releases"
        text="See changed files and new signs of credential access, network activity, or hidden code." />
      <div className="@container space-y-3 border-y py-3 wrap-anywhere">
        <form className="grid items-end gap-3 @min-[510px]:grid-cols-[auto_minmax(0,1fr)_auto]" noValidate onSubmit={(event: FormEvent) => {
          event.preventDefault();
          if (busy) return;
          if (found) change(found.pair);
          else search(eco, name);
        }}>
          <div className="flex flex-col items-start gap-1.5">
            <span aria-hidden className="text-sm font-medium">Registry</span>
            <EcoPicker eco={eco} onChange={next => edit(name, next)} />
          </div>
          <Field className="min-w-0 gap-1.5">
            <FieldLabel htmlFor="compare-package">Package name</FieldLabel>
            <Input id="compare-package" ref={input} value={name} placeholder={eco === "npm" ? "e.g. axios" : "e.g. requests"} maxLength={214}
              autoCapitalize="off" autoComplete="off" spellCheck={false} className="h-10 bg-editor dark:bg-editor"
              aria-describedby={error && !found ? "compare-error" : undefined} aria-invalid={!!error && !found}
              onChange={e => edit(e.target.value, eco)} />
          </Field>
          <Button type="submit" size="lg" disabled={!!busy}>
            <ActionLabel busy={!!busy} idle="Compare" active={<><Spinner aria-hidden />Comparing…</>} />
          </Button>
        </form>
        {found && <div className="grid gap-2.5 border-t pt-3 @min-[420px]:grid-cols-2">{picker("From release", "from")}{picker("To release", "to")}</div>}
        {error && <FieldError id="compare-error">{error}</FieldError>}
        {!found && !busy && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span className="mr-1">Try a package</span>
            {EXAMPLES.map(([e, n]) => <Button key={n} variant="secondary" size="sm" className="font-mono" aria-label={`Compare ${n} on ${e}`} onClick={() => search(e, n)}>{n}</Button>)}
          </div>
        )}
        {busy && <p className="text-xs text-muted-foreground" role="status">{busy}</p>}
      </div>
      <Privacy>Nothing is installed or run. Files come straight from PyPI or npm, and are opened only if they match the registry's checksum.</Privacy>
      {result && found && <Changes key={JSON.stringify(found.pair)} result={result} eco={found.eco} name={found.name} pair={found.pair} />}
    </>
  );
}
