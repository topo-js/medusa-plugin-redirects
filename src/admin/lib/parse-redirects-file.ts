import {
  isAbsoluteUrl,
  isRedirectStatusCode,
  normalizePath,
} from "../../utils/paths";
import type { RedirectInput } from "./types";

// Reads the rows of a redirects file: CSV (comma or semicolon) with columns
// path, target and status_code, or Shopify's "Redirect from,Redirect to", or
// JSON, either [{ path, target, status_code }] or { "/old": "/new" }.

export type ParsedRedirects = {
  redirects: RedirectInput[];
  /** 1-based line (CSV) or entry (JSON) numbers that could not be read. */
  skipped: number[];
};

const PATH_HEADERS = ["path", "from", "source", "redirect from", "old", "url"];
const TARGET_HEADERS = ["target", "to", "destination", "redirect to", "new"];
const STATUS_HEADERS = ["status_code", "status", "code", "type"];

/** Splits CSV text into rows of cells, with quoted cells ("a, ""b""") as RFC 4180. */
export const parseCsv = (text: string, separator?: string): string[][] => {
  const body = text.replace(/^\uFEFF/, "");
  const firstLine = body.split(/\r?\n/, 1)[0] ?? "";
  const sep =
    separator ??
    ((firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0)
      ? ";"
      : ",");

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < body.length; i++) {
    const char = body[i];

    if (quoted) {
      if (char === '"' && body[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === sep) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && body[i + 1] === "\n") {
        i++;
      }

      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
};

const row = (
  path: unknown,
  target: unknown,
  status: unknown,
): RedirectInput | null => {
  const p = typeof path === "string" ? path.trim() : "";
  const t = typeof target === "string" ? target.trim() : "";
  const s = String(status ?? "").trim();
  const status_code = Number(s);

  // The same rules as the import route, so one bad row is skipped here
  // instead of failing the whole import.
  if (
    !p ||
    !t ||
    normalizePath(p) === "/" ||
    (isAbsoluteUrl(t) && !URL.canParse(t)) ||
    (s && !isRedirectStatusCode(status_code))
  ) {
    return null;
  }

  return s ? { path: p, target: t, status_code } : { path: p, target: t };
};

const fromCsv = (text: string): ParsedRedirects => {
  const rows = parseCsv(text);
  const result: ParsedRedirects = { redirects: [], skipped: [] };
  const header = (rows[0] ?? []).map((cell) => cell.trim().toLowerCase());
  const find = (names: string[]) =>
    header.findIndex((cell) => names.includes(cell));

  const columns = {
    path: find(PATH_HEADERS),
    target: find(TARGET_HEADERS),
    status: find(STATUS_HEADERS),
  };

  const hasHeader = columns.path !== -1 && columns.target !== -1;
  if (!hasHeader) {
    Object.assign(columns, { path: 0, target: 1, status: 2 });
  }

  rows.forEach((cells, index) => {
    if ((hasHeader && index === 0) || cells.every((cell) => !cell.trim())) {
      return;
    }

    const redirect = row(
      cells[columns.path],
      cells[columns.target],
      columns.status === -1 ? undefined : cells[columns.status],
    );

    if (redirect) {
      result.redirects.push(redirect);
    } else {
      result.skipped.push(index + 1);
    }
  });

  return result;
};

const fromJson = (data: unknown): ParsedRedirects => {
  const result: ParsedRedirects = { redirects: [], skipped: [] };
  const entries: [unknown, unknown, unknown][] = Array.isArray(data)
    ? data.map((item: Record<string, unknown> | null) => [
        item?.path ?? item?.from,
        item?.target ?? item?.to,
        item?.status_code,
      ])
    : data && typeof data === "object"
      ? Object.entries(data).map(([path, target]) => [path, target, undefined])
      : [];

  entries.forEach(([path, target, status], index) => {
    const redirect = row(path, target, status);
    if (redirect) {
      result.redirects.push(redirect);
    } else {
      result.skipped.push(index + 1);
    }
  });

  return result;
};

/** Throws when JSON text can't be parsed. */
export const parseRedirectsFile = (
  text: string,
  fileName = "",
): ParsedRedirects => {
  const trimmed = text.trim();

  return fileName.toLowerCase().endsWith(".json") || /^[[{]/.test(trimmed)
    ? fromJson(JSON.parse(trimmed))
    : fromCsv(text);
};
