// The Guide page: how these attacks work and what a person can do about them today.
// It opens with the one setting that helps most, a waiting period, with one tab per installer.
// Then what happened in 2026 with sources, what to do after a bad install, and what DecoyBox misses.
// Commands were checked against the official pip, uv, npm and pnpm documentation in December 2026.
// The page is text and links only; it loads nothing and tracks nothing.
import type { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { INCIDENTS } from "./incidents";
import { Copy, PageHead } from "./ui";

const SETTINGS = [
  { tool: "npm", needs: "11.10 or later", code: "npm config set min-release-age=7", where: "Run once in a terminal" },
  { tool: "pip", needs: "26.1 or later", code: "pip config set global.uploaded-prior-to P7D", where: "Run once in a terminal" },
  { tool: "uv", needs: "recent version", code: 'exclude-newer = "7 days"', where: "Add to uv.toml, or under [tool.uv] in pyproject.toml" },
  { tool: "pnpm", needs: "10.16 or later", code: "minimumReleaseAge: 10080", where: "Add to pnpm-workspace.yaml. The number is minutes" },
];

const LIST = "space-y-2 pl-4 text-muted-foreground marker:text-foreground";
const LINK = "underline underline-offset-4 hover:text-foreground";

function Section({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle>{text && <CardDescription>{text}</CardDescription>}</CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function Guide() {
  return (
    <div className="max-w-3xl space-y-4">
      <PageHead title="Stay safe when installing packages"
        text="Installing a package runs someone else's code with your access. Attackers hijack trusted projects, or register names AI assistants make up, and take the passwords and keys on your machine" />
      <Section title="Wait a week before installing new releases" text="Most hijacked releases are removed within hours or days. Set this once and your installer skips anything newer than 7 days">
        <Tabs defaultValue="npm">
          <TabsList>{SETTINGS.map((s) => <TabsTrigger key={s.tool} value={s.tool} className="px-3">{s.tool}</TabsTrigger>)}</TabsList>
          {SETTINGS.map((s) => (
            <TabsContent key={s.tool} value={s.tool} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-background py-2 pr-2 pl-3"><code className="min-w-0 break-all">{s.code}</code><Copy text={s.code} /></div>
              <p className="text-muted-foreground">{s.where}. Needs {s.tool} {s.needs}</p>
            </TabsContent>
          ))}
        </Tabs>
        <p className="mt-3 text-muted-foreground">If an urgent security fix is newer than that, check it here, then install that one version by name</p>
      </Section>
      <Section title="If you already installed a bad version">
        <ol className={`list-decimal ${LIST}`}>
          <li>Disconnect that machine or stop that build job</li>
          <li>From a different, clean device, replace every password, token and key it could reach: cloud, GitHub, npm, PyPI, SSH and .env files</li>
          <li>Look for sign-ins, releases and commits you did not make</li>
          <li>Rebuild the machine or container. Removing the package does not remove what it left behind</li>
        </ol>
      </Section>
      <Section title="Before you install or update">
        <ul className={`list-disc ${LIST}`}>
          <li><a className={LINK} href="#/">Check names</a> that came from an AI assistant. If the package does not exist, do not go looking for a similar one</li>
          <li><a className={LINK} href="#/compare">Compare releases</a> before you update something important</li>
          <li>Pin exact versions and commit your lock file, so a bad release cannot arrive on its own</li>
          <li>Keep long-lived keys out of your shell profile and project folders, where a stealer looks first</li>
        </ul>
      </Section>
      <Section title="What happened in 2026">
        <ul className="space-y-4">
          {INCIDENTS.map((i) => (
            <li key={i.name}>
              <p><span className="font-medium">{i.name}</span> <span className="text-muted-foreground">{i.versions}, {i.date}</span></p>
              <p className="text-muted-foreground">{i.text}. <a className={LINK} href={i.source} target="_blank" rel="noreferrer">Read more at {i.by}</a></p>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="What DecoyBox can and cannot tell you">
        <ul className={`list-disc ${LIST}`}>
          <li>Checking uses public records from PyPI, npm and OSV.dev. It cannot see an attack nobody has reported</li>
          <li>Comparing reads the code itself, so it can catch something new. Code that hides its purpose well can still get past it</li>
          <li>The <a className={LINK} href="#/sandbox">sandbox</a> goes furthest: it runs one Python package among fake credentials and watches for theft</li>
          <li>Malware reports are sometimes wrong. Every finding shows its record or its lines of code, so you can judge it yourself</li>
        </ul>
      </Section>
    </div>
  );
}
