import test from "node:test";
import assert from "node:assert/strict";

import { parseLine, parseLog, parseTimestamp } from "../src/logparse.ts";
import { Histogram, classify } from "../src/histogram.ts";
import { parseArgs } from "../src/cli.ts";

const OK = '10.0.0.5 - - [01/May/2024:10:00:12 +0000] "GET /health HTTP/1.1" 200 2 "-" "curl/8.0"';
const MISS = '10.0.0.5 - - [01/May/2024:10:00:40 +0000] "GET /missing HTTP/1.1" 404 12 "-" "curl/8.0"';
const ERR = '10.0.0.7 - - [01/May/2024:10:01:03 +0000] "POST /submit HTTP/1.1" 502 87 "-" "curl/8.0"';

test("timestamp keeps minute precision", () => {
  assert.equal(parseTimestamp("01/May/2024:10:00:12 +0000", "minute"), "2024-05-01T10:00");
  assert.equal(parseTimestamp("01/May/2024:10:00:12 +0000", "hour"), "2024-05-01T10");
});

test("timestamp rejects unknown months", () => {
  assert.equal(parseTimestamp("01/Foo/2024:10:00:12 +0000", "minute"), null);
});

test("combined lines parse into key and status", () => {
  assert.deepEqual(parseLine(OK, "minute"), { key: "2024-05-01T10:00", status: 200 });
});

test("malformed lines are skipped", () => {
  assert.equal(parseLine("not a log line", "minute"), null);
  assert.equal(parseLog(`${OK}\n\nnot a log line\n${MISS}`, "minute").length, 2);
});

test("status classes cover each range", () => {
  assert.equal(classify(204), "2xx");
  assert.equal(classify(301), "3xx");
  assert.equal(classify(404), "4xx");
  assert.equal(classify(503), "5xx");
  assert.equal(classify(101), "other");
});

test("histogram groups by bucket", () => {
  const hist = new Histogram();
  hist.addAll(parseLog([OK, MISS, ERR].join("\n"), "minute"));
  const buckets = hist.sorted();
  assert.equal(buckets.length, 2);
  assert.equal(buckets[0].key, "2024-05-01T10:00");
  assert.equal(buckets[0].total, 2);
  assert.equal(buckets[0].classes["4xx"], 1);
  assert.equal(buckets[1].classes["5xx"], 1);
});

test("totals and error rate count server errors", () => {
  const hist = new Histogram();
  hist.addAll(parseLog([OK, MISS, ERR].join("\n"), "minute"));
  const totals = hist.totals();
  assert.equal(totals.requests, 3);
  assert.equal(totals.clientErrors, 1);
  assert.equal(totals.serverErrors, 1);
  assert.ok(Math.abs(hist.errorRate() - 1 / 3) < 1e-9);
});

test("render includes header and bucket rows", () => {
  const hist = new Histogram();
  hist.addAll(parseLog(OK, "hour"));
  const table = hist.render();
  assert.match(table, /^bucket/);
  assert.match(table, /2024-05-01T10/);
});

test("cli defaults to minute buckets", () => {
  const options = parseArgs(["access.log"]);
  assert.equal(options.by, "minute");
  assert.equal(options.top, 5);
  assert.equal(options.json, false);
});

test("cli rejects unknown flags", () => {
  assert.throws(() => parseArgs(["--nope", "access.log"]), /unknown flag/);
});
