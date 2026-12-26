// The front page: paste a dependency file or install command and check it before installing.
// Files can be pasted, dropped or opened; they are read in the browser and never uploaded.
// The last check is kept in memory, so moving to the guide and back loses nothing.
// A link such as #/?q=requests fills the box and runs the check, which is how results are shared.
// Beside the box is a short list of recent attacks; picking one runs it as a live example.
import { useEffect, useRef, useState, type DragEvent } from "react";
import type { Result } from "./check/judge.ts";
import { parse, type Dep, type Eco } from "./check/parse.ts";
import { runCheck } from "./check/run.ts";
import { INCIDENTS } from "./incidents";
import { Results } from "./Results";
import { Line, LineKey } from "./Line";
import { plural } from "./ui";
import { useSlider } from "./motion";

export type Outcome = { text: string; results: Result[]; skipped: string[] };
const PLACEHOLDER = "requests==2.32.3\nnumpy>=2\nnpm install axios\n\nor a whole requirements.txt, package.json or lock file";
const EXAMPLE = "pymilvus==3.0.6\nrequests==2.19.0\nfastapi-jwt-session-guard\nsix==1.16.0\nnpm install axios@1.14.1 left-pad";
const MAX_FILE = 5_000_000;
let saved = { text: "", eco: "PyPI" as Eco, outcome: null as Outcome | null };

export function Check({ shared }: { shared: string | null }) {
  const [text, setText] = useState(saved.text);
  const [eco, setEco] = useState<Eco>(saved.eco);
  const [outcome, setOutcome] = useState(saved.outcome);
  const [running, setRunning] = useState<{ deps: Dep[]; done: number } | null>(null);
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const run = useRef(0);
  const output = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const ecoRef = useSlider<HTMLDivElement>(eco);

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
      setRunning({ deps, done: 0 });
      requestAnimationFrame(() => output.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
      const results = await runCheck(deps, (done) => { if (run.current === id) setRunning({ deps, done }); });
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
    <div className="check-top">
      <section className="check-main">
        <h1>Check packages before you install them</h1>
        <p className="check-lead">Paste a dependency file, or the install command an AI assistant or tutorial gave you. DecoyBox looks for reported malware, invented names and risky new releases</p>
        <form className={`check-box ${over ? "is-over" : ""}`} onSubmit={(e) => { e.preventDefault(); start(text); }}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
          <textarea value={text} placeholder={PLACEHOLDER} aria-label="Packages to check" rows={7} spellCheck={false} autoCapitalize="off" autoComplete="off"
            aria-invalid={!!error} aria-describedby="check-note" onChange={(e) => { setText(e.target.value); setError(""); }}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); start(text); } }} />
          <div className="check-bar">
            <div className="filters slider" role="group" aria-label="Registry for plain names" ref={ecoRef}>
              {(["PyPI", "npm"] as const).map((k) => (
                <button key={k} type="button" className="filter" aria-pressed={eco === k} onClick={() => setEco(k)}
                  title={`Look up plain names on ${k}`}>{k === "PyPI" ? "Python" : "npm"}</button>
              ))}
            </div>
            <button type="button" className="btn btn-plain" onClick={() => file.current?.click()}>Open file</button>
            <button type="button" className="btn btn-plain" onClick={() => start(EXAMPLE)}>Try an example</button>
            <input ref={file} type="file" hidden onChange={(e) => { open(e.target.files?.[0]); e.target.value = ""; }} />
            <button className="btn btn-primary btn-large" disabled={!!running}>{running ? "Checking" : "Check packages"}</button>
          </div>
        </form>
        {error && <p className="form-error" role="alert">{error}</p>}
        <p className="footnote" id="check-note">Nothing is installed and your file stays in this browser. Only package names and versions are sent, to PyPI, npm and OSV.dev</p>
      </section>
      <aside className="attacks" aria-label="Recent attacks">
        <div className="panel-head"><h2>Recent attacks</h2><a className="panel-link" href="#/guide">How to stay safe</a></div>
        <ul>
          {INCIDENTS.map((i) => (
            <li key={i.name}>
              <button type="button" onClick={() => start(i.input)} disabled={!!running} title={`Check ${i.name}`}>
                <span className="attack-name"><span className="ident">{i.name}</span> <span className="dim">{i.versions}</span></span>
                <span className="attack-date">{i.date}</span>
                <span className="attack-text">{i.text}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <div ref={output} className="check-output" aria-live="polite">
        {running && (
          <section className="panel">
            <div className="panel-head"><h2>Checking {plural(running.deps.length, "package")}</h2><span className="note">{running.done} looked up</span></div>
            <Line cells={running.deps.map((d, i) => ({ state: i < running.done ? "unset" : "waiting", name: d.name }))} label="Check in progress" />
          </section>
        )}
        {!outcome && !running && !error && <LineKey />}
        {outcome && !running && <Results outcome={outcome} />}
      </div>
    </div>
  );
}
