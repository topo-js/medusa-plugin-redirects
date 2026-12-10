import path from "path";
import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { Modules } from "@medusajs/framework/utils";
import {
  updateCollectionsWorkflow,
  updateProductsWorkflow,
} from "@medusajs/medusa/core-flows";
// Import the workflow files directly, like a project's hooks would.
import { createRedirectsWorkflow } from "@topo-js/medusa-plugin-redirects/workflows/create-redirects";
import { updateRedirectsWorkflow } from "@topo-js/medusa-plugin-redirects/workflows/update-redirects";
import { upsertRedirectsWorkflow } from "@topo-js/medusa-plugin-redirects/workflows/upsert-redirects";
import { createHandleRedirectsWorkflow } from "@topo-js/medusa-plugin-redirects/workflows/create-handle-redirects";
import { createAdminHeaders, createStoreHeaders } from "../helpers/auth";

jest.setTimeout(120 * 1000);

type Headers = { headers: Record<string, string> };

// What a project's hooks would receive, see the plugin README.
const hookCalls: { hook: string; paths: string[]; additional_data: unknown }[] =
  [];

createRedirectsWorkflow.hooks.redirectsCreated(
  ({ redirects, additional_data }) => {
    hookCalls.push({
      hook: "redirectsCreated",
      paths: redirects.map((r) => r.path),
      additional_data,
    });
  },
);

updateRedirectsWorkflow.hooks.redirectsUpdated(
  ({ redirects, additional_data }) => {
    hookCalls.push({
      hook: "redirectsUpdated",
      paths: redirects.map((r) => r.path),
      additional_data,
    });
  },
);

upsertRedirectsWorkflow.hooks.redirectsUpserted(
  ({ redirects, additional_data }) => {
    hookCalls.push({
      hook: "redirectsUpserted",
      paths: redirects.map((r) => r.path),
      additional_data,
    });
  },
);

// Subscribers run after the request answers: poll until the check passes.
const waitFor = async <T>(
  check: () => Promise<T | undefined | null | false>,
) => {
  for (let i = 0; i < 100; i++) {
    const result = await check();
    if (result) {
      return result;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  throw new Error("Timed out waiting for the subscriber");
};

medusaIntegrationTestRunner({
  cwd: path.join(__dirname, "../app"),
  env: {},
  testSuite: ({ api, getContainer }) => {
    describe("Redirects", () => {
      let admin: Headers;
      let store: Headers;

      beforeEach(async () => {
        hookCalls.length = 0;
        admin = await createAdminHeaders(getContainer());
        store = await createStoreHeaders(getContainer());
      });

      const create = (body: Record<string, unknown>) =>
        api.post("/admin/redirects", body, admin);

      const list = async () =>
        (await api.get("/admin/redirects?order=path", admin)).data.redirects;

      describe("admin", () => {
        it("creates, reads, updates and deletes a redirect", async () => {
          const created = await create({
            path: "https://shop.com/Old-Page/?utm_source=x",
            target: "new-page/",
            additional_data: { source: "test" },
          });

          expect(created.status).toBe(201);
          expect(created.data.redirect).toMatchObject({
            id: expect.stringMatching(/^redir_/),
            path: "/old-page",
            target: "/new-page",
            status_code: 301,
          });
          expect(hookCalls).toEqual([
            {
              hook: "redirectsCreated",
              paths: ["/old-page"],
              additional_data: { source: "test" },
            },
          ]);

          const id = created.data.redirect.id;
          expect(
            (await api.get(`/admin/redirects/${id}`, admin)).data.redirect.path,
          ).toBe("/old-page");

          const updated = await api.post(
            `/admin/redirects/${id}`,
            {
              target: "https://example.com/X",
              status_code: 302,
              additional_data: { reason: "campaign" },
            },
            admin,
          );
          expect(updated.data.redirect).toMatchObject({
            path: "/old-page",
            target: "https://example.com/X",
            status_code: 302,
          });
          expect(hookCalls[1]).toEqual({
            hook: "redirectsUpdated",
            paths: ["/old-page"],
            additional_data: { reason: "campaign" },
          });

          const search = await api.get("/admin/redirects?q=old-page", admin);
          expect(search.data.count).toBe(1);

          const deleted = await api.delete(`/admin/redirects/${id}`, admin);
          expect(deleted.data).toEqual({
            id,
            object: "redirect",
            deleted: true,
          });
          expect(await list()).toEqual([]);
        });

        it("rejects duplicates, loops, the home page and bad status codes", async () => {
          await create({ path: "/a", target: "/b" });

          const duplicate = await create({ path: "/A/", target: "/c" }).catch(
            (e) => e.response,
          );
          expect(duplicate.status).toBe(422);

          const loop = await create({ path: "/b", target: "/a" }).catch(
            (e) => e.response,
          );
          expect(loop.status).toBe(400);
          expect(loop.data.message).toContain("loop");

          for (const body of [
            { path: "/", target: "/x" },
            { path: "/x", target: "/y", status_code: 303 },
            { path: "/x", target: "https://" },
          ]) {
            const bad = await create(body).catch((e) => e.response);
            expect(bad.status).toBe(400);
          }
        });

        it("flattens chains in both directions", async () => {
          await create({ path: "/b", target: "/c" });
          // a -> b becomes a -> c.
          await create({ path: "/a", target: "/b" });
          // c -> d repoints a and b to d.
          await create({ path: "/c", target: "/d", status_code: 302 });

          expect(
            (await list()).map(({ path, target, status_code }) => ({
              path,
              target,
              status_code,
            })),
          ).toEqual([
            { path: "/a", target: "/d", status_code: 301 },
            { path: "/b", target: "/d", status_code: 301 },
            { path: "/c", target: "/d", status_code: 302 },
          ]);
        });

        it("imports rows, replacing existing paths", async () => {
          await create({ path: "/old", target: "/somewhere" });

          const imported = await api.post(
            "/admin/redirects/import",
            {
              redirects: [
                { path: "/old", target: "/new" },
                { path: "/older", target: "/old", status_code: 308 },
              ],
              additional_data: { file: "shopify.csv" },
            },
            admin,
          );

          expect(imported.data.count).toBe(2);
          expect(hookCalls.at(-1)).toEqual({
            hook: "redirectsUpserted",
            paths: ["/old", "/older"],
            additional_data: { file: "shopify.csv" },
          });
          expect(
            (await list()).map(({ path, target }) => [path, target]),
          ).toEqual([
            ["/old", "/new"],
            ["/older", "/new"],
          ]);
        });
      });

      describe("store", () => {
        it("looks a path up, normalized", async () => {
          await create({
            path: "/productos/cápsulas",
            target: "/productos/capsulas",
          });

          const found = await api.get(
            "/store/redirects?path=/Productos/c%C3%A1psulas/",
            store,
          );
          expect(found.data.redirects).toEqual([
            {
              path: "/productos/cápsulas",
              target: "/productos/capsulas",
              status_code: 301,
            },
          ]);

          const missing = await api.get("/store/redirects?path=/nope", store);
          expect(missing.data.redirects).toEqual([]);
        });
      });

      describe("handle changes", () => {
        const trackedHandle = (entity_id: string) =>
          getContainer()
            .resolve<{
              listTrackedHandles: (filters: {
                entity_id: string;
              }) => Promise<{ handle: string }[]>;
            }>("redirect")
            .listTrackedHandles({ entity_id })
            .then((found) => found[0]?.handle);

        it("redirects a product's old URL when its handle changes", async () => {
          const product = (
            await api.post(
              "/admin/products",
              {
                title: "Shirt",
                handle: "old-shirt",
                options: [{ title: "Size", values: ["M"] }],
              },
              admin,
            )
          ).data.product;

          await waitFor(
            async () => (await trackedHandle(product.id)) === "old-shirt",
          );

          await api.post(
            `/admin/products/${product.id}`,
            { handle: "shirt" },
            admin,
          );

          const redirects = await waitFor(async () => {
            const found = await list();

            return found.length ? found : null;
          });
          expect(redirects).toMatchObject([
            {
              path: "/products/old-shirt",
              target: "/products/shirt",
              status_code: 301,
            },
          ]);

          // Back to the first handle: no loop, the page is live again.
          await updateProductsWorkflow(getContainer()).run({
            input: {
              selector: { id: product.id },
              update: { handle: "old-shirt" },
            },
          });

          await waitFor(async () => {
            const found = await list();

            return (
              found.length === 1 &&
              found[0].path === "/products/shirt" &&
              found[0].target === "/products/old-shirt"
            );
          });
        });

        it("drops a redirect when a new record takes the old handle", async () => {
          await create({
            path: "/collections/summer",
            target: "/collections/sale",
          });

          const collection = (
            await api.post(
              "/admin/collections",
              { title: "Summer", handle: "summer" },
              admin,
            )
          ).data.collection;

          await waitFor(async () => !(await list()).length);

          await updateCollectionsWorkflow(getContainer()).run({
            input: {
              selector: { id: collection.id },
              update: { handle: "summer-2027" },
            },
          });

          await waitFor(async () => {
            const found = await list();

            return (
              found.length === 1 &&
              found[0].path === "/collections/summer" &&
              found[0].target === "/collections/summer-2027"
            );
          });
        });

        it("creates redirects from explicit renames (ascii-handles hook)", async () => {
          const product = await getContainer()
            .resolve(Modules.PRODUCT)
            .createProducts({ title: "Cápsulas", handle: "capsulas" });

          const { result } = await createHandleRedirectsWorkflow(
            getContainer(),
          ).run({
            input: {
              entity: "product",
              renames: [{ id: product.id, from: "cápsulas", to: "capsulas" }],
            },
          });

          expect(result).toMatchObject([
            { path: "/products/cápsulas", target: "/products/capsulas" },
          ]);
          expect(await trackedHandle(product.id)).toBe("capsulas");

          // Running it again changes nothing.
          await createHandleRedirectsWorkflow(getContainer()).run({
            input: {
              entity: "product",
              renames: [{ id: product.id, from: "cápsulas", to: "capsulas" }],
            },
          });
          expect(await list()).toHaveLength(1);
        });
      });
    });
  },
});
