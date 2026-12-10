import { parseCsv, parseRedirectsFile } from "../parse-redirects-file";

describe("parseCsv", () => {
  it("reads quoted cells, escaped quotes and CRLF", () => {
    expect(parseCsv('a,"b, ""c"""\r\nd,e\r\n')).toEqual([
      ["a", 'b, "c"'],
      ["d", "e"],
    ]);
  });

  it("detects a semicolon separator", () => {
    expect(parseCsv("a;b,c;f\nd;e")).toEqual([
      ["a", "b,c", "f"],
      ["d", "e"],
    ]);
  });
});

describe("parseRedirectsFile", () => {
  it("reads a CSV with the plugin's headers", () => {
    expect(
      parseRedirectsFile(
        "status_code,path,target\n302,/old,/new\n,/a,https://x.com/b\n",
      ),
    ).toEqual({
      redirects: [
        { path: "/old", target: "/new", status_code: 302 },
        { path: "/a", target: "https://x.com/b" },
      ],
      skipped: [],
    });
  });

  it("reads Shopify's export and skips incomplete rows", () => {
    expect(
      parseRedirectsFile(
        "Redirect from,Redirect to\n/old,/new\n/missing,\n\n/x,/y",
      ),
    ).toEqual({
      redirects: [
        { path: "/old", target: "/new" },
        { path: "/x", target: "/y" },
      ],
      skipped: [3],
    });
  });

  it("reads a CSV without headers as path, target, status code", () => {
    expect(parseRedirectsFile("/old;/new;301").redirects).toEqual([
      { path: "/old", target: "/new", status_code: 301 },
    ]);
  });

  it("reads a JSON map and a JSON list", () => {
    expect(
      parseRedirectsFile('{ "old/path": "/products/x", "bad": 1 }', "r.json"),
    ).toEqual({
      redirects: [{ path: "old/path", target: "/products/x" }],
      skipped: [2],
    });

    expect(
      parseRedirectsFile('[{ "from": "/a", "to": "/b", "status_code": 308 }]')
        .redirects,
    ).toEqual([{ path: "/a", target: "/b", status_code: 308 }]);
  });

  it("skips rows the import route would reject", () => {
    expect(
      parseRedirectsFile(
        "path,target,status_code\n/,/new,\n/a,/b,404\n/c,https://,\n/brands/foo,/brands/bar,302",
      ),
    ).toEqual({
      redirects: [
        { path: "/brands/foo", target: "/brands/bar", status_code: 302 },
      ],
      skipped: [2, 3, 4],
    });
  });

  it("throws on invalid JSON", () => {
    expect(() => parseRedirectsFile("{ nope", "r.json")).toThrow();
  });
});
