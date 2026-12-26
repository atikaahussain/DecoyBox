// The app shell: the side menu and which page is showing. Pages keep their own data.
// The menu is grouped by what a visitor needs: tools that run in the browser, then the Docker sandbox.
// #/ checks packages, #/compare compares two releases, #/sandbox is the dashboard, #/guide is advice.
// Shared links carry their text after the # sign, so it stays in the browser and out of server logs.
// Nothing draws until the font is ready, so the page appears in one piece.
import { StrictMode, useEffect, useState, type MouseEvent } from "react";
import { createRoot } from "react-dom/client";
import { CSPProvider } from "@base-ui/react/csp-provider";
import { BookOpenIcon, CodeIcon, FileDiffIcon, LayoutDashboardIcon, ListIcon, PackageSearchIcon } from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInset,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./index.css";
import { Check } from "./Check";
import { Compare } from "./Compare";
import { Guide } from "./Guide";
import { Report } from "./Report";
import { Sandbox } from "./Sandbox";
import { Boundary } from "./states";
import { Mark } from "./ui";

const MENU = [
  { label: "Runs in your browser", items: [["check", "#/", "Check packages", PackageSearchIcon], ["compare", "#/compare", "Compare releases", FileDiffIcon]] },
  { label: "Docker sandbox", items: [["sandbox", "#/sandbox", "Dashboard", LayoutDashboardIcon], ["scans", "#/scans", "All scans", ListIcon]] },
  { label: "Help", items: [["guide", "#/guide", "Stay safe", BookOpenIcon]] },
] as const;

function pageFor(path: string, query: URLSearchParams) {
  const id = path.match(/^#\/scan\/(\d+)$/)?.[1];
  if (id) return { tab: "scans", key: `scan-${id}`, node: <Report id={Number(id)} /> };
  if (path === "#/scans") return { tab: "scans", key: "scans", node: <Sandbox view="scans" /> };
  if (path === "#/sandbox") return { tab: "sandbox", key: "sandbox", node: <Sandbox view="overview" /> };
  if (path === "#/guide") return { tab: "guide", key: "guide", node: <Guide /> };
  if (path === "#/compare") return { tab: "compare", key: `compare-${query}`, node: <Compare name={query.get("name")} eco={query.get("eco")} from={query.get("from")} to={query.get("to")} /> };
  return { tab: "check", key: "check", node: <Check shared={query.get("q")} /> };
}

const Brand = () => <a className="flex items-center gap-2 rounded-md px-2 py-1 text-base font-semibold" href="#/"><Mark />DecoyBox</a>;

function Menu({ active }: { active: string }) {
  const { setOpenMobile } = useSidebar();
  const close = (e: MouseEvent) => { if ((e.target as HTMLElement).closest("a")) setOpenMobile(false); };
  return (
    <Sidebar>
      <SidebarHeader className="pt-4" onClick={close}><Brand /></SidebarHeader>
      <SidebarContent onClick={close}>
        {MENU.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map(([key, href, label, Icon]) => (
                  <SidebarMenuItem key={key}>
                    <SidebarMenuButton isActive={active === key} render={<a href={href} aria-current={active === key ? "page" : undefined} />}><Icon /><span>{label}</span></SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="pb-4">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton render={<a href="https://github.com/atikaahussain/DecoyBox" target="_blank" rel="noreferrer" />}><CodeIcon /><span>Source code</span></SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onHash = () => { setHash(location.hash); window.scrollTo(0, 0); };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  const [path, query] = hash.split("?");
  const page = pageFor(path, new URLSearchParams(query));
  return (
    <CSPProvider disableStyleElements>
      <TooltipProvider>
        <SidebarProvider>
          <Menu active={page.tab} />
          <SidebarInset className="min-w-0">
            <div className="sticky top-0 z-10 flex items-center gap-1 border-b bg-background px-3 py-2 md:hidden"><SidebarTrigger /><Brand /></div>
            <div className="mx-auto w-full max-w-6xl px-4 py-7 md:px-10 md:py-12" key={page.key}><Boundary>{page.node}</Boundary></div>
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    </CSPProvider>
  );
}

const font = document.fonts.load('400 14px "Manrope Variable"');
Promise.race([font, new Promise((r) => setTimeout(r, 1500))]).catch(() => {}).then(() =>
  createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>));
