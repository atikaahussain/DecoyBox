import { useRef, useState, type DragEvent } from "react";
import { FileUpIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "./ui/button";
import { ActionLabel } from "./ui/feedback";
import { FieldError } from "./ui/field";
import { Spinner } from "./ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import { Textarea } from "./ui/textarea";
import { EcoPicker } from "./Registry";
import { Keycap, modifier } from "./Shortcuts";
import type { Eco } from "../check/parse";

type EditorProps = {
  text: string;
  eco: Eco;
  busy: boolean;
  error: string;
  onEdit: (text: string, eco: Eco) => void;
  onOpen: (file: File) => void;
  onRun: () => void;
  onClear: () => void;
};

const hints = {
  PyPI: "pip install requests\nnumpy==2.2.0\n\n# Or paste requirements.txt",
  npm: "npm install axios\nexpress@5.1.0\n\n# Or paste package.json",
};

export function PackageEditor({ text, eco, busy, error, onEdit, onClear, onOpen, onRun }: EditorProps) {
  const file = useRef<HTMLInputElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [over, setOver] = useState(false);
  const [scroll, setScroll] = useState(0);

  function drop(event: DragEvent) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    setOver(false);
    const first = event.dataTransfer.files[0];
    if (first) onOpen(first);
  }

  return (
    <form onSubmit={e => { e.preventDefault(); if (!busy) onRun(); }}
      onDragOver={e => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
      onDrop={drop}>
      <div className="relative border-y py-3">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="packages" className="font-medium">
            Package input
          </label>
          <EcoPicker eco={eco} onChange={next => onEdit(text, next)} />
        </div>
        <div className={cn("flex overflow-hidden rounded-lg border border-input bg-editor font-mono transition-colors focus-within:border-ring",
          error && "border-warn/80", over && "border-primary")}>
          {/* Paint only the visible gutter, even for large lock files. */}
          <div aria-hidden className="relative my-3 hidden w-10 shrink-0 overflow-hidden border-r text-right text-xs leading-[24px] text-muted-foreground/65 select-none sm:block">
            <div className="absolute inset-x-0 pr-3" style={{ transform: `translateY(-${scroll % 24}px)` }}>
              {Array.from({ length: 6 }, (_, i) => <div key={i}>{Math.floor(scroll / 24) + i + 1}</div>)}
            </div>
          </div>
          <Textarea id="packages" ref={input} value={text} placeholder={hints[eco]} aria-label="Packages to check" wrap="off"
            spellCheck={false} autoCapitalize="off" autoComplete="off" aria-invalid={!!error} aria-describedby={error ? "check-error check-note" : "check-note"}
            className="h-36 field-sizing-fixed min-w-0 flex-1 resize-none rounded-none border-0 bg-transparent px-3 py-3 leading-[24px] caret-primary placeholder:text-muted-foreground/90 focus-visible:ring-0 aria-invalid:ring-0 max-sm:placeholder-shown:whitespace-pre-wrap dark:bg-transparent dark:aria-invalid:ring-0"
            onScroll={e => setScroll(e.currentTarget.scrollTop)}
            onChange={e => onEdit(e.target.value, eco)}
            onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!busy) onRun(); } }} />
        </div>
        {error && <FieldError id="check-error" className="mt-2">{error}</FieldError>}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Tooltip>
              <TooltipTrigger render={<Button type="button" variant="secondary" size="sm" onClick={() => file.current?.click()} />}>
                <FileUpIcon />Open file
              </TooltipTrigger>
              <TooltipContent>Check requirements.txt, pyproject.toml, uv.lock, poetry.lock, package.json or package-lock.json up to 5 MB.</TooltipContent>
            </Tooltip>
            {text ? <Button size="sm" type="button" variant="ghost" className="text-muted-foreground" onClick={() => {
              onClear();
              input.current?.focus();
            }}>Clear input</Button> : <span className="hidden text-xs text-muted-foreground lg:inline">or drop a file here</span>}
          </div>
          <Button type="submit" size="lg" className="max-sm:px-3 max-[380px]:w-full" disabled={busy}>
            <ActionLabel busy={busy} idle="Check packages" active={<><Spinner aria-hidden />Checking…</>} />
            <span className="ml-1 hidden sm:flex" aria-hidden><Keycap>{modifier} ↵</Keycap></span>
          </Button>
        </div>
        {over && <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/95 text-base font-medium text-primary">Drop file to check</div>}
      </div>
      <input ref={file} type="file" hidden onChange={e => { const first = e.target.files?.[0]; if (first) onOpen(first); e.target.value = ""; }} />
    </form>
  );
}
