// Compare releases: what a new version of a package can do that the one before it could not.
// It works without Docker: both releases are downloaded, unpacked and read in the browser, never run.
// Typing a name is enough; it compares the newest release with the previous one until told otherwise.
// A link such as #/compare?eco=npm&name=axios opens a comparison directly, which is how results are shared.
// EcoPicker, the Python or npm switch, lives here and is also used on the Check page.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Comparison } from "./check/compare.ts";
import { compareReleases, defaultPair, listing, type Pair } from "./check/releases.ts";
import type { Eco } from "./check/parse.ts";
import { ago } from "./check/judge.ts";
import type { Listing } from "./check/sources.ts";
import { Changes } from "./Changes";
import { PageHead } from "./ui";

type Found = { eco: Eco; name: string; data: Listing; versions: string[]; pair: Pair };
const EXAMPLES: [Eco, string][] = [["PyPI", "requests"], ["npm", "axios"], ["PyPI", "fastapi"]];
const NAME = /^(@[\w.-]+\/)?[\w.-]+$/;

export function EcoPicker({ eco, onChange }: { eco: Eco; onChange: (e: Eco) => void }) {
  return (
    <Tabs value={eco} onValueChange={(v) => onChange(v as Eco)}>
      <TabsList aria-label="Registry for plain names"><TabsTrigger value="PyPI" className="px-2.5">Python</TabsTrigger><TabsTrigger value="npm" className="px-2.5">npm</TabsTrigger></TabsList>
    </Tabs>
  );
}

export function Compare({ name: linked, eco: linkedEco, from, to }: Record<"name" | "eco" | "from" | "to", string | null>) {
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
    if (!NAME.test(n)) throw new Error("Enter one package name, such as requests");
    setBusy(`Looking up ${n}`);
    const { data, versions } = await listing(e, n);
    const pair = defaultPair(data, versions, e, version);
    if (older && older !== pair.to && versions.includes(older)) pair.from = older;
    if (current()) await read({ eco: e, name: n, data, versions, pair }, current);
  });
  const change = (pair: Pair) => attempt((current) => read({ ...found!, pair }, current));

  useEffect(() => {
    if (linked) search(eco, linked, to ?? undefined, from ?? undefined);
    return () => { run.current = -1; };
  }, []);

  const picker = (label: string, side: keyof Pair) => (
    <Field className="w-auto min-w-40 flex-1 sm:flex-none">
      <FieldLabel htmlFor={`compare-${side}`}>{label}</FieldLabel>
      <NativeSelect id={`compare-${side}`} className="w-full" value={found!.pair[side]} onChange={(e) => change({ ...found!.pair, [side]: e.target.value })}>
        {found!.versions.map((v) => (
          <NativeSelectOption key={v} value={v} disabled={v === found!.pair[side === "from" ? "to" : "from"]}>{v} ({ago(Date.now() - found!.data.releases[v].time)})</NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );

  return (
    <>
      <PageHead title="See what changed before you update"
        text="Most attacks arrive as an update to a package you already trust. This reads two releases side by side and points out what the new one can do that the old one could not" />
      <Card className="mb-4">
        <CardContent className="space-y-4">
          <form className="flex flex-wrap items-center gap-3" onSubmit={(e: FormEvent) => { e.preventDefault(); search(eco, name); }} noValidate>
            <EcoPicker eco={eco} onChange={setEco} />
            <InputGroup className="min-w-52 flex-1">
              <InputGroupAddon><SearchIcon /></InputGroupAddon>
              <InputGroupInput value={name} placeholder="Package name" aria-label="Package name" maxLength={214} autoCapitalize="off" autoComplete="off" spellCheck={false}
                aria-invalid={!!error && !found} onChange={(e) => setName(e.target.value)} />
            </InputGroup>
            <Button type="submit" size="lg" className="px-4" disabled={!!busy}>Compare</Button>
          </form>
          {found && <div className="flex flex-wrap gap-3">{picker("From", "from")}{picker("To", "to")}</div>}
          {!found && !busy && !error && (
            <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
              Try {EXAMPLES.map(([e, n]) => <Button key={n} variant="secondary" size="sm" onClick={() => search(e, n)}>{n}</Button>)}
            </div>
          )}
          {error && <FieldError>{error}</FieldError>}
          {busy && <p className="flex items-center gap-2 text-muted-foreground" role="status"><Spinner />{busy}</p>}
        </CardContent>
      </Card>
      {result && found && <Changes result={result} eco={found.eco} name={found.name} pair={found.pair} />}
      <p className="mt-4 max-w-3xl text-xs text-muted-foreground">Nothing is installed or run. Files come straight from PyPI or npm, and are opened only if they match the registry's checksum</p>
    </>
  );
}
