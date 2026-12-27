// The New scan button and its dialog: a package from PyPI, or one of the built-in test samples.
// Input is checked here for quick feedback, with the message next to the field it belongs to.
// The server checks the same rules again, because browser checks alone are not security.
// Keep the selected tab, package and version in place until the server accepts the job.
import { useState, type FormEvent } from "react";
import { Spinner } from "@/components/ui/spinner";
import { ActionLabel } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, type Job, type Status } from "./api";

const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,98}[A-Za-z0-9])?$/;
const VERSION = /^[A-Za-z0-9][A-Za-z0-9.+!_-]{0,63}$/;
type Body = { name: string; version: string } | { sample: string };

export function NewScan({ busy, status, onStarted }: { busy: boolean; status: Status | null | undefined; onStarted: (j: Job | null) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [version, setVersion] = useState("");
  const [tab, setTab] = useState("package");
  const [sample, setSample] = useState("");
  const [pending, setPending] = useState(false);
  const selected = status?.samples.includes(sample) ? sample : status?.samples[0];
  const disabled = !status?.sandbox || pending || busy;
  const [errors, setErrors] = useState<{ name?: string; version?: string; server?: string }>({});

  async function start(body: Body) {
    if (disabled) return;
    setPending(true);
    setErrors({});
    try {
      const job = await api.start(body);
      onStarted(job);
      setOpen(false);
    } catch (e) {
      setErrors({ server: (e as Error).message });
    } finally {
      setPending(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const found = {
      name: NAME.test(name.trim()) ? undefined : "Enter a package name, such as requests",
      version: VERSION.test(version.trim()) ? undefined : "Enter an exact version, such as 2.32.3",
    };
    if (found.name || found.version) {
      setErrors(found);
      document.getElementById(found.name ? "scan-name" : "scan-version")?.focus();
      return;
    }
    start({ name: name.trim(), version: version.trim() });
  }

  return (
    <Dialog open={open} onOpenChange={next => { if (!pending) { setOpen(next); setErrors({}); if (next) setTab("package"); } }}>
      <DialogTrigger render={<Button size="lg" disabled={disabled} />}>{busy ? "Scan running" : status === undefined ? "Connecting…" : "New scan"}</DialogTrigger>
      <DialogContent showCloseButton={!pending} className="max-sm:p-4">
        <DialogHeader>
          <DialogTitle>New scan</DialogTitle>
          <DialogDescription>Takes about 20 seconds. The package runs in a sealed container, not on your computer itself</DialogDescription>
        </DialogHeader>
        {errors.server && <FieldError>{errors.server}</FieldError>}
        <Tabs value={tab} onValueChange={value => {
          if (!pending) { setTab(String(value)); setErrors({}); }
        }}>
          <TabsList className="mb-3 w-full"><TabsTrigger value="package" disabled={pending && tab !== "package"}>From PyPI</TabsTrigger><TabsTrigger value="sample" disabled={tab !== "sample" && (pending || !status?.samples.length)}>Test sample</TabsTrigger></TabsList>
          <TabsContent value="package">
            <form onSubmit={submit} noValidate>
              <FieldGroup>
                <Field data-invalid={!!errors.name}>
                  <FieldLabel htmlFor="scan-name">Package</FieldLabel>
                  <Input id="scan-name" disabled={pending} autoFocus value={name} placeholder="requests" maxLength={100} autoComplete="off" spellCheck={false} aria-invalid={!!errors.name} aria-describedby={errors.name ? "scan-name-error" : undefined}
                    onChange={(e) => { setName(e.target.value); setErrors({ version: errors.version }); }} />
                  {errors.name && <FieldError id="scan-name-error">{errors.name}</FieldError>}
                </Field>
                <Field data-invalid={!!errors.version}>
                  <FieldLabel htmlFor="scan-version">Version</FieldLabel>
                  <Input id="scan-version" disabled={pending} value={version} placeholder="2.32.3" maxLength={64} autoComplete="off" spellCheck={false} aria-invalid={!!errors.version} aria-describedby={errors.version ? "scan-version-error" : undefined}
                    onChange={(e) => { setVersion(e.target.value); setErrors({ name: errors.name }); }} />
                  {errors.version && <FieldError id="scan-version-error">{errors.version}</FieldError>}
                </Field>
                <Button type="submit" size="lg" disabled={disabled}>
                  <ActionLabel idle="Start scan" busy={pending} active={<><Spinner aria-hidden />Starting…</>} />
                </Button>
              </FieldGroup>
            </form>
          </TabsContent>
          <TabsContent value="sample">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="scan-sample">Sample</FieldLabel>
                <NativeSelect id="scan-sample" className="w-full" disabled={pending} value={selected ?? ""} onChange={(e) => setSample(e.target.value)}>
                  {status?.samples.map((s) => <NativeSelectOption key={s} value={s}>{s}</NativeSelectOption>)}
                </NativeSelect>
                <FieldDescription>Harmless packages that copy the tricks real stealers use, so you can see a detection</FieldDescription>
              </Field>
              <Button size="lg" disabled={disabled || !selected} onClick={() => selected && start({ sample: selected })}>
                <ActionLabel idle="Run sample" busy={pending} active={<><Spinner aria-hidden />Starting…</>} />
              </Button>
            </FieldGroup>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
