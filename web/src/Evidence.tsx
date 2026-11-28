// Two evidence sections of a report.
// Ledger: every planted decoy, whether it was sent out or opened, and where it went.
// Older scans that did not record their decoys show only the decoys with evidence.
// Static: the static-scan rules that matched, by file and line, in plain words.
// Captured data is hostile, so it is only ever shown as text, never as HTML or links.
import type { Decoy, Scan } from "./api";
import { Copy, clock, visible } from "./ui";

const RULES: Record<string, string> = {
  network: "Network module import",
  "env-access": "Environment variable access",
  "secret-reference": "Reference to a credential location",
  "dynamic-code": "exec or eval call",
};

export function Ledger({ scan }: { scan: Scan }) {
  const leaks = scan.leaks ?? [];
  const reads = scan.reads ?? [];
  const known = new Map<string, Decoy>();
  for (const l of leaks) known.set(l.decoy_id, { id: l.decoy_id, name: l.decoy, kind: "env", location: "" });
  for (const r of reads) known.set(r.decoy_id, { id: r.decoy_id, name: r.decoy, kind: "file", location: r.path });
  const decoys = scan.decoys ?? [...known.values()];

  return (
    <section className="section">
      <div className="section-head">
        <h2>Decoy ledger</h2>
        <p className="note">{scan.decoys ? `${decoys.length} fake credentials planted for this run` : "Planted decoys were not recorded for this older scan"}</p>
      </div>
      {decoys.length === 0 ? (
        <p className="empty">No decoy activity recorded</p>
      ) : (
        <div className="table-wrap">
          <table className="table ledger">
            <thead><tr><th>Status</th><th>Decoy</th><th>Planted in</th><th>ID</th><th>Evidence</th></tr></thead>
            <tbody>
              {decoys.map((d) => {
                const sent = leaks.filter((l) => l.decoy_id === d.id);
                const opened = reads.some((r) => r.decoy_id === d.id);
                return (
                  <tr key={d.id}>
                    <td>
                      {sent.length ? <span className="tone-red strong">Sent out</span>
                        : opened ? <span className="tone-amber strong">Opened</span>
                        : <span className="dim">{d.kind === "env" ? "Not sent" : "Not opened"}</span>}
                    </td>
                    <td className="ident">{d.name}</td>
                    <td>
                      {!d.location ? <span className="dim">–</span>
                        : d.kind === "env" ? "Environment" : <span className="ident">~/{d.location}</span>}
                    </td>
                    <td className="ident id-cell">{d.id} <Copy text={d.id} label="" /></td>
                    <td className="evidence-cell">
                      {sent.map((l, i) => (
                        <div key={i} className="ident">
                          <span className="stamp-time">{clock(l.time)}</span> <span className="dim">sent to</span> {visible(l.destination)} <span className="dim">as {l.encoding}</span>
                        </div>
                      ))}
                      {opened && <div>Opened during the run</div>}
                      {!sent.length && !opened && <span className="dim">–</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="footnote">Reading an environment variable cannot be observed; only sending its value is detected. File opens are recorded without timestamps.</p>
    </section>
  );
}

export function Static({ scan }: { scan: Scan }) {
  const s = scan.static;
  if (!s) return null;
  const findings = [...s.findings].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  return (
    <section className="section">
      <div className="section-head">
        <h2>Static analysis</h2>
        <p className="note">{s.flagged ? <span className="tone-amber strong">Flagged</span> : "Not flagged"}</p>
      </div>
      <p className="lead">
        A file is flagged only when network access appears together with credential access or dynamic code in the same file.
        Code that builds names at run time can evade these rules.
      </p>
      {findings.length === 0 ? (
        <p className="empty">No rule matched</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>File</th><th className="num">Line</th><th>Rule</th></tr></thead>
            <tbody>
              {findings.map((f, i) => (
                <tr key={i}>
                  <td className="ident">{i === 0 || findings[i - 1].file !== f.file ? visible(f.file) : ""}</td>
                  <td className="ident num">{f.line}</td>
                  <td>{RULES[f.rule] ?? visible(f.rule)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
