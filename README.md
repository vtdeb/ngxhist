# ngxhist

Nginx access logs tell you a lot one line at a time and very little after an hour of traffic. This tool reads a combined-format log and buckets status codes into fixed time windows, so a burst of 502s shows up as one row instead of a scroll.

## What it does

- Parses the `combined` shape and skips lines it cannot read instead of aborting the run.
- Buckets by `minute` (default) or `hour`, using the timestamp inside the line rather than the file mtime.
- Rolls codes into 2xx/3xx/4xx/5xx classes and keeps raw per-code counts for `--json` output.
- Prints an aligned table for humans; `--top N` sets how many raw codes appear in the summary line.

## Usage

```sh
node --experimental-strip-types src/cli.ts /var/log/nginx/access.log --by minute --top 3
```

```
bucket            2xx  3xx  4xx  5xx  total
2024-05-01T10:00    12    1    3    0     16
2024-05-01T10:01     9    0    0    1     10
requests=26 4xx=3 5xx=1 error_rate=3.8%
top codes: 200:21 404:3 502:1
```

## Edge cases worth knowing

- Custom `log_format` lines are ignored; only the stock combined/common shape matches.
- Bucket keys are ISO strings sorted lexicographically, which is chronological for a single offset.
- Offsets are kept as written, so a log crossing a timezone change buckets on local clock time.
- The whole file is read into memory; rotate or stream elsewhere when the log is very large.

## Tests

```sh
node --experimental-strip-types --test tests/*.test.ts
```
