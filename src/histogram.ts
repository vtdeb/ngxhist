import type { LogEntry } from "./logparse.ts";

export type StatusClass = "2xx" | "3xx" | "4xx" | "5xx" | "other";

export interface Bucket {
  key: string;
  total: number;
  classes: Record<StatusClass, number>;
  codes: Record<string, number>;
}

export interface Totals {
  requests: number;
  clientErrors: number;
  serverErrors: number;
}

export interface CodeCount {
  code: string;
  count: number;
}

export function classify(status: number): StatusClass {
  if (status >= 200 && status < 300) return "2xx";
  if (status >= 300 && status < 400) return "3xx";
  if (status >= 400 && status < 500) return "4xx";
  if (status >= 500 && status < 600) return "5xx";
  return "other";
}

function emptyBucket(key: string): Bucket {
  const classes: Record<StatusClass, number> = {
    "2xx": 0,
    "3xx": 0,
    "4xx": 0,
    "5xx": 0,
    other: 0,
  };
  return { key, total: 0, classes, codes: {} };
}

export class Histogram {
  private buckets: Map<string, Bucket> = new Map();

  add(entry: LogEntry): void {
    let bucket = this.buckets.get(entry.key);
    if (bucket === undefined) {
      bucket = emptyBucket(entry.key);
      this.buckets.set(entry.key, bucket);
    }
    bucket.total += 1;
    bucket.classes[classify(entry.status)] += 1;
    const code = String(entry.status);
    bucket.codes[code] = (bucket.codes[code] ?? 0) + 1;
  }

  addAll(entries: LogEntry[]): void {
    for (const entry of entries) this.add(entry);
  }

  size(): number {
    return this.buckets.size;
  }

  sorted(): Bucket[] {
    return [...this.buckets.values()].sort((a, b) => {
      if (a.key < b.key) return -1;
      if (a.key > b.key) return 1;
      return 0;
    });
  }

  totals(): Totals {
    const totals: Totals = { requests: 0, clientErrors: 0, serverErrors: 0 };
    for (const bucket of this.buckets.values()) {
      totals.requests += bucket.total;
      totals.clientErrors += bucket.classes["4xx"];
      totals.serverErrors += bucket.classes["5xx"];
    }
    return totals;
  }

  errorRate(): number {
    const totals = this.totals();
    if (totals.requests === 0) return 0;
    return totals.serverErrors / totals.requests;
  }

  topCodes(limit: number): CodeCount[] {
    const merged: Record<string, number> = {};
    for (const bucket of this.buckets.values()) {
      for (const [code, count] of Object.entries(bucket.codes)) {
        merged[code] = (merged[code] ?? 0) + count;
      }
    }
    return Object.entries(merged)
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
      .slice(0, limit);
  }

  render(): string {
    const lines: string[] = [];
    const header = ["bucket".padEnd(18), "2xx".padStart(5), "3xx".padStart(5), "4xx".padStart(5), "5xx".padStart(5), "total".padStart(7)];
    lines.push(header.join(""));
    for (const bucket of this.sorted()) {
      const row = [
        bucket.key.padEnd(18),
        String(bucket.classes["2xx"]).padStart(5),
        String(bucket.classes["3xx"]).padStart(5),
        String(bucket.classes["4xx"]).padStart(5),
        String(bucket.classes["5xx"]).padStart(5),
        String(bucket.total).padStart(7),
      ];
      lines.push(row.join(""));
    }
    return lines.join("\n");
  }
}
