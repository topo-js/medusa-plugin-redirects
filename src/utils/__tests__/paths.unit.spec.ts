import {
  handlePath,
  isRedirectStatusCode,
  normalizePath,
  normalizeTarget,
  targetKey,
} from "../paths";

describe("normalizePath", () => {
  it.each([
    ["/products/shirt", "/products/shirt"],
    ["products/shirt/", "/products/shirt"],
    ["/Products//Shirt///", "/products/shirt"],
    ["/products/shirt?utm_source=x#top", "/products/shirt"],
    ["https://shop.com/Products/Shirt/?a=1", "/products/shirt"],
    ["/productos/c%C3%A1psulas", "/productos/cápsulas"],
    ["/productos/cápsulas", "/productos/cápsulas"],
    ["/50%-off", "/50%-off"],
    ["", "/"],
    ["/", "/"],
  ])("%s -> %s", (input, expected) => {
    expect(normalizePath(input)).toBe(expected);
  });
});

describe("normalizeTarget", () => {
  it("cleans a path and keeps its case, query and hash", () => {
    expect(normalizeTarget(" New/Page//?Color=Red#Top ")).toBe(
      "/New/Page?Color=Red#Top",
    );
  });

  it("keeps an absolute URL as given", () => {
    expect(normalizeTarget(" https://Example.com/A/?b=1 ")).toBe(
      "https://Example.com/A/?b=1",
    );
  });
});

describe("targetKey", () => {
  it("is the normalized path, or null for an absolute URL", () => {
    expect(targetKey("/New/Page/?x=1")).toBe("/new/page");
    expect(targetKey("http://example.com/a")).toBeNull();
  });
});

describe("handlePath", () => {
  it("fills the template", () => {
    expect(handlePath("/products/:handle", "Shirt")).toBe("/products/shirt");
    expect(handlePath("/es/productos/:handle/", "camisa")).toBe(
      "/es/productos/camisa",
    );
  });
});

describe("isRedirectStatusCode", () => {
  it("accepts 301, 302, 307 and 308 only", () => {
    expect([301, 302, 307, 308, 303, "301"].map(isRedirectStatusCode)).toEqual([
      true,
      true,
      true,
      true,
      false,
      false,
    ]);
  });
});
