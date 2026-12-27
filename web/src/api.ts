// Types for everything the server sends, and one small function per API call.
// call() always sends JSON and turns any server error into a readable message.
// A network failure becomes: Cannot reach the DecoyBox API. Is the server running?
// This file only talks to its own server (/api/...); public registries are used in check/sources.ts.
// Field names match the Python side exactly (see decoybox/web.py and views.py).
import { demoApi } from "./demo";

export type Verdict = "BLOCK" | "WARN" | "ALLOW" | "INCONCLUSIVE" | "ERROR";

export type ScanSummary = {
  id: number;
  time: number;
  package: string;
  name: string | null;
  version: string | null;
  source: "pypi" | "sample" | null;
  verdict: Verdict;
  leaks: number;
  reads: number;
  requests: number;
  static_flagged: boolean;
  seconds: number | null;
  error: string | null;
};

export type NetEvent = {
  time: number;
  source_ip: string;
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string;
};

export type Leak = { decoy_id: string; decoy: string; encoding: string; time: number; destination: string };
export type Read = { decoy_id: string; decoy: string; path: string };
export type Decoy = { id: string; name: string; kind: "env" | "file"; location: string };
export type Reason = { level: "block" | "warn" | "info"; text: string };

export type Scan = {
  id: number;
  time: number;
  package: string;
  name?: string | null;
  version?: string | null;
  source?: "pypi" | "sample" | "file";
  verdict: Verdict;
  wait?: number;
  seconds?: number;
  status?: { installed: boolean; imported: boolean; errors: string };
  leaks?: Leak[];
  reads?: Read[];
  events?: NetEvent[];
  static?: { flagged: boolean; findings: { file: string; line: number; rule: string }[] };
  decoys?: Decoy[];
  reasons?: Reason[];
  error?: string;
  failed_stage?: string;
};

export type Job = {
  id: string;
  name: string;
  version: string;
  sample: boolean;
  state: "running" | "done" | "failed";
  stage: "download" | "static" | "sandbox" | "detect";
  started: number;
  finished: number | null;
  scan_id: number | null;
  verdict: Verdict | null;
  error: string | null;
};

export type Status = { sandbox: boolean; samples: string[]; demo?: boolean };

export type Overview = {
  total: number;
  verdicts: Partial<Record<Verdict, number>>;
  decoys: { name: string; kind: "env" | "file"; planted: number; opened: number; sent: number }[];
  thefts: { scan_id: number; time: number; label: string; decoys: string[]; hosts: string[] }[];
  theft_total: number;
};

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { signal: AbortSignal.timeout(20000), ...init, headers: { "Content-Type": "application/json" } });
  } catch {
    throw new Error("Cannot reach the DecoyBox API. Check that the server is running");
  }
  const body = await res.json().catch(() => undefined);
  if (!res.ok) {
    throw new Error(typeof body?.detail === "string" ? body.detail : `Request failed with HTTP ${res.status}`);
  }
  if (body === undefined || (body === null && path !== "/api/jobs/current")) {
    throw new Error("Invalid response from DecoyBox. Check the API server and try again.");
  }
  return body as T;
}

export const DEMO = import.meta.env.MODE === "demo";

const liveApi = {
  scans: () => call<ScanSummary[]>("/api/scans"),
  scan: (id: number) => call<Scan>(`/api/scans/${id}`),
  job: () => call<Job | null>("/api/jobs/current"),
  status: () => call<Status>("/api/status"),
  overview: () => call<Overview>("/api/overview"),
  start: (body: { name: string; version: string } | { sample: string }) =>
    call<Job>("/api/scans", { method: "POST", body: JSON.stringify(body) }),
};

export const api = DEMO ? demoApi : liveApi;
