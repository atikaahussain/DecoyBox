// The front page: paste a dependency file or install command and check it before installing.
// Files can be pasted, dropped or opened; they are read in the browser and never uploaded.
// The last check is kept in memory, so moving to another page and back loses nothing.
// A link such as #/?q=requests fills the box and runs the check, which is how results are shared.
// Below the box is a short list of recent attacks; picking one runs it as a live example.
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Toast } from "@base-ui/react/toast";
import { ArrowRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SwitchView } from "@/components/ui/feedback";
import { Progress, ProgressLabel } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { PackageEditor } from "./components/PackageEditor";
import { RegistryIcon } from "./components/Registry";
import type { Result } from "./check/judge.ts";
import type { Eco } from "./check/parse.ts";
import { INCIDENTS } from "./incidents";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHead, Privacy, plural } from "./ui";

export type Outcome = { results: Result[]; skipped: string[] };
const Results = lazy(() => import("./Results").then(m => ({ default: m.Results })));
const EXAMPLE = "pymilvus==3.0.6\nrequests==2.19.0\nfastapi-jwt-session-guard\nsix==1.16.0\nnpm install axios@1.14.1 left-pad";
const MAX_FILE = 5_000_000;
let saved = { text: "", eco: "PyPI" as Eco, outcome: null as Outcome | null };

function clearSharedLink() {
  if (!location.hash.startsWith("#/?")) return;
  history.replaceState(history.state, "", "#/");
  dispatchEvent(new Event("check-edited"));
}

export function Check({ shared }: { shared: string | null }) {
  const [text, setText] = useState(saved.text);
  const [eco, setEco] = useState<Eco>(saved.eco);
  const [outcome, setOutcome] = useState(saved.outcome);
  const [running, setRunning] = useState<{ total: number; done: number } | null>(null);
  const [error, setError] = useState("");
  const run = useRef(0);
  const { add, close } = Toast.useToastManager();

  useEffect(() => { saved = { text, eco, outcome }; }, [text, eco, outcome]);
  useEffect(() => { if (shared) start(shared, shared.startsWith("npm ") ? "npm" : "PyPI"); }, [shared]);
  useEffect(() => () => { run.current++; close("clear-input"); }, [close]);

  async function start(input: string, registry = eco) {
    close("clear-input");
    const id = ++run.current;
    if (input !== shared) clearSharedLink();
    setEco(registry);
    setText(input);
    setError("");
    setOutcome(null);
    try {
      const empty = "Paste a package name, a file or an install command first";
      if (!input.trim()) throw new Error(empty);
      setRunning({ total: 0, done: 0 });
      const [{ parse }, { runCheck, DETAIL_LIMIT }] = await Promise.all([
        import("./check/parse.ts"),
        import("./check/run.ts"),
      ]);
      if (id !== run.current) return;
      const { deps, skipped } = parse(input, registry);
      if (!deps.length) throw new Error(skipped.length ? "No package names found in that text" : empty);
      const total = Math.min(deps.length, DETAIL_LIMIT);
      setRunning({ total, done: 0 });
      const results = await runCheck(deps, done => { if (run.current === id) setRunning({ total, done }); });
      if (run.current === id) setOutcome({ results, skipped });
    } catch (e) {
      if (run.current === id) setError(e instanceof Error ? e.message : "The check stopped unexpectedly. Try again");
    }
    if (run.current === id) setRunning(null);
  }

  // Editing invalidates the previous request, including file reads in flight.
  function edit(value: string, registry: Eco) {
    close("clear-input");
    clearSharedLink();
    run.current++;
    setText(value);
    setEco(registry);
    setError("");
    setOutcome(null);
    setRunning(null);
  }

  function clear() {
    edit("", eco);
    add({
      id: "clear-input", title: "Input cleared", timeout: 5000,
      actionProps: {
        children: "Undo",
        onClick: () => {
          edit(text, eco);
          setOutcome(outcome);
        },
      },
    });
  }

  async function open(file: File) {
    edit(text, eco);
    if (file.size > MAX_FILE) return setError("Choose a file smaller than 5 MB or paste a shorter list.");
    const id = run.current;
    try {
      const input = await file.text();
      if (id === run.current) start(input);
    } catch {
      if (id === run.current) setError("Couldn’t read this file. Try pasting its contents.");
    }
  }

  return (
    <>
      <PageHead title="Check packages"
        text="Check package names, install commands, or dependency files for malware and risky releases." />
      <PackageEditor text={text} eco={eco} busy={!!running} error={error} onEdit={edit} onClear={clear} onOpen={open} onRun={() => start(text)} />
      <Privacy id="check-note">Files stay in your browser. Only package names and versions go to PyPI, npm and OSV.dev. Nothing is installed.</Privacy>
      <div className="mt-6">
        <SwitchView view={running ? "checking" : outcome ? "results" : "examples"}>
          {running ? (
            <div role="status">
              <Progress value={running.total > running.done ? running.done : null} max={running.total || 1}>
                <ProgressLabel className="flex items-center gap-2"><Spinner aria-hidden className="text-primary" />
                  {!running.total ? "Preparing check…" : running.done === running.total ? "Checking advisories and alternatives…" : `Looking up ${plural(running.total, "package")}…`}
                </ProgressLabel>
                {running.total > running.done && <span className="ml-auto font-mono text-muted-foreground">{running.done} / {running.total}</span>}
              </Progress>
            </div>
          ) : outcome ? (
            <Suspense fallback={<Skeleton className="h-40" role="status" aria-label="Loading results" />}>
              <Results outcome={outcome} />
            </Suspense>
          ) : <Attacks onPick={(value, registry) => {
            start(value, registry);
            document.getElementById("packages")?.scrollIntoView({ block: "nearest" });
          }} />}
        </SwitchView>
      </div>
    </>
  );
}

function Attacks({ onPick }: { onPick: (input: string, registry: Eco) => void }) {
  return (
    <section aria-labelledby="incident-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="incident-heading" className="flex items-center gap-2.5 text-lg font-semibold tracking-tight sm:text-xl">
          Known attacks
        </h2>
        <Button variant="secondary" size="sm" onClick={() => onPick(EXAMPLE, "PyPI")}><span className="sm:hidden">Try example</span><span className="hidden sm:inline">Try mixed example</span></Button>
      </div>
      <div className="border-y [&>button+button]:border-t [&>button+button]:border-border">
        {INCIDENTS.map(i => {
          const registry = i.input.startsWith("npm ") ? "npm" : "PyPI";
          const version = i.versions.split(",")[0];
          return (
            <Button key={i.name} variant="ghost" aria-label={`Check ${i.name} ${version}`} onClick={() => onPick(i.input, registry)}
              className="group/row grid h-auto w-full grid-cols-[auto_1fr_auto] justify-start gap-x-3 gap-y-2 rounded-none border-0 px-1 py-4 text-left font-normal whitespace-normal hover:bg-muted/50 focus-visible:ring-inset motion-safe:active:scale-[0.995] sm:px-2 lg:grid-cols-[auto_11rem_1fr_auto] lg:gap-x-4">
              <RegistryIcon eco={registry} />
              <span className="min-w-0">
                <span className="block font-mono text-[14px] font-semibold break-all">{i.name}</span>
                <span className="text-xs text-muted-foreground">{version} · {i.date}</span>
              </span>
              <span className="col-span-full text-sm leading-relaxed text-muted-foreground lg:col-auto">{i.text}.</span>
              <span className="col-start-3 row-start-1 flex items-center gap-2 text-xs font-medium text-muted-foreground group-hover/row:text-foreground lg:col-auto lg:row-auto">
                Check <ArrowRightIcon className="transition-transform motion-safe:group-hover/row:translate-x-1" />
              </span>
            </Button>
          );
        })}
      </div>
    </section>
  );
}
