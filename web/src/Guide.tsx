// The Guide page: how these attacks work and what a person can do about them today.
// It opens with the one setting that helps most, a waiting period, with a command per installer.
// Then what happened in 2026 with sources, what to do after a bad install, and what DecoyBox misses.
// Commands were checked against the official pip, uv, npm and pnpm documentation in December 2026.
// The page is plain text and links; it loads nothing and tracks nothing.
import { Copy } from "./ui";
import { INCIDENTS } from "./incidents";

const SETTINGS = [
  { tool: "npm", needs: "11.10 or later", code: "npm config set min-release-age=7", where: "Run once in a terminal" },
  { tool: "pip", needs: "26.1 or later", code: "pip config set global.uploaded-prior-to P7D", where: "Run once in a terminal" },
  { tool: "uv", needs: "recent version", code: 'exclude-newer = "7 days"', where: "Add to uv.toml, or under [tool.uv] in pyproject.toml" },
  { tool: "pnpm", needs: "10.16 or later", code: "minimumReleaseAge: 10080", where: "Add to pnpm-workspace.yaml. The number is minutes" },
];

export function Guide() {
  return (
    <article className="guide">
      <h1>Stay safe when installing packages</h1>
      <p className="check-lead">Installing a package runs someone else's code with your access. Attackers hijack trusted projects, or register the names AI assistants make up, and take the passwords and keys on your machine</p>

      <section>
        <h2>Wait a week before installing new releases</h2>
        <p>Most hijacked releases are found and removed within hours or days. Your installer can skip anything newer than 7 days. Set it once</p>
        <dl className="settings">
          {SETTINGS.map((s) => (
            <div key={s.tool}>
              <dt>{s.tool}{s.needs && <span>{s.needs}</span>}</dt>
              <dd><div className="command-line"><code>{s.code}</code><Copy text={s.code} label="Copy" /></div><span className="footnote">{s.where}</span></dd>
            </div>
          ))}
        </dl>
        <p className="footnote">When an urgent security fix is newer than that, install that one version by name after checking it here</p>
      </section>

      <section>
        <h2>Before you install</h2>
        <ul>
          <li>Check names that came from an AI assistant. If the package does not exist, do not go looking for a similar one</li>
          <li>Pin exact versions and commit your lock file, so a bad release cannot arrive on its own</li>
          <li>Keep long-lived keys out of your shell profile and project folders, where a stealer looks first</li>
        </ul>
      </section>

      <section>
        <h2>If you already installed a bad version</h2>
        <ol>
          <li>Disconnect that machine or stop that build job</li>
          <li>From a different, clean device, replace every password, token and key it could reach: cloud, GitHub, npm, PyPI, SSH and .env files</li>
          <li>Look for sign-ins, releases and commits you did not make</li>
          <li>Rebuild the machine or container. Removing the package does not remove what it left behind</li>
        </ol>
      </section>

      <section>
        <h2>What happened in 2026</h2>
        <ul className="history-list">
          {INCIDENTS.map((i) => (
            <li key={i.name}>
              <span className="attack-date">{i.date}</span>
              <div>
                <p><span className="ident strong">{i.name}</span> <span className="dim">{i.versions}</span></p>
                <p>{i.text}</p>
                <p className="history-links"><a href={`#/?q=${encodeURIComponent(i.input)}`}>Check it</a><a href={i.source} target="_blank" rel="noreferrer">Read more at {i.by}</a></p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>What DecoyBox can and cannot tell you</h2>
        <ul>
          <li>The check uses public records from PyPI, npm and OSV.dev. It cannot see an attack nobody has reported</li>
          <li>Malware reports are sometimes wrong. Every finding links to its record so you can judge it yourself</li>
          <li>It checks the packages you paste. Paste a lock file to include everything they depend on</li>
          <li>The <a href="#/sandbox">sandbox</a> goes further for Python: it runs one package among fake credentials and watches for theft</li>
        </ul>
      </section>
    </article>
  );
}
