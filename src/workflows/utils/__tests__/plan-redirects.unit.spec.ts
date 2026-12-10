import { planRedirects, type RedirectRecord } from "../plan-redirects";

const record = (
  id: string,
  path: string,
  target: string,
  status_code = 301,
): RedirectRecord => ({ id, path, target, status_code });

describe("planRedirects", () => {
  it("creates a redirect with a normalized path and target", () => {
    expect(
      planRedirects(
        [],
        [
          {
            action: "create",
            path: "https://shop.com/Old-Page/?utm=1",
            target: "new-page/",
            status_code: 302,
          },
        ],
      ),
    ).toEqual({
      create: [{ path: "/old-page", target: "/new-page", status_code: 302 }],
      update: [],
      delete: [],
      paths: ["/old-page"],
    });
  });

  it("defaults to 301 and keeps absolute targets as given", () => {
    const changes = planRedirects(
      [],
      [{ action: "create", path: "/a", target: "https://example.com/X?y=1" }],
    );

    expect(changes.create).toEqual([
      { path: "/a", target: "https://example.com/X?y=1", status_code: 301 },
    ]);
  });

  it("rejects a duplicate path on create and replaces it on upsert", () => {
    const existing = [record("r1", "/a", "/b")];

    expect(() =>
      planRedirects(existing, [
        { action: "create", path: "/A/", target: "/c" },
      ]),
    ).toThrow("A redirect from /a already exists");

    expect(
      planRedirects(existing, [{ action: "upsert", path: "/a", target: "/c" }]),
    ).toMatchObject({
      create: [],
      update: [record("r1", "/a", "/c")],
      delete: [],
    });
  });

  it("rejects a redirect to itself", () => {
    expect(() =>
      planRedirects([], [{ action: "create", path: "/a", target: "/A/?x=1" }]),
    ).toThrow("loop");
  });

  it("follows a redirected target to its final target (no chains)", () => {
    const changes = planRedirects(
      [record("r1", "/b", "/c"), record("r2", "/c", "/d?x=1")],
      [{ action: "create", path: "/a", target: "/b" }],
    );

    expect(changes.create).toEqual([
      { path: "/a", target: "/d?x=1", status_code: 301 },
    ]);
    expect(changes.update).toEqual([]);
  });

  it("repoints redirects that land on the new path", () => {
    const changes = planRedirects(
      [record("r1", "/x", "/a", 302), record("r2", "/y", "/a?ref=1")],
      [{ action: "create", path: "/a", target: "/b" }],
    );

    expect(changes.create).toEqual([
      { path: "/a", target: "/b", status_code: 301 },
    ]);
    expect(changes.update).toEqual([
      record("r1", "/x", "/b", 302),
      record("r2", "/y", "/b"),
    ]);
  });

  it("rejects a chain that comes back (loop)", () => {
    expect(() =>
      planRedirects(
        [record("r1", "/b", "/c"), record("r2", "/c", "/a")],
        [{ action: "create", path: "/a", target: "/b" }],
      ),
    ).toThrow("loop");
  });

  it("handles chains inside one batch", () => {
    const changes = planRedirects(
      [],
      [
        { action: "create", path: "/a", target: "/b" },
        { action: "create", path: "/b", target: "/c" },
        { action: "create", path: "/c", target: "/d" },
      ],
    );

    expect(changes.create).toEqual([
      { path: "/a", target: "/d", status_code: 301 },
      { path: "/b", target: "/d", status_code: 301 },
      { path: "/c", target: "/d", status_code: 301 },
    ]);
  });

  describe("rename (handle change)", () => {
    it("redirects the old path and repoints older redirects", () => {
      const changes = planRedirects(
        [record("r1", "/products/first", "/products/old")],
        [
          {
            action: "rename",
            path: "/products/old",
            target: "/products/new",
          },
        ],
      );

      expect(changes.create).toEqual([
        { path: "/products/old", target: "/products/new", status_code: 301 },
      ]);
      expect(changes.update).toEqual([
        record("r1", "/products/first", "/products/new"),
      ]);
    });

    it("drops the redirect away from a handle that comes back", () => {
      // a -> b, then the handle goes back from b to a.
      const changes = planRedirects(
        [record("r1", "/products/a", "/products/b")],
        [{ action: "rename", path: "/products/b", target: "/products/a" }],
      );

      expect(changes).toEqual({
        create: [
          { path: "/products/b", target: "/products/a", status_code: 301 },
        ],
        update: [],
        delete: ["r1"],
        paths: ["/products/b"],
      });
    });

    it("replaces an existing redirect from the old path", () => {
      const changes = planRedirects(
        [record("r1", "/products/old", "/somewhere")],
        [
          {
            action: "rename",
            path: "/products/old",
            target: "/products/new",
            status_code: 308,
          },
        ],
      );

      expect(changes.update).toEqual([
        record("r1", "/products/old", "/products/new", 308),
      ]);
    });

    it("is a no-op when the handle did not change", () => {
      expect(
        planRedirects(
          [],
          [{ action: "rename", path: "/products/a", target: "/products/a" }],
        ),
      ).toEqual({ create: [], update: [], delete: [], paths: [] });
    });

    it("is idempotent", () => {
      expect(
        planRedirects(
          [record("r1", "/products/old", "/products/new")],
          [
            {
              action: "rename",
              path: "/products/old",
              target: "/products/new",
            },
          ],
        ),
      ).toEqual({
        create: [],
        update: [],
        delete: [],
        paths: ["/products/old"],
      });
    });
  });

  it("drops the redirect away from a path that is live again", () => {
    expect(
      planRedirects(
        [record("r1", "/products/a", "/products/b")],
        [{ action: "live", path: "/Products/A/" }],
      ).delete,
    ).toEqual(["r1"]);
  });

  describe("update", () => {
    it("changes the target and follows chains", () => {
      const changes = planRedirects(
        [record("r1", "/a", "/b"), record("r2", "/c", "/d")],
        [{ action: "update", id: "r1", target: "/c" }],
      );

      expect(changes.update).toEqual([record("r1", "/a", "/d")]);
    });

    it("moves the path and rejects one another redirect has", () => {
      const existing = [record("r1", "/a", "/b"), record("r2", "/c", "/d")];

      expect(
        planRedirects(existing, [
          { action: "update", id: "r1", path: "/e", status_code: 302 },
        ]).update,
      ).toEqual([record("r1", "/e", "/b", 302)]);

      expect(() =>
        planRedirects(existing, [{ action: "update", id: "r1", path: "/c" }]),
      ).toThrow("already exists");
    });

    it("fails for an unknown id", () => {
      expect(() =>
        planRedirects([], [{ action: "update", id: "nope", target: "/x" }]),
      ).toThrow("was not found");
    });
  });

  it("deletes by id", () => {
    expect(
      planRedirects(
        [record("r1", "/a", "/b")],
        [{ action: "delete", id: "r1" }],
      ).delete,
    ).toEqual(["r1"]);
  });
});
