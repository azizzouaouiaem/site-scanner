import type { ScanReport } from "@/lib/types";
export function brandDomain(url: string) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "unknown";
  }
}
export function compactReports(reports: ScanReport[] | null) {
  return (reports ?? []).map((r) => ({
    category: r.scanType,
    score: r.score,
    version: String(r.methodologyVersion ?? "legacy"),
    findings: r.totalIssues,
  }));
}
export type Snapshot = {
  id: string;
  url: string;
  date: string;
  scores: ReturnType<typeof compactReports>;
  error: boolean;
};
export type WorkspaceOrder = {
  id: string;
  kind: string;
  url: string;
  status: string;
  created_at: string;
};
export type WorkspaceData = {
  names: Record<string, string>;
  orders: WorkspaceOrder[];
  snapshots: Snapshot[];
  sites: { id: string; url: string; next_run: string }[];
  subscription: string;
  truncated: boolean;
};
export function comparableHistory(
  snapshots: Snapshot[],
  url: string,
  version: string,
  since: string,
) {
  return snapshots
    .filter(
      (s) =>
        s.url === url && !s.error && (!since || s.date.slice(0, 10) >= since),
    )
    .map((s) => ({
      ...s,
      scores: s.scores.filter((r) => r.version === version),
    }))
    .filter((s) => s.scores.length)
    .sort((a, b) => a.date.localeCompare(b.date));
}
