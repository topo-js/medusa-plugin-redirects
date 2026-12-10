// Path rules shared by the backend, the admin and the storefront helper.
// No Medusa imports: the storefront helper bundles this file.

export const REDIRECT_STATUS_CODES = [301, 302, 307, 308] as const;

export type RedirectStatusCode = (typeof REDIRECT_STATUS_CODES)[number];

export const DEFAULT_STATUS_CODE: RedirectStatusCode = 301;

/** How many redirects a chain may hop before it counts as a loop. */
export const MAX_REDIRECT_HOPS = 10;

const ABSOLUTE_URL = /^https?:\/\//i;

export const isRedirectStatusCode = (
  value: unknown,
): value is RedirectStatusCode =>
  REDIRECT_STATUS_CODES.includes(value as RedirectStatusCode);

/** `https://…` or `http://…`: a target outside the storefront's own paths. */
export const isAbsoluteUrl = (value: string) => ABSOLUTE_URL.test(value.trim());

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    // A stray "%" ("/50%-off"): keep the text as it is.
    return value;
  }
};

/** Splits "/a?b=1#c" into "/a" and "?b=1#c". */
const splitSuffix = (value: string) => {
  const index = value.search(/[?#]/);

  return index === -1
    ? [value, ""]
    : [value.slice(0, index), value.slice(index)];
};

/**
 * One spelling per path: leading slash, no repeated or trailing slashes,
 * percent-encoding decoded ("/c%C3%A1psulas" -> "/cápsulas"), Unicode NFC.
 */
const cleanPath = (path: string) => {
  const clean = decode(path.trim())
    .normalize("NFC")
    .replace(/\/{2,}/g, "/")
    .replace(/\/+$/, "");

  return clean.startsWith("/") ? clean || "/" : `/${clean}`;
};

/**
 * The key a redirect's `path` is stored and looked up by: the path only (an
 * absolute URL loses its origin, the query and the hash are dropped), cleaned
 * and lowercase. "/Products/Shirt/?utm_source=x" -> "/products/shirt".
 */
export const normalizePath = (value: string): string => {
  let path = value.trim();

  if (isAbsoluteUrl(path)) {
    try {
      path = new URL(path).pathname;
    } catch {
      // Not a valid URL after all: clean it as a path.
    }
  }

  return cleanPath(splitSuffix(path)[0]).toLowerCase();
};

/**
 * A redirect's `target` as stored: an absolute URL as given, or a path cleaned
 * like `normalizePath` but keeping its case, query and hash.
 * "products/shirt/?color=red" -> "/products/shirt?color=red".
 */
export const normalizeTarget = (value: string): string => {
  const target = value.trim();

  if (isAbsoluteUrl(target)) {
    return target;
  }

  const [path, suffix] = splitSuffix(target);

  return `${cleanPath(path)}${suffix}`;
};

/**
 * The `path` key a target lands on, to find chains and loops; `null` for an
 * absolute URL, which may be another site.
 */
export const targetKey = (target: string): string | null =>
  isAbsoluteUrl(target) ? null : normalizePath(target);

/** Fills a path template: ("/products/:handle", "shirt") -> "/products/shirt". */
export const handlePath = (template: string, handle: string) =>
  normalizePath(template.replace(":handle", handle));
