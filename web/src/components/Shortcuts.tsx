import { useEffect, useState, type ReactNode } from "react";
import { KeyboardIcon } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";
import { SidebarMenuButton } from "./ui/sidebar";

export const modifier = /Mac|iPad|iPhone/.test(navigator.platform) ? "⌘" : "Ctrl";

export function Keycap({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-current/25 px-1 font-mono text-[11px] font-medium">{children}</kbd>;
}

const actions = [
  ["Toggle sidebar", modifier, "B"],
  ["Check packages from the editor", modifier, "Enter"],
  ["Search all scans", "/"],
  ["Show shortcuts", "?"],
  ["Close a dialog", "Esc"],
];

export function Shortcuts() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "?" && !e.repeat && !(e.target as HTMLElement).closest("input, textarea, select, [role=dialog]")) setOpen(true);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<SidebarMenuButton className="h-9 gap-2.5 transition-colors" title="Keyboard shortcuts" aria-label="Keyboard shortcuts" />}>
        <KeyboardIcon /><span className="group-data-[collapsible=icon]:hidden">Keyboard shortcuts</span><span className="ml-auto group-data-[collapsible=icon]:hidden"><Keycap>?</Keycap></span>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Keyboard shortcuts</DialogTitle></DialogHeader>
        <dl className="divide-y">
          {actions.map(([label, ...keys]) => (
            <div key={label} className="flex items-center justify-between gap-3 py-3">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="flex gap-1">{keys.map(key => <Keycap key={key}>{key}</Keycap>)}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
