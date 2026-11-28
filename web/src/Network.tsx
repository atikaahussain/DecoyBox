// The network section of a report: every request the package tried to send.
// A request that carried a decoy is marked in red; HTTPS attempts show as refused.
// Open a request to see its URL, headers and body, each shown as plain text only.
// Bodies longer than 20,000 characters are cut; the JSON download has the full data.
// Disclosure is the expand-in-place row used here and for the sandbox output.
import { useState, type ReactNode } from "react";
import type { Leak, NetEvent, Scan } from "./api";
import { Copy, Icon, clock, visible } from "./ui";

const BODY_LIMIT = 20000;

export function Network({ scan }: { scan: Scan }) {
  const events = scan.events ?? [];
  const leaks = scan.leaks ?? [];
  return (
    <section className="section">
      <div className="section-head">
        <h2>Network activity</h2>
        <p className="note">{events.length ? `${events.length} outbound request${events.length === 1 ? "" : "s"} captured` : ""}</p>
      </div>
      {events.length === 0 ? (
        <p className="empty">No outbound requests were attempted through the proxy</p>
      ) : (
        <ul className="requests">
          {events.map((e, i) => (
            <Request key={i} e={e} leaks={leaks.filter((l) => l.time === e.time && l.destination === e.url)} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Request({ e, leaks }: { e: NetEvent; leaks: Leak[] }) {
  const tag = leaks.length ? (
    <span className="tone-red strong">Carried {leaks.map((l) => l.decoy).join(", ")}</span>
  ) : e.method === "CONNECT" ? (
    <span className="dim">HTTPS connection refused, content not visible</span>
  ) : null;
  return (
    <li className="request">
      <Disclosure summary={
        <span className="req-row">
          <span className="stamp-time">{clock(e.time)}</span>
          <span className="ident req-method">{visible(e.method)}</span>
          <span className="ident req-url">{visible(e.url)}</span>
          <span className="req-tag">{tag}</span>
        </span>
      }>
        <div className="req-detail">
          <div className="detail-head"><h3>URL</h3><Copy text={e.url} /></div>
          <pre className="code">{visible(e.url)}</pre>
          <h3>Headers</h3>
          <table className="kv">
            <tbody>
              {Object.entries(e.headers).map(([k, v]) => (
                <tr key={k}><th className="ident">{visible(k)}</th><td className="ident">{visible(String(v))}</td></tr>
              ))}
            </tbody>
          </table>
          <div className="detail-head">
            <h3>Body <span className="dim">{e.body.length} bytes</span></h3>
            {e.body && <Copy text={e.body} />}
          </div>
          {e.body ? <pre className="code">{visible(e.body.slice(0, BODY_LIMIT))}</pre> : <p className="dim">Empty</p>}
          {e.body.length > BODY_LIMIT && <p className="footnote">Showing the first 20,000 characters. Download the JSON for the full body.</p>}
          <p className="footnote">From sandbox address <span className="ident">{visible(e.source_ip)}</span></p>
        </div>
      </Disclosure>
    </li>
  );
}

export function Disclosure({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="disclosure" data-open={open}>
      <button type="button" className="disclosure-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {summary}
        <span className="chevron"><Icon path="M6 4l4 4-4 4" size={16} /></span>
      </button>
      <div className="collapse">
        <div className="collapse-inner" inert={!open}>{children}</div>
      </div>
    </div>
  );
}
