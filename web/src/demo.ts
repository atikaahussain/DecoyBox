// Demo mode: the read-only build for public hosting (npm run build:demo, used by Vercel).
// It serves real scan results exported from a local run (web/src/demo.json) instead of the API.
// Scanning is switched off, because the sandbox needs Docker on the machine running it.
// The data loads lazily, and the live build drops this code entirely.
// Refresh the data with: python scripts/export_demo.py
import type { Job, Overview, Scan, ScanSummary, Status } from "./api";

type Data = { scans: ScanSummary[]; reports: Record<string, Scan>; overview: Overview };
let data: Promise<Data> | null = null;
const load = () => (data ??= import("./demo.json").then((m) => m.default as unknown as Data));

export const demoApi = {
  scans: async () => (await load()).scans,
  scan: async (id: number) => {
    const report = (await load()).reports[id];
    if (!report) throw new Error("Scan not found");
    return report;
  },
  job: async (): Promise<Job | null> => null,
  status: async (): Promise<Status> => ({ sandbox: false, samples: [], demo: true }),
  overview: async () => (await load()).overview,
  start: async (_body: unknown): Promise<Job> => {
    throw new Error("This is a read-only demo. Run DecoyBox locally to scan packages");
  },
};
