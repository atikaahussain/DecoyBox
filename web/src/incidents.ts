// Attacks from 2026 that DecoyBox can show a visitor, each with a public source to read.
// Used by the Check page (recent attacks) and the Guide page (why this matters).
// input is what gets checked when someone picks the incident; every version listed was malicious.
// Facts come from the linked write-ups. Add new ones at the top, newest first.
// Nothing here affects verdicts, which always come from a live lookup.
export type Incident = { date: string; name: string; versions: string; input: string; text: string; source: string; by: string };

export const INCIDENTS: Incident[] = [
  { date: "Dec 22, 2026", name: "pymilvus", versions: "3.0.6", input: "pymilvus==3.0.6",
    text: "A credential stealer shipped through the project's own release pipeline and ran on import. Two bugs kept it from sending anything",
    source: "https://www.stepsecurity.io/blog/pymilvus-compromised-pypi-3-0-6-credential-stealer", by: "StepSecurity" },
  { date: "Nov 17, 2026", name: "agent-framework", versions: "1.26.1, 1.26.2", input: "agent-framework==1.26.1",
    text: "Two releases of Microsoft's official package ran a credential stealer every time Python started",
    source: "https://www.helpnetsecurity.com/2026/11/19/microsoft-agent-framework-package-pypi-compromised/", by: "Help Net Security" },
  { date: "Apr 30, 2026", name: "lightning", versions: "2.6.2, 2.6.3", input: "lightning==2.6.2",
    text: "Importing the PyTorch Lightning package started a hidden script that collected credentials and shell history",
    source: "https://osv.dev/vulnerability/MAL-2026-3201", by: "OSV.dev" },
  { date: "Mar 31, 2026", name: "axios", versions: "1.14.1, 0.30.4", input: "npm install axios@1.14.1",
    text: "The lead maintainer's npm account was hijacked. The releases installed a remote access trojan and were live for about 3 hours",
    source: "https://github.com/axios/axios/issues/10636", by: "axios maintainers" },
];
