export type Granularity = "minute" | "hour";

export interface LogEntry {
  key: string;
  status: number;
}

const LINE = /^(\S+) \S+ \S+ \[([^\]]+)\] "([^"]*)" (\d{3}) (\d+|-)/;

const MONTHS: Record<string, string> = {
  Jan: "01",
  Feb: "02",
  Mar: "03",
  Apr: "04",
  May: "05",
  Jun: "06",
  Jul: "07",
  Aug: "08",
  Sep: "09",
  Oct: "10",
  Nov: "11",
  Dec: "12",
};

// nginx writes dd/Mon/yyyy:HH:MM:SS into the bracketed field.
export function parseTimestamp(raw: string, by: Granularity): string | null {
  const parts = raw.split(":");
  if (parts.length < 3) return null;
  const [datePart, hour, minute] = parts;
  const dateBits = datePart.split("/");
  if (dateBits.length !== 3) return null;
  const [day, monthName, year] = dateBits;
  const month = MONTHS[monthName];
  if (month === undefined) return null;
  if (!/^\d{2}$/.test(day) || !/^\d{4}$/.test(year)) return null;
  if (!/^\d{2}$/.test(hour) || !/^\d{2}$/.test(minute)) return null;
  const prefix = `${year}-${month}-${day}T${hour}`;
  return by === "hour" ? prefix : `${prefix}:${minute}`;
}

export function parseLine(line: string, by: Granularity): LogEntry | null {
  const match = LINE.exec(line.trim());
  if (match === null) return null;
  const key = parseTimestamp(match[2], by);
  if (key === null) return null;
  const status = Number(match[4]);
  if (!Number.isInteger(status) || status < 100 || status > 599) return null;
  return { key, status };
}

export function parseLog(text: string, by: Granularity): LogEntry[] {
  const entries: LogEntry[] = [];
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue;
    const entry = parseLine(line, by);
    if (entry !== null) entries.push(entry);
  }
  return entries;
}
