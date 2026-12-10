import { createRedirectResolver, redirectUrl, type StoreRedirect } from "..";

const redirects: StoreRedirect[] = [
  { path: "/old", target: "/new", status_code: 301 },
  {
    path: "/productos/cápsulas",
    target: "/productos/capsulas",
    status_code: 301,
  },
  { path: "/away", target: "https://example.com/x?a=1", status_code: 302 },
];

const backend = (list = redirects) => {
  const calls: URL[] = [];
  const fetch = jest.fn(async (input: URL | RequestInfo) => {
    const url = new URL(String(input));
    calls.push(url);
    const path = url.searchParams.get("path");
    const found = path ? list.filter((r) => r.path === path) : list;

    return new Response(
      JSON.stringify({ redirects: found, count: found.length }),
      { headers: { "content-type": "application/json" } },
    );
  });

  return { fetch: fetch as unknown as typeof globalThis.fetch, calls };
};

describe("createRedirectResolver", () => {
  it("loads every redirect once and matches normalized paths", async () => {
    const { fetch, calls } = backend();
    const resolver = createRedirectResolver({
      backendUrl: "http://medusa:9000",
      publishableKey: "pk_123",
      fetch,
    });

    expect(await resolver.find("/Old/?utm_source=x")).toEqual(redirects[0]);
    expect(await resolver.find("/productos/c%C3%A1psulas")).toEqual(
      redirects[1],
    );
    expect(await resolver.find("/missing")).toBeNull();
    expect(calls).toHaveLength(1);
    expect(calls[0].pathname).toBe("/store/redirects");
    expect(calls[0].searchParams.get("limit")).toBe("1000");
    expect((fetch as unknown as jest.Mock).mock.calls[0][1].headers).toEqual({
      "x-publishable-api-key": "pk_123",
    });
  });

  it("skips the home page, Next.js internals, API routes and files", async () => {
    const { fetch, calls } = backend();
    const resolver = createRedirectResolver({
      backendUrl: "http://medusa:9000",
      publishableKey: "pk",
      fetch,
    });

    for (const path of [
      "/",
      "/_next/static/x.js",
      "/api/revalidate",
      "/logo.png",
    ]) {
      expect(await resolver.find(path)).toBeNull();
    }
    expect(calls).toHaveLength(0);
  });

  it("asks per path and caches answers in lookup mode", async () => {
    const { fetch, calls } = backend();
    const resolver = createRedirectResolver({
      backendUrl: "http://medusa:9000",
      publishableKey: "pk",
      mode: "lookup",
      fetch,
    });

    expect(await resolver.find("/old")).toEqual(redirects[0]);
    expect(await resolver.find("/old/")).toEqual(redirects[0]);
    expect(await resolver.find("/missing")).toBeNull();
    expect(await resolver.find("/missing")).toBeNull();
    expect(calls.map((url) => url.searchParams.get("path"))).toEqual([
      "/old",
      "/missing",
    ]);
  });

  it("never throws when the backend fails", async () => {
    const onError = jest.fn();
    const resolver = createRedirectResolver({
      backendUrl: "http://medusa:9000",
      publishableKey: "pk",
      fetch: (async () => new Response("no", { status: 500 })) as typeof fetch,
      onError,
    });

    expect(await resolver.find("/old")).toBeNull();
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

describe("redirectUrl", () => {
  it("resolves a path against the request and keeps its query", () => {
    expect(
      redirectUrl("https://shop.com/old?utm_source=a", { target: "/new" }).href,
    ).toBe("https://shop.com/new?utm_source=a");
  });

  it("lets the target's parameters win and adds a prefix", () => {
    expect(
      redirectUrl(
        "https://shop.com/dk/old?a=2&b=3",
        { target: "/new?a=1" },
        { prefix: "/dk/" },
      ).href,
    ).toBe("https://shop.com/dk/new?a=1&b=3");
  });

  it("keeps absolute targets on their own origin, without the prefix", () => {
    expect(
      redirectUrl(
        "https://shop.com/away",
        { target: "https://example.com/x" },
        { prefix: "/dk" },
      ).href,
    ).toBe("https://example.com/x");
  });
});
