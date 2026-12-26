// The front page: paste a dependency file or install command and check it before installing.
// Files can be pasted, dropped or opened; they are read in the browser and never uploaded.
// The last check is kept in memory, so moving to another page and back loses nothing.
// A link such as #/?q=requests fills the box and runs the check, which is how results are shared.
// Below the box is a short list of recent attacks; picking one runs it as a live example.
import { useEffect, useRef, useState, type DragEvent } from "react";
import { FileUpIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupTextarea } from "@/components/ui/input-group";
import { Progress, ProgressLabel } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import type { Result } from "./check/judge.ts";
import { parse, type Eco } from "./check/parse.ts";
import { runCheck } from "./check/run.ts";
import { EcoPicker } from "./Compare";
import { INCIDENTS } from "./incidents";
import { Results } from "./Results";
import { PageHead, Privacy, plural } from "./ui";

export type Outcome = { text: string; results: Result[]; skipped: string[] };
const PLACEHOLDER = "pip install requests\nnpm install axios\n\nor a whole requirements.txt, package.json or lock file";
const EXAMPLE = "pymilvus==3.0.6\nrequests==2.19.0\nfastapi-jwt-session-guard\nsix==1.16.0\nnpm install axios@1.14.1 left-pad";
const MAX_FILE = 5_000_000;
let saved = { text: "", eco: "PyPI" as Eco, outcome: null as Outcome | null };

export function Check({ shared }: { shared: string | null }) {
  const [text, setText] = useState(saved.text);
  const [eco, setEco] = useState<Eco>(saved.eco);
  const [outcome, setOutcome] = useState(saved.outcome);
  const [running, setRunning] = useState<{ total: number; done: number } | null>(null);
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const run = useRef(0);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => { saved = { text, eco, outcome }; }, [text, eco, outcome]);
  useEffect(() => { if (shared) start(shared); }, [shared]);
  useEffect(() => () => { run.current = -1; }, []);

  async function start(input: string) {
    const id = ++run.current;
    setText(input);
    setError("");
    setOutcome(null);
    try {
      const { deps, skipped } = parse(input, eco);
      if (!deps.length) throw new Error(skipped.length ? "No package names found in that text" : "Paste a package name, a file or an install command first");
      setRunning({ total: deps.length, done: 0 });
      const results = await runCheck(deps, (done) => { if (run.current === id) setRunning({ total: deps.length, done }); });
      if (run.current === id) setOutcome({ text: input, results, skipped });
    } catch (e) {
      if (run.current === id) setError(e instanceof Error ? e.message : "The check stopped unexpectedly. Try again");
    }
    if (run.current === id) setRunning(null);
  }

  async function open(f: File | undefined) {
    if (!f) return;
    if (f.size > MAX_FILE) return setError("That file is larger than 5 MB");
    start(await f.text());
  }
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); open(e.dataTransfer.files[0]); };

  return (
    <>
      <PageHead title="Check packages before you install them"
        text="Paste an install command or a dependency file. DecoyBox looks for reported malware, invented names and risky new releases" />
      <form onSubmit={(e) => { e.preventDefault(); start(text); }} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
        <InputGroup className={`rounded-xl bg-card dark:bg-card ${over ? "border-ring" : "border-transparent"}`}>
          <InputGroupTextarea value={text} placeholder={PLACEHOLDER} aria-label="Packages to check" spellCheck={false} autoCapitalize="off" autoComplete="off"
            className="max-h-80 min-h-36 px-6 pt-5 text-[0.9375rem]" aria-invalid={!!error} aria-describedby="check-note" onChange={(e) => { setText(e.target.value); setError(""); }}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); start(text); } }} />
          <InputGroupAddon align="block-end" className="flex-wrap px-5 pb-5">
            <EcoPicker eco={eco} onChange={setEco} />
            <Button type="button" variant="ghost" onClick={() => file.current?.click()}><FileUpIcon data-icon="inline-start" />Open file</Button>
            <Button type="submit" size="lg" className="ml-auto px-4" disabled={!!running}>{running ? "Checking" : "Check packages"}</Button>
          </InputGroupAddon>
        </InputGroup>
        <input ref={file} type="file" hidden onChange={(e) => { open(e.target.files?.[0]); e.target.value = ""; }} />
      </form>
      {error && <FieldError className="mt-3">{error}</FieldError>}
      <Privacy id="check-note">Nothing is installed and your file stays in this browser. Only package names and versions are sent, to PyPI, npm and OSV.dev</Privacy>
      <div className="mt-8 space-y-4" aria-live="polite">
        {running && (
          <Card><CardContent>
            <Progress value={running.done} max={Math.min(running.total, 150)}><ProgressLabel>Checking {plural(running.total, "package")}</ProgressLabel></Progress>
          </CardContent></Card>
        )}
        {outcome && !running && <Results outcome={outcome} />}
      </div>
      {!outcome && !running && <Attacks onPick={start} />}
    </>
  );
}

function Attacks({ onPick }: { onPick: (input: string) => void }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Attacks from 2026</CardTitle>
        <CardDescription>Real packages that shipped a stealer. Check one to see what a result looks like</CardDescription>
        <CardAction><Button variant="secondary" size="sm" onClick={() => onPick(EXAMPLE)}>Try a mixed example</Button></CardAction>
      </CardHeader>
      <CardContent>
        <Table>
          <TableBody>
            {INCIDENTS.map((i) => (
              <TableRow key={i.name} className="cursor-pointer" onClick={() => onPick(i.input)}>
                <TableCell className="align-top"><span className="font-medium">{i.name}</span><div className="text-xs text-muted-foreground">{i.date}</div></TableCell>
                <TableCell className="hidden align-top whitespace-normal text-muted-foreground sm:table-cell">{i.text}</TableCell>
                <TableCell className="text-right align-top"><Button variant="secondary" size="sm" aria-label={`Check ${i.name}`}>Check it</Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
