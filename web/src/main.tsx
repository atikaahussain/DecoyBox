// The app shell: the top bar and which page is showing. Pages keep their own data.
// #/ checks packages, #/sandbox runs them in Docker, #/guide explains how to stay safe.
// #/scans lists every sandbox scan and #/scan/<id> is one report; both belong to the Sandbox tab.
// A shared check arrives as #/?q=<packages>, so the text stays in the browser and out of server logs.
// Nothing draws until the font is ready, so the page appears in one piece.
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import "./base.css";
import "./shell.css";
import "./controls.css";
import "./panels.css";
import "./check.css";
import "./guide.css";
import "./overview.css";
import "./report.css";
import "./tripwire.css";
import "./responsive.css";
import { Check } from "./Check";
import { Guide } from "./Guide";
import { Report } from "./Report";
import { Sandbox } from "./Sandbox";
import { useSlider } from "./motion";
import { Boundary } from "./states";
import { Mark } from "./ui";

const TABS = [["check", "#/", "Check"], ["sandbox", "#/sandbox", "Sandbox"], ["guide", "#/guide", "Guide"]] as const;

function pageFor(path: string) {
  const id = path.match(/^#\/scan\/(\d+)$/)?.[1];
  if (id) return { tab: "sandbox", key: `scan-${id}`, node: <Report id={Number(id)} /> };
  if (path === "#/scans") return { tab: "sandbox", key: "scans", node: <Sandbox view="scans" /> };
  if (path === "#/sandbox") return { tab: "sandbox", key: "sandbox", node: <Sandbox view="overview" /> };
  if (path === "#/guide") return { tab: "guide", key: "guide", node: <Guide /> };
  return null;
}

function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onHash = () => { setHash(location.hash); window.scrollTo(0, 0); };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  const [path, query] = hash.split("?");
  const page = pageFor(path) ?? { tab: "check", key: "check", node: <Check shared={new URLSearchParams(query).get("q")} /> };
  const tabsRef = useSlider<HTMLElement>(page.tab);
  return (
    <>
      <header className="topbar">
        <a className="brand" href="#/"><Mark size={22} /><span className="wordmark"><b>DECOY</b>BOX</span></a>
        <nav className="tabs slider" aria-label="Sections" ref={tabsRef}>
          {TABS.map(([tab, href, label]) => <a key={tab} href={href} aria-current={page.tab === tab ? "page" : undefined}>{label}</a>)}
        </nav>
        <a className="panel-link source-link" href="https://github.com/atikaahussain/DecoyBox" target="_blank" rel="noreferrer">Source code</a>
      </header>
      <main className={`page page-${page.tab}`} key={page.key}><Boundary>{page.node}</Boundary></main>
    </>
  );
}

const font = document.fonts.load('400 13px "Manrope Variable"');
Promise.race([font, new Promise((r) => setTimeout(r, 1500))]).catch(() => {}).then(() =>
  createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>));
