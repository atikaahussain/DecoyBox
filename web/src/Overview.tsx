// The dashboard, in order of importance: thefts caught first, then what was taken, then every result.
// The large card names each package that sent a fake credential out, what it took and where it sent it.
// Beside it, one bar per fake credential shows how often packages went for it.
// Every figure comes from the scan history; nothing is estimated or invented.
// Before the first scan, Welcome explains the sandbox instead of showing empty charts.
import { useEffect, useState } from "react";
import { ChevronRightIcon } from "lucide-react";
import { api, type Overview as Data } from "./api";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress, ProgressLabel } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Notice, Retry } from "./states";
import { ToneIcon, decoyName, packageName, plural, visible, when } from "./ui";

export function Overview({ refresh }: { refresh: number }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { api.overview().then((d) => { setData(d); setError(""); }, (e: Error) => setError(e.message)); }, [refresh, attempt]);

  if (error && !data) {
    return <Card><Notice tone="error" title="The dashboard could not load" detail={error} action={<Retry onClick={() => setAttempt((n) => n + 1)} />} /></Card>;
  }
  if (!data) return <div className="grid gap-4 lg:grid-cols-3"><Skeleton className="h-80 lg:col-span-2" /><Skeleton className="h-80" /></div>;
  if (!data.total) return <Welcome />;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Thefts data={data} />
      <Targets data={data} />
    </div>
  );
}

function Thefts({ data }: { data: Data }) {
  const caught = data.theft_total;
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-3 text-2xl tracking-[-0.02em]">
          <ToneIcon tone={caught ? "bad" : "ok"} className="size-8" />
          {caught ? `${plural(caught, "scan")} caught a theft` : "No theft seen so far"}
        </CardTitle>
        <CardDescription>
          {caught ? `Out of ${plural(data.total, "scan")}. The credentials were fake, so nothing real was lost` : `None of the ${plural(data.total, "scan")} sent a fake credential out`}
        </CardDescription>
      </CardHeader>
      {caught > 0 && (
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow><TableHead>Package</TableHead><TableHead>What it took</TableHead><TableHead className="hidden sm:table-cell">Sent to</TableHead><TableHead className="hidden text-right md:table-cell">When</TableHead><TableHead className="hidden sm:table-cell"><span className="sr-only">Open</span></TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {data.thefts.map((t) => (
                <TableRow key={t.scan_id} className="cursor-pointer" onClick={() => { location.hash = `#/scan/${t.scan_id}`; }}>
                  <TableCell className="max-w-44 truncate font-medium"><a className="underline-offset-4 hover:underline" href={`#/scan/${t.scan_id}`}>{packageName(t.label)}</a></TableCell>
                  <TableCell className="whitespace-normal"><span className="flex flex-wrap gap-1">{t.decoys.map((d) => <Badge key={d} variant="secondary">{decoyName(d)}</Badge>)}</span></TableCell>
                  <TableCell className="hidden max-w-52 truncate text-muted-foreground sm:table-cell">{visible(t.hosts.join(", "))}</TableCell>
                  <TableCell className="hidden text-right text-muted-foreground md:table-cell">{when(t.time)}</TableCell>
                  <TableCell className="hidden w-8 text-right sm:table-cell"><ChevronRightIcon className="ml-auto size-4 text-muted-foreground" aria-hidden="true" /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {caught > data.thefts.length && <p className="mt-3 text-muted-foreground">The latest {data.thefts.length} are shown</p>}
        </CardContent>
      )}
    </Card>
  );
}

function Targets({ data }: { data: Data }) {
  const hit = data.decoys.filter((d) => d.sent || d.opened);
  const safe = data.decoys.filter((d) => !d.sent && !d.opened);
  const most = Math.max(1, ...hit.map((d) => d.sent));
  return (
    <Card>
      <CardHeader>
        <CardTitle>What they went for</CardTitle>
        <CardDescription>Times each fake credential was sent out</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {hit.map((d) => (
          <Progress key={d.name} value={d.sent} max={most} className="gap-1.5 **:data-[slot=progress-indicator]:bg-bad">
            <ProgressLabel className="min-w-0 flex-1 truncate font-normal">{decoyName(d.name)}</ProgressLabel>
            <span className="font-medium">{d.sent}</span>
          </Progress>
        ))}
        {!hit.length && <p className="text-muted-foreground">No fake credential has been touched</p>}
        {hit.length > 0 && safe.length > 0 && <p className="text-muted-foreground">Never touched: {safe.map((d) => decoyName(d.name)).join(", ")}</p>}
      </CardContent>
    </Card>
  );
}

function Welcome() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">No scans yet</CardTitle>
        <CardDescription className="max-w-2xl">Start a scan and DecoyBox installs the package inside a sealed Docker container, where the only credentials are fake. If the package takes one, you see which and where it was sent. The package never runs on your computer itself</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-1.5">
        {["OPENAI_API_KEY", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "DATABASE_URL", "~/.aws/credentials", "~/.netrc", "~/.ssh/id_rsa"].map((d) => <Badge key={d} variant="secondary">{d}</Badge>)}
      </CardContent>
    </Card>
  );
}
