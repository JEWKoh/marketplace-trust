export const logFields = ["time", "level", "requestId", "method", "route", "status", "durationMs", "caller", "code"] as const;

export interface LogEntry {
  time: string;
  level: "info" | "warn" | "error";
  requestId: string;
  method: string;
  route: string;
  status: number;
  durationMs: number;
  caller?: string;
  code?: string;
}

/** One JSON line with the fixed fields only. Bodies, headers, queries, stacks and paths never get in (NF-OBS-03). */
export function formatLogLine(entry: LogEntry): string {
  const line: Record<string, unknown> = {};
  for (const field of logFields) {
    const value = entry[field];
    if (value !== undefined) line[field] = value;
  }
  return JSON.stringify(line);
}
