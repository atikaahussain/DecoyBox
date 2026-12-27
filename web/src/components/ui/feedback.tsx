import { useEffect, useRef, useState, type ReactNode } from "react";
import { Toast } from "@base-ui/react/toast";
import { cn } from "cn";
import { CheckIcon, CircleCheckIcon, CopyIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import { AnimatePresence, m as motion, useReducedMotion } from "motion/react";
import { Button } from "./button";
import { Spinner } from "./spinner";

export function FeedbackProvider({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider timeout={2600} limit={2}>
      {children}
      <Notifications />
    </Toast.Provider>
  );
}

function Notifications() {
  const { toasts } = Toast.useToastManager();
  return (
    <Toast.Portal>
      <Toast.Viewport className="fixed right-4 bottom-5 z-60 flex w-80 max-w-[calc(100%-2rem)] flex-col-reverse gap-2 outline-none sm:right-6 sm:bottom-6">
        {toasts.map(toast => (
          <Toast.Root key={toast.id} toast={toast} swipeDirection="right"
            className="flex items-center gap-3 rounded-xl border border-input bg-popover py-3 pr-2 pl-4 shadow-xl data-swiping:translate-x-(--toast-swipe-movement-x) transition-[opacity,translate] data-swiping:transition-none duration-200 data-ending-style:translate-y-2 data-ending-style:opacity-0 data-limited:hidden data-starting-style:translate-y-3 data-starting-style:opacity-0">
            {toast.type === "error" ? <TriangleAlertIcon className="size-5 shrink-0 text-warn" /> : <CircleCheckIcon className="size-5 shrink-0 text-ok" />}
            <Toast.Content className="min-w-0 flex-1">
              <Toast.Title className="font-semibold" />
              <Toast.Description className="text-xs text-muted-foreground" />
            </Toast.Content>
            {toast.actionProps && <Toast.Action render={<Button variant="secondary" size="sm" />} />}
            <Toast.Close render={<Button variant="ghost" size="icon-sm" aria-label="Dismiss notification" />}><XIcon /></Toast.Close>
          </Toast.Root>
        ))}
      </Toast.Viewport>
    </Toast.Portal>
  );
}

// Stack labels in one grid cell so the control and its neighbours never jump.
export function ActionLabel({ idle, active, busy }: { idle: ReactNode; active: ReactNode; busy: boolean }) {
  return (
    <span className="inline-grid place-items-center *:col-start-1 *:row-start-1 *:flex *:items-center *:gap-2 *:transition-[opacity,translate] *:duration-100 *:not-aria-hidden:delay-100">
      <span aria-hidden={busy} className="aria-hidden:opacity-0 motion-safe:aria-hidden:-translate-y-1">{idle}</span>
      <span aria-hidden={!busy} className="aria-hidden:opacity-0 motion-safe:aria-hidden:translate-y-1 aria-hidden:**:data-[slot=spinner]:animate-none">{active}</span>
    </span>
  );
}

export function Copy({ text, label = "Copy", iconOnly = false, className }: {
  text: string; label?: string; iconOnly?: boolean; className?: string;
}) {
  const [state, setState] = useState<"idle" | "pending" | "success" | "error">("idle");
  const timeout = useRef<number | undefined>(undefined);
  const attempt = useRef(0);
  const { add } = Toast.useToastManager();
  useEffect(() => {
    setState("idle");
    return () => { attempt.current++; clearTimeout(timeout.current); };
  }, [text]);

  async function copy() {
    const id = ++attempt.current;
    clearTimeout(timeout.current);
    setState("pending");
    try {
      await navigator.clipboard.writeText(text);
      if (id !== attempt.current) return;
      setState("success");
      add({ id: "clipboard", type: "success", title: "Copied to clipboard", description: undefined, timeout: 2600, priority: "low" });
    } catch {
      if (id !== attempt.current) return;
      setState("error");
      add({ id: "clipboard", type: "error", priority: "high", timeout: 6000,
        title: "Couldn’t copy", description: "Allow clipboard access in your browser and try again." });
    }
    timeout.current = window.setTimeout(() => setState("idle"), 2200);
  }

  const success = state === "success";
  const failed = state === "error";
  const Icon = success ? CheckIcon : failed ? TriangleAlertIcon : state === "pending" ? Spinner : CopyIcon;
  return (
    <Button type="button" variant={iconOnly ? "ghost" : "secondary"} size={iconOnly ? "icon-sm" : "sm"}
      aria-label={success ? "Copied" : failed ? "Retry copy" : label} title={iconOnly ? label : undefined}
      className={cn(className, success && "border-ok/30 bg-ok/12 text-ok hover:bg-ok/15",
        failed && "bg-secondary text-warn hover:bg-muted")}
      aria-busy={state === "pending"} onClick={() => { if (state !== "pending") copy(); }}>
      <Icon key={state} className="motion-safe:animate-in motion-safe:zoom-in-60 motion-safe:duration-200" />
      {!iconOnly && <ActionLabel idle={label} busy={success || failed} active={failed ? "Retry" : "Copied"} />}
    </Button>
  );
}

// Keep the previous view visible until the new one takes its place.
export function SwitchView({ view, children, onExit }: { view: string; children: ReactNode; onExit?: () => void }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false} mode="wait" onExitComplete={onExit}>
      <motion.div key={view} initial={{ opacity: 0, y: reduce ? 0 : 9 }} animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduce ? 0 : 0.24, ease: [0.2, 0.8, 0.2, 1] }}
        exit={{ opacity: 0, y: reduce ? 0 : -4, transition: { duration: reduce ? 0 : 0.1 } }}>
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
