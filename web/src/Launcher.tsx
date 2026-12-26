// The New scan button and its dialog: a package from PyPI, or one of the built-in test samples.
// Input is checked here for quick feedback, with the message next to the field it belongs to.
// The server checks the same rules again, because browser checks alone are not security.
// The dialog closes at once and the progress card takes over, before the server even answers.
// If the server refuses, the dialog opens again and says why.
import { useState, type FormEvent } from "react";
import { PlusIcon } from "lucide-react";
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
  const [sample, setSample] = useState("direct");
  const [errors, setErrors] = useState<{ name?: string; version?: string; server?: string }>({});

  function start(body: Body) {
    setErrors({});
    setOpen(false);
    const isSample = "sample" in body;
    onStarted({
      id: "pending", name: isSample ? body.sample : body.name, version: isSample ? "0.1" : body.version,
      sample: isSample, state: "running", stage: "download", started: Date.now() / 1000,
      finished: null, scan_id: null, verdict: null, error: null,
    });
    api.start(body).then(onStarted, (e: Error) => {
      setErrors({ server: e.message });
      setOpen(true);
      api.job().then(onStarted, () => onStarted(null));
    });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const found = {
      name: NAME.test(name.trim()) ? undefined : "Enter a package name, such as requests",
      version: VERSION.test(version.trim()) ? undefined : "Enter an exact version, such as 2.32.3",
    };
    if (found.name || found.version) return setErrors(found);
    start({ name: name.trim(), version: version.trim() });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="lg" disabled={busy || !status?.sandbox} />}><PlusIcon data-icon="inline-start" />{busy ? "Scan running" : "New scan"}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New scan</DialogTitle>
          <DialogDescription>Takes about 20 seconds. The package runs in a sealed container, not on your computer itself</DialogDescription>
        </DialogHeader>
        {errors.server && <FieldError>{errors.server}</FieldError>}
        <Tabs defaultValue="package">
          <TabsList className="mb-3 w-full"><TabsTrigger value="package">From PyPI</TabsTrigger><TabsTrigger value="sample">Test sample</TabsTrigger></TabsList>
          <TabsContent value="package">
            <form onSubmit={submit} noValidate>
              <FieldGroup>
                <Field data-invalid={!!errors.name}>
                  <FieldLabel htmlFor="scan-name">Package</FieldLabel>
                  <Input id="scan-name" autoFocus value={name} placeholder="requests" maxLength={100} autoComplete="off" spellCheck={false} aria-invalid={!!errors.name}
                    onChange={(e) => { setName(e.target.value); setErrors({}); }} />
                  {errors.name && <FieldError>{errors.name}</FieldError>}
                </Field>
                <Field data-invalid={!!errors.version}>
                  <FieldLabel htmlFor="scan-version">Version</FieldLabel>
                  <Input id="scan-version" value={version} placeholder="2.32.3" maxLength={64} autoComplete="off" spellCheck={false} aria-invalid={!!errors.version}
                    onChange={(e) => { setVersion(e.target.value); setErrors({}); }} />
                  {errors.version && <FieldError>{errors.version}</FieldError>}
                </Field>
                <Button type="submit" size="lg">Start scan</Button>
              </FieldGroup>
            </form>
          </TabsContent>
          <TabsContent value="sample">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="scan-sample">Sample</FieldLabel>
                <NativeSelect id="scan-sample" className="w-full" value={sample} onChange={(e) => setSample(e.target.value)}>
                  {status?.samples.map((s) => <NativeSelectOption key={s} value={s}>{s}</NativeSelectOption>)}
                </NativeSelect>
                <FieldDescription>Harmless packages that copy the tricks real stealers use, so you can see a detection</FieldDescription>
              </Field>
              <Button size="lg" onClick={() => start({ sample })}>Run sample</Button>
            </FieldGroup>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
