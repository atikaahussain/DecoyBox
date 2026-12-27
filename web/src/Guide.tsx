// The Guide page: how these attacks work and what a person can do about them today.
// It opens with the one setting that helps most, a waiting period, with one tab per installer.
// Then what happened in 2026 with sources, what to do after a bad install, and what DecoyBox misses.
// Each snippet links to the installer documentation for its configuration and scope.
import type { ReactNode } from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { INCIDENTS } from "./incidents";
import { Copy, PageHead, SectionHeading } from "./ui";

const SETTINGS = [
  {
    tool: "npm", context: "Terminal", needs: "npm 11.10+", command: true,
    code: "npm config set min-release-age=7",
    where: "Run once to set the minimum age in your npm user config.",
    docs: "https://docs.npmjs.com/cli/v11/using-npm/config/#min-release-age",
  },
  {
    tool: "pip", context: "Terminal", needs: "pip 26.1+", command: true,
    code: "pip config set global.uploaded-prior-to P7D",
    where: "Run once to apply a seven-day cutoff to compatible package indexes.",
    docs: "https://pip.pypa.io/en/stable/user_guide/#filtering-by-upload-time",
  },
  {
    tool: "uv", context: "uv.toml", command: false,
    code: 'exclude-newer = "7 days"',
    where: "Add to uv.toml or under [tool.uv] in pyproject.toml.",
    docs: "https://docs.astral.sh/uv/reference/settings/#exclude-newer",
  },
  {
    tool: "pnpm", context: "pnpm-workspace.yaml", needs: "pnpm 10.16+", command: false,
    code: "minimumReleaseAge: 10080",
    where: "Add to pnpm-workspace.yaml. pnpm measures the delay in minutes.",
    docs: "https://pnpm.io/settings#minimumreleaseage",
  },
];

const LIST = "space-y-2 pl-5 text-muted-foreground";
const LINK = "text-primary underline underline-offset-4 hover:text-foreground";
const ACTION_LINK = "font-medium text-ok underline underline-offset-4 hover:text-foreground";

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <AccordionItem value={title}>
      <AccordionTrigger className="items-center gap-3 py-3.5 text-sm font-medium">
        {title}
      </AccordionTrigger>
      <AccordionContent className="max-w-3xl pb-4 leading-relaxed">{children}</AccordionContent>
    </AccordionItem>
  );
}

export function Guide() {
  return (
    <>
      <PageHead title="Stay safe" text="Reduce your exposure to risky package releases and know what to do after a bad install." />
      <section className="border-y py-4" aria-labelledby="release-age-heading">
        <h2 id="release-age-heading" className="text-lg font-semibold text-ok sm:text-xl">Wait seven days before installing new releases</h2>
        <p className="mt-1 mb-3 max-w-2xl text-sm text-muted-foreground">Set a minimum release age in your installer to give maintainers time to catch and remove harmful releases.</p>
        <Tabs defaultValue="npm" className="gap-2.5">
          <TabsList aria-label="Installer" className="max-sm:w-full">
            {SETTINGS.map(s => <TabsTrigger key={s.tool} value={s.tool} className="min-w-12 px-3 font-mono">{s.tool}</TabsTrigger>)}
          </TabsList>
          {SETTINGS.map((s) => (
            <TabsContent key={s.tool} value={s.tool} className="space-y-2 focus-visible:outline-2 focus-visible:outline-ring">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="font-medium">{s.context}</span>
                {s.needs && <span className="text-muted-foreground">{s.needs}</span>}
              </div>
              <div className="grid items-center gap-x-4 gap-y-2 border-y bg-editor px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto]">
                <code className="min-w-0 text-sm wrap-anywhere whitespace-pre-wrap select-all">{s.code}</code>
                <div className="justify-self-start sm:justify-self-end">
                  <Copy text={s.code} label={s.command ? "Copy command" : "Copy setting"} className="bg-ok/12 text-ok hover:bg-ok/20" />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                {s.where} <a className={LINK} href={s.docs} target="_blank" rel="noreferrer">{s.tool} docs</a>
              </p>
            </TabsContent>
          ))}
        </Tabs>
        <p className="mt-4 text-xs text-muted-foreground">A delay can also hold back security fixes. For an urgent update, <a className={ACTION_LINK} href="#/">check the exact release</a> and consult your installer’s override instructions.</p>
      </section>
      <section aria-label="Safety advice" className="mt-5 border-b">
        <Accordion multiple>
          <Topic title="If you already installed a bad version">
            <ol className={`list-decimal ${LIST}`}>
              <li>Disconnect that machine or stop that build job</li>
              <li>From a different, clean device, replace every password, token and key it could reach: cloud, GitHub, npm, PyPI, SSH and .env files</li>
              <li>Look for sign-ins, releases and commits you did not make</li>
              <li>Rebuild the machine or container. Removing the package does not remove what it left behind</li>
            </ol>
          </Topic>
          <Topic title="Before you install or update">
            <ul className={`list-disc ${LIST}`}>
              <li><a className={ACTION_LINK} href="#/">Check package names</a> suggested by an AI assistant against the project’s official documentation</li>
              <li><a className={ACTION_LINK} href="#/compare">Compare releases</a> before an important update</li>
              <li>Pin exact versions and commit your lock file, so a bad release cannot arrive on its own</li>
              <li>Keep long-lived keys out of your shell profile and project folders, where a stealer looks first</li>
            </ul>
          </Topic>
          <Topic title="What happened in 2026">
            <ul className="space-y-4">
              {INCIDENTS.map((i) => (
                <li key={i.name}>
                  <p><span className="font-medium">{i.name}</span> <span className="text-muted-foreground">{i.versions}, {i.date}</span></p>
                  <p className="text-muted-foreground">{i.text}. <a className={LINK} href={i.source} target="_blank" rel="noreferrer">Read more at {i.by}</a></p>
                </li>
              ))}
            </ul>
          </Topic>
          <Topic title="What DecoyBox can and cannot tell you">
            <ul className={`list-disc ${LIST}`}>
              <li>Checking uses public records from PyPI, npm and OSV.dev. It cannot see an attack nobody has reported</li>
              <li>Comparing reads the code itself, so it can catch something new. Code that hides its purpose well can still get past it</li>
              <li>The <a className={LINK} href="#/sandbox">sandbox</a> goes furthest: it runs one Python package among fake credentials and watches for theft</li>
              <li>Malware reports are sometimes wrong. Every finding shows its record or its lines of code, so you can judge it yourself</li>
            </ul>
          </Topic>
        </Accordion>
      </section>
    </>
  );
}
