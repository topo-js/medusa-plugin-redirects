import {
  isAbsoluteUrl,
  normalizePath,
  type RedirectStatusCode,
} from "../utils/paths";

// Storefront entry: @topo-js/medusa-plugin-redirects/storefront.
// Finds the redirect for a request path from Next.js middleware (or any
// framework). Web standard fetch and URL only, no Medusa or Next.js imports,
// so it runs on the Edge runtime too.

export {
  DEFAULT_STATUS_CODE,
  isAbsoluteUrl,
  normalizePath,
  normalizeTarget,
  REDIRECT_STATUS_CODES,
  type RedirectStatusCode,
} from "../utils/paths";

export type StoreRedirect = {
  path: string;
  target: string;
  status_code: RedirectStatusCode;
};

export type RedirectResolverOptions = {
  /** The Medusa backend URL, e.g. process.env.MEDUSA_BACKEND_URL. */
  backendUrl: string;
  /** A publishable API key, for the /store routes. */
  publishableKey: string;
  /**
   * `all` (default) loads every redirect into memory and matches locally: one
   * request per `ttl`, fine up to tens of thousands of redirects. `lookup` asks
   * the backend for each new path and caches the answer.
   */
  mode?: "all" | "lookup";
  /** Milliseconds a loaded list or answer stays fresh. Default: 60000. */
  ttl?: number;
  /** Milliseconds to wait for the backend. Default: 3000. */
  timeoutMs?: number;
  /** Paths to never look up. Default: Next.js internals, /api and files. */
  skip?: (path: string) => boolean;
  /** Paths the `lookup` mode keeps in memory. Default: 5000. */
  maxCacheEntries?: number;
  /** A custom fetch (tests, instrumentation). */
  fetch?: typeof fetch;
  /** Called when the backend can't be reached; the request goes on unredirected. */
  onError?: (error: unknown) => void;
};

export type RedirectResolver = {
  /** The redirect for a path, or `null`. Never throws. */
  find: (pathname: string) => Promise<StoreRedirect | null>;
  /** Drops what's cached, so the next `find` asks the backend again. */
  clear: () => void;
};

const PAGE_SIZE = 1000;

// Next.js internals, API routes and anything that looks like a file.
const defaultSkip = (path: string) =>
  /^\/(_next|api)(\/|$)/.test(path) || /\.[a-z0-9]{1,8}$/i.test(path);

type ListResponse = { redirects: StoreRedirect[]; count: number };

/** Finds redirects for request paths, with a cache; see `RedirectResolverOptions`. */
export function createRedirectResolver(
  options: RedirectResolverOptions,
): RedirectResolver {
  const {
    mode = "all",
    ttl = 60_000,
    timeoutMs = 3_000,
    skip = defaultSkip,
    maxCacheEntries = 5_000,
    onError = (error) =>
      console.warn("[redirects] Could not load redirects:", error),
  } = options;

  const doFetch = options.fetch ?? fetch;

  const request = async (query: Record<string, string>) => {
    const url = new URL("/store/redirects", options.backendUrl);
    url.search = new URLSearchParams({
      fields: "path,target,status_code",
      ...query,
    }).toString();

    const response = await doFetch(url, {
      headers: { "x-publishable-api-key": options.publishableKey },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      // A plain Error: the storefront entry imports nothing from Medusa.
      // eslint-disable-next-line @medusajs/use-medusa-error-not-generic-error
      throw new Error(`${url.pathname} answered ${response.status}`);
    }

    return (await response.json()) as ListResponse;
  };

  // mode "all"
  let all: Map<string, StoreRedirect> | undefined;
  let loadedAt = 0;
  let loading: Promise<void> | undefined;

  const loadAll = () => {
    loading ??= (async () => {
      try {
        const map = new Map<string, StoreRedirect>();
        for (let offset = 0; ; offset += PAGE_SIZE) {
          const { redirects, count } = await request({
            limit: String(PAGE_SIZE),
            offset: String(offset),
            order: "path",
          });

          redirects.forEach((r) => map.set(r.path, r));
          if (!redirects.length || offset + PAGE_SIZE >= count) {
            break;
          }
        }

        all = map;
      } catch (error) {
        onError(error);
      } finally {
        // Also after an error: wait a full ttl before trying again.
        loadedAt = Date.now();
        loading = undefined;
      }
    })();

    return loading;
  };

  // mode "lookup"
  const cache = new Map<
    string,
    { at: number; redirect: StoreRedirect | null }
  >();

  const lookup = async (path: string) => {
    const hit = cache.get(path);
    if (hit && Date.now() - hit.at < ttl) {
      return hit.redirect;
    }

    try {
      const { redirects } = await request({ path, limit: "1" });
      const redirect = redirects[0] ?? null;
      cache.delete(path);
      cache.set(path, { at: Date.now(), redirect });
      if (cache.size > maxCacheEntries) {
        cache.delete(cache.keys().next().value!);
      }

      return redirect;
    } catch (error) {
      onError(error);

      return hit?.redirect ?? null;
    }
  };

  return {
    find: async (pathname) => {
      const path = normalizePath(pathname);
      if (path === "/" || skip(path)) {
        return null;
      }

      if (mode === "lookup") {
        return lookup(path);
      }

      if (!all) {
        await loadAll();
      } else if (Date.now() - loadedAt >= ttl) {
        // Serve the current list while a fresh one loads.
        void loadAll();
      }

      return all?.get(path) ?? null;
    },
    clear: () => {
      all = undefined;
      loadedAt = 0;
      cache.clear();
    },
  };
}

export type RedirectUrlOptions = {
  /**
   * Prepended to path targets, e.g. the country code the request came with
   * ("/dk") when redirect paths are stored without it.
   */
  prefix?: string;
};

/**
 * The absolute URL to redirect a request to. A path target resolves against the
 * request's origin; the request's query string (utm_*, gclid...) is kept, and
 * the target's own parameters win.
 */
export function redirectUrl(
  requestUrl: string | URL,
  redirect: Pick<StoreRedirect, "target">,
  { prefix = "" }: RedirectUrlOptions = {},
): URL {
  const from = new URL(requestUrl);
  const target = isAbsoluteUrl(redirect.target)
    ? redirect.target
    : `${prefix.replace(/\/+$/, "")}${redirect.target}`;

  const url = new URL(target, from.origin);

  from.searchParams.forEach((value, key) => {
    if (!url.searchParams.has(key)) {
      url.searchParams.append(key, value);
    }
  });

  return url;
}
