import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { parseLog, type Granularity } from "./logparse.ts";
import { Histogram } from "./histogram.ts";

export interface CliOptions {
  file: string;
  by: Granularity;
  top: number;
  json: boolean;
}

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { file: "", by: "minute", top: 5, json: false };
  const positional: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--by") {
      const value = argv[index + 1];
      if (value !== "minute" && value !== "hour") {
        throw new Error("--by expects minute or hour");
      }
      options.by = value;
      index += 1;
    } else if (arg === "--top") {
      const value = Number(argv[index + 1]);
      if (!Number.isInteger(value) || value < 1) {
        throw new Error("--top expects a positive integer");
      }
      options.top = value;
      index += 1;
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg.startsWith("-")) {
      throw new Error(`unknown flag: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  if (positional.length !== 1) {
    throw new Error("expected exactly one log file");
  }
  options.file = positional[0];
  return options;
}

export function main(argv: string[]): number {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(`ngxhist: ${(error as Error).message}`);
    return 2;
  }
  let text: string;
  try {
    text = readFileSync(options.file, "utf8");
  } catch {
    console.error(`ngxhist: cannot read ${options.file}`);
    return 2;
  }
  const entries = parseLog(text, options.by);
  if (entries.length === 0) {
    console.error("ngxhist: no parsable access log lines");
    return 1;
  }
  const hist = new Histogram();
  hist.addAll(entries);
  if (options.json) {
    const payload = {
      by: options.by,
      buckets: hist.sorted(),
      totals: hist.totals(),
      errorRate: hist.errorRate(),
      topCodes: hist.topCodes(options.top),
    };
    console.log(JSON.stringify(payload, null, 2));
    return 0;
  }
  console.log(hist.render());
  const totals = hist.totals();
  const rate = (hist.errorRate() * 100).toFixed(1);
  console.log(`requests=${totals.requests} 4xx=${totals.clientErrors} 5xx=${totals.serverErrors} error_rate=${rate}%`);
  const top = hist
    .topCodes(options.top)
    .map((item) => `${item.code}:${item.count}`)
    .join(" ");
  console.log(`top codes: ${top}`);
  return 0;
}

const entry = process.argv[1];
if (entry !== undefined && resolve(entry) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
