// The app shell: the side menu and which page is showing. Pages keep their own data.
// The menu is grouped by what a visitor needs: tools that run in the browser, then the Docker sandbox.
// #/ checks packages, #/compare compares two releases, #/sandbox is the dashboard, #/guide is advice.
// Shared links carry their text after the # sign, so it stays in the browser and out of server logs.
import { lazy, Suspense, useEffect, useRef, useState, type MouseEvent } from "react";
import { CSPProvider } from "@base-ui/react/csp-provider";
import SiGithub from "@icons-pack/react-simple-icons/icons/SiGithub";
import { BookOpenIcon, FileDiffIcon, HistoryIcon, LayoutDashboardIcon, PackageSearchIcon } from "lucide-react";
import { LazyMotion, m as motion, MotionConfig } from "motion/react";
import { FeedbackProvider, SwitchView } from "@/components/ui/feedback";
import { Shortcuts } from "@/components/Shortcuts";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInset,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Check } from "./Check";
import { Skeleton } from "@/components/ui/skeleton";
import { Boundary } from "./states";
import { Mark } from "./ui";

const loadMotion = () => import("./components/motionFeatures").then(m => m.default);
const Compare = lazy(() => import("./Compare").then(m => ({ default: m.Compare })));
const Guide = lazy(() => import("./Guide").then(m => ({ default: m.Guide })));
const Report = lazy(() => import("./Report").then(m => ({ default: m.Report })));
const Sandbox = lazy(() => import("./Sandbox").then(m => ({ default: m.Sandbox })));

const MENU = [
  { label: "Browser tools", items: [["check", "#/", "Check packages", PackageSearchIcon], ["compare", "#/compare", "Compare releases", FileDiffIcon]] },
  { label: "Docker sandbox", items: [["sandbox", "#/sandbox", "Dashboard", LayoutDashboardIcon], ["scans", "#/scans", "All scans", HistoryIcon]] },
  { label: "Resources", items: [["guide", "#/guide", "Stay safe", BookOpenIcon]] },
] as const;
const pages = MENU.flatMap(({ items }) => items.map(([key, , label]) => ({ key, label })));

function pageFor(path: string, query: URLSearchParams, updateScanQuery: (query: URLSearchParams) => void) {
  const id = path.match(/^#\/scan\/(\d+)$/)?.[1];
  if (id) return { tab: "scans", key: `scan-${id}`, node: <Report id={Number(id)} historyQuery={query.toString()} /> };
  if (path === "#/scans") return { tab: "scans", key: "scans", node: <Sandbox view="scans" query={query} onQueryChange={updateScanQuery} /> };
  if (path === "#/sandbox") return { tab: "sandbox", key: "sandbox", node: <Sandbox view="overview" /> };
  if (path === "#/guide") return { tab: "guide", key: "guide", node: <Guide /> };
  if (path === "#/compare") return { tab: "compare", key: `compare-${query}`, node: <Compare name={query.get("name")} eco={query.get("eco")} from={query.get("from")} to={query.get("to")} /> };
  return { tab: "check", key: "check", node: <Check shared={query.get("q")} /> };
}

const Brand = () => (
  <a className="flex items-center gap-2 text-base font-semibold tracking-tight" href="#/" aria-label="DecoyBox">
    <Mark className="size-6 shrink-0 text-primary" /><span className="group-data-[collapsible=icon]:hidden">DecoyBox</span>
  </a>
);

function Menu({ active }: { active: string }) {
  const { setOpenMobile } = useSidebar();
  const close = (e: MouseEvent) => { if ((e.target as HTMLElement).closest("a")) setOpenMobile(false); };
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="flex-row items-center justify-between gap-1 px-3 py-2.5 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:px-1" onClick={close}>
        <Brand />
        <SidebarTrigger className="text-muted-foreground" title="Toggle navigation rail" />
      </SidebarHeader>
      <SidebarContent role="navigation" aria-label="Main" onClick={close} className="gap-2 px-2 py-1 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
        {MENU.map(group => (
          <SidebarGroup key={group.label} className="p-0 group-data-[collapsible=icon]:w-auto">
            <SidebarGroupLabel className="h-6 px-2 text-[11px] font-medium tracking-wide text-muted-foreground group-data-[collapsible=icon]:hidden">{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {group.items.map(([key, href, label, Icon]) => (
                  <SidebarMenuItem key={key}>
                    <SidebarMenuButton isActive={active === key} tooltip={label} aria-label={label}
                      className="relative isolate h-8 gap-2.5 overflow-visible rounded-md px-2.5 font-medium text-muted-foreground hover:bg-muted data-active:bg-transparent data-active:font-medium data-active:text-foreground"
                      render={<a href={href} aria-current={active === key ? "page" : undefined} />}>
                      {active === key && (
                        <motion.span layoutId="selection" aria-hidden="true" transition={{ type: "spring", stiffness: 460, damping: 38 }}
                          className="absolute inset-0 -z-10 rounded-md bg-secondary forced-colors:border forced-colors:border-current" />
                      )}
                      <Icon aria-hidden className={active === key ? "text-primary" : undefined} /><span className="group-data-[collapsible=icon]:hidden">{label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="mx-2 border-t px-0 py-2 group-data-[collapsible=icon]:mx-0 group-data-[collapsible=icon]:items-center text-muted-foreground">
        <SidebarMenu className="gap-1 group-data-[collapsible=icon]:w-auto">
          <SidebarMenuItem className="hidden md:block"><Shortcuts /></SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Source code" aria-label="Source code" className="h-8 gap-2.5 rounded-md px-2.5 font-medium text-muted-foreground transition-colors" render={<a href="https://github.com/atikaahussain/DecoyBox" target="_blank" rel="noreferrer" />}>
              <SiGithub aria-hidden className="size-4 text-foreground" /><span className="group-data-[collapsible=icon]:hidden">Source code</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

export function App() {
  const content = useRef<HTMLDivElement>(null);
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onHash = () => setHash(location.hash);
    addEventListener("hashchange", onHash);
    addEventListener("check-edited", onHash);
    return () => {
      removeEventListener("hashchange", onHash);
      removeEventListener("check-edited", onHash);
    };
  }, []);
  const [path, query] = hash.split("?");
  const page = pageFor(path, new URLSearchParams(query), params => {
    if (location.hash.split("?")[0] !== "#/scans") return;
    const search = params.toString();
    const next = search ? `#/scans?${search}` : "#/scans";
    history.replaceState(history.state, "", next);
    setHash(next);
  });
  const title = page.key.startsWith("scan-") ? `Scan ${page.key.slice(5)}` : pages.find(p => p.key === page.tab)?.label;
  useEffect(() => { document.title = `${title} · DecoyBox`; }, [title]);
  return (
    <CSPProvider disableStyleElements>
      <LazyMotion features={loadMotion} strict>
        <MotionConfig reducedMotion="user">
          <FeedbackProvider>
            <TooltipProvider delay={350}>
              <SidebarProvider defaultOpen={!document.cookie.split("; ").includes("sidebar_state=false")}>
                <button type="button" className="fixed top-2 left-2 z-50 -translate-y-[150%] focus:translate-y-0 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-background"
                  onClick={() => { content.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); }}>Skip to content</button>
                <Menu active={page.tab} />
                <SidebarInset className="app-surface min-w-0">
                  <div className="sticky top-0 z-10 flex items-center gap-3 border-b bg-sidebar px-4 py-3 md:hidden">
                    <SidebarTrigger /><Brand />
                  </div>
                  <div ref={content} tabIndex={-1} className={`mx-auto w-full min-w-0 px-4 pt-6 pb-14 outline-none sm:px-7 md:pt-10 lg:px-12 xl:px-16 ${page.tab === "sandbox" ? "max-w-[84rem]" : "max-w-[70rem]"}`}>
                    <SwitchView view={page.key} onExit={() => {
                      window.scrollTo(0, 0);
                      content.current?.focus({ preventScroll: true });
                    }}>
                      <Boundary>
                        <Suspense fallback={<Skeleton className="h-56" role="status" aria-label="Loading page" />}>
                          {page.node}
                        </Suspense>
                      </Boundary>
                    </SwitchView>
                  </div>
                </SidebarInset>
              </SidebarProvider>
            </TooltipProvider>
          </FeedbackProvider>
        </MotionConfig>
      </LazyMotion>
    </CSPProvider>
  );
}
