// The scan form at the top of each page: a PyPI package and version, or a built-in test sample.
// Input is checked here for quick feedback; a rejected field shakes and turns amber.
// The server checks the same rules again, because browser checks alone are not security.
// The progress panel appears at once, before the server even answers.
// Welcome is the message shown on the overview before any scan exists.
import { useRef, useState, type FormEvent } from "react";
import { api, type Job, type Status } from "./api";
import { Icon } from "./ui";

const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,98}[A-Za-z0-9])?$/;

const VERSION = /^[A-Za-z0-9][A-Za-z0-9.+!_-]{0,63}$/;

const WARN_ICON = "M8 1.8 15 14H1zM8 6.5V10M8 11.8v.4";

const SHAKE = ["none", "translateX(-6px)", "translateX(6px)", "translateX(-4px)", "translateX(3px)", "none"].map((transform) => ({ transform }));

export function ScanLauncher({ busy, status, onStarted }: { busy: boolean; status: Status | null | undefined; onStarted: (j: Job | null) => void }) {
  const [name, setName] = useState("");
  const [version, setVersion] = useState("");
  const [sample, setSample] = useState("direct");
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState<"name" | "version" | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const versionRef = useRef<HTMLInputElement>(null);

  function reject(field: "name" | "version", message: string) {
    setInvalid(field);
    setError(message);
    const el = (field === "name" ? nameRef : versionRef).current;
    el?.focus();
    if (el && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.parentElement?.animate(SHAKE, { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    }
  }

  function start(body: { name: string; version: string } | { sample: string }) {
    setError("");
    setInvalid(null);
    const isSample = "sample" in body;
    onStarted({
      id: "pending", name: isSample ? body.sample : body.name, version: isSample ? "0.1" : body.version,
      sample: isSample, state: "running", stage: "download", started: Date.now() / 1000,
      finished: null, scan_id: null, verdict: null, error: null,
    });
    api.start(body).then(onStarted, (e: Error) => {
      setError(e.message);
      api.job().then(onStarted, () => onStarted(null));
    });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!NAME.test(name.trim())) return reject("name", "Enter a package name, such as requests");
    if (!VERSION.test(version.trim())) return reject("version", "Enter an exact version, such as 2.32.3");
    start({ name: name.trim(), version: version.trim() });
  }

  if (status?.demo) {
    return <p className="demo-note">These scans were recorded earlier. <a href="https://github.com/atikaahussain/DecoyBox#getting-started" target="_blank" rel="noreferrer">Run DecoyBox on your computer</a> to scan any package</p>;
  }
  return (
    <div className="launcher-wrap">
      <form className="launcher" onSubmit={submit} noValidate>
        <div className="command">
          <label className={`command-field ${invalid === "name" ? "is-invalid" : ""}`}>
            <span>Package</span>
            <input ref={nameRef} value={name} placeholder="requests"
              onChange={(e) => { setName(e.target.value); setInvalid(null); }}
              maxLength={100} autoComplete="off" spellCheck={false} aria-invalid={invalid === "name"} />
          </label>
          <label className={`command-field command-version ${invalid === "version" ? "is-invalid" : ""}`}>
            <span>Version</span>
            <input ref={versionRef} value={version} placeholder="2.32.3"
              onChange={(e) => { setVersion(e.target.value); setInvalid(null); }}
              maxLength={64} autoComplete="off" spellCheck={false} aria-invalid={invalid === "version"} />
          </label>
          <button className="btn btn-primary" disabled={busy}>Analyse</button>
        </div>
        {!!status?.samples.length && (
          <div className="command">
            <label className="command-field command-sample">
              <span>Sample</span>
              <span className="select-wrap">
                <select value={sample} onChange={(e) => setSample(e.target.value)}>
                  {status.samples.map((s) => <option key={s}>{s}</option>)}
                </select>
                <Icon path="M4 6l4 4 4-4" size={14} />
              </span>
            </label>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => start({ sample })}>Run</button>
          </div>
        )}
      </form>
      {error && <p className="form-error" role="alert"><Icon path={WARN_ICON} />{error}</p>}
      {status && !status.sandbox && (
        <p className="form-error" role="status"><Icon path={WARN_ICON} />Start Docker and build the decoybox-sandbox image first</p>
      )}
    </div>
  );
}

export function Welcome() {
  return (
    <section className="panel welcome">
      <h2>No scans yet</h2>
      <p>
        Analyse a package from PyPI, or run a test sample. DecoyBox installs and imports it inside a sealed Docker
        container, plants fake credentials where real ones usually live, and records whether the package opens or sends
        any of them. The package's code never runs on this machine.
      </p>
      <dl className="planted">
        <dt>Planted in the environment</dt>
        <dd className="ident">OPENAI_API_KEY, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, DATABASE_URL</dd>
        <dt>Planted as files</dt>
        <dd className="ident">~/.aws/credentials, ~/.netrc, ~/.ssh/id_rsa</dd>
      </dl>
    </section>
  );
}
