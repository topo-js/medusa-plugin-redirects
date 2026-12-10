# @topo-js/medusa-plugin-redirects

URL redirects for [Medusa](https://medusajs.com) 2.23+: 301/302 redirects managed in the admin, automatic 301s when a product, category or collection handle changes, and a storefront helper for the Next.js proxy (`src/proxy.ts`).

- One `redirect` model: a storefront `path`, a `target` (path or absolute URL) and a `status_code` (301, 302, 307, 308).
- **No chains, no loops.** A redirect to a path that is itself redirected stores the final target, redirects pointing at a new redirect's path are repointed, and a redirect that would come back to itself is rejected.
- **Handle changes:** when a product, category or collection handle changes (admin, CSV import, sync, [`@topo-js/medusa-plugin-ascii-handles`](https://github.com/topo-js/medusa-plugin-ascii-handles)), its old URL gets a 301 to the new one. Changing it back, or a new record taking an old handle, removes the redirect that would hide the live page.
- Admin: **Settings > Redirects**, with search, create, edit, delete and import (CSV, Shopify export or JSON).
- Store: `GET /store/redirects?path=…`.
- Storefront: `createRedirectResolver()` finds the redirect for a request path with an in-memory cache; `redirectUrl()` builds the URL, keeping the query string.

## Install

```bash
npm install @topo-js/medusa-plugin-redirects
```

```ts
// medusa-config.ts
module.exports = defineConfig({
  // ...
  plugins: [
    {
      resolve: "@topo-js/medusa-plugin-redirects",
      options: {
        // Optional: your storefront's URLs. These are the defaults.
        handlePaths: {
          product: "/products/:handle",
          product_category: "/categories/:handle",
          product_collection: "/collections/:handle",
        },
      },
    },
  ],
});
```

```bash
npx medusa db:migrate
```

`db:migrate` also records the current handle of every product, category and collection (migration script `redirects-track-handles`), so their first change gets a redirect too.

### Options

| Option             | Default                                                                                                                 | What                                                                                                                                                       |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `handlePaths`      | `{ product: "/products/:handle", product_category: "/categories/:handle", product_collection: "/collections/:handle" }` | The storefront path of each record type, `:handle` where the handle goes. `false` for one type, or for the whole option, turns the automatic redirects off |
| `handleStatusCode` | `301`                                                                                                                   | Status code of the automatic redirects                                                                                                                     |

Store paths **without** a country or locale prefix (`/products/shirt`, not `/dk/products/shirt`): the storefront strips it before the lookup and adds it back to the target (see [Storefront](#storefront)).

## Data model

| Field         | Type   | What                                                                                                                                            |
| ------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`        | text   | The path to redirect, unique. Stored normalized: lowercase, no trailing slash, query or hash, percent-encoding decoded (`/Café/?x=1` → `/café`) |
| `target`      | text   | A storefront path (`/products/shirt?color=red`, case and query kept) or an absolute URL (`https://…`)                                           |
| `status_code` | number | 301 (default), 302, 307 or 308                                                                                                                  |
| `metadata`    | json   |                                                                                                                                                 |

Tables: `topojs_redirect`, and `topojs_tracked_handle` (the last handle seen for each product, category and collection).

### Chains and loops

Every write goes through the workflows, which keep each redirect one hop away from a real page:

| You have | You add    | Stored                                                       |
| -------- | ---------- | ------------------------------------------------------------ |
| `b → c`  | `a → b`    | `a → c`                                                      |
| `x → a`  | `a → b`    | `x → b`, `a → b`                                             |
| `b → a`  | `a → b`    | rejected (loop); a handle renamed back drops `b → a` instead |
| `/a`     | `/a → /A/` | rejected (redirect to itself)                                |

Absolute URLs are never followed: a target on another site ends the chain.

## API

### Admin

| Route                          | What                                                                                                  |
| ------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `GET /admin/redirects`         | list; `q` searches path and target, `path` filters (normalized), `order`, `limit`, `offset`, `fields` |
| `POST /admin/redirects`        | create `{ path, target, status_code?, metadata? }`; 422 when the path has one already, 400 for a loop |
| `GET /admin/redirects/:id`     | one redirect                                                                                          |
| `POST /admin/redirects/:id`    | update any field                                                                                      |
| `DELETE /admin/redirects/:id`  | delete                                                                                                |
| `POST /admin/redirects/import` | `{ redirects: [...] }` (up to 5000): creates them, replacing the redirect a path already has          |

Create, update and import accept `additional_data`, passed to the workflow hooks.

### Store

```
GET /store/redirects?path=/Old-Page/        → { redirects: [{ path, target, status_code }] }
GET /store/redirects?limit=1000&offset=0    → every redirect, page by page
```

Needs a publishable key, like every `/store` route.

## Admin

**Settings > Redirects** lists the redirects with search and sorting. **Create** opens a form (from, to, type), a row opens the edit drawer, and **Import** reads:

- CSV with the columns `path,target,status_code` (status optional; comma or semicolon),
- Shopify's redirect export (`Redirect from,Redirect to`),
- CSV with no header row: path, target, status code,
- JSON: `[{ "path": "/old", "target": "/new" }]` or `{ "/old": "/new" }` (the format of a `redirects.json` file served by a storefront proxy).

Any storefront path works, not only handles: `/brands/foo → /brands/bar`, `/black-friday → /collections/sale`. The drawer offers CSV and JSON templates to download, and rows the import route would reject (empty path or target, the home page, an invalid URL, a status other than 301, 302, 307 or 308) are skipped and listed before you import. Imported rows replace the redirect a path already has.

## Storefront

```ts
// src/proxy.ts (Next.js 16; on Next.js 15 name it src/middleware.ts and export `middleware`)
import { NextResponse, type NextRequest } from "next/server";
import {
  createRedirectResolver,
  redirectUrl,
} from "@topo-js/medusa-plugin-redirects/storefront";

// Module scope: the cache lives as long as the server (or Edge isolate).
const redirects = createRedirectResolver({
  backendUrl: process.env.MEDUSA_BACKEND_URL!,
  publishableKey: process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY!,
});

export async function proxy(request: NextRequest) {
  // With the starter's /[countryCode] routes, look the path up without it.
  const [, countryCode] =
    request.nextUrl.pathname.match(/^\/([a-z]{2})(?=\/|$)/) ?? [];
  const path = countryCode
    ? request.nextUrl.pathname.slice(countryCode.length + 1)
    : request.nextUrl.pathname;

  const redirect = await redirects.find(path);
  if (redirect) {
    return NextResponse.redirect(
      redirectUrl(request.url, redirect, {
        prefix: countryCode ? `/${countryCode}` : "",
      }),
      redirect.status_code,
    );
  }

  // ... the rest of your proxy
}
```

| Export                   | What                                                                                                                                         |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `createRedirectResolver` | `{ find(path), clear() }`. `find` never throws: when the backend can't be reached the request goes on, and `onError` is called               |
| `redirectUrl`            | the absolute URL for a redirect: path targets on the request's origin (with `prefix`), the request's query kept, the target's parameters win |
| `normalizePath`          | the key paths are stored and looked up by                                                                                                    |

`createRedirectResolver` options:

| Option             | Default                 | What                                                                                                                                        |
| ------------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`             | `"all"`                 | `all` loads every redirect and matches in memory (one request per `ttl`); `lookup` asks the backend once per new path and caches the answer |
| `ttl`              | `60000`                 | ms a list or answer stays fresh. In `all` mode a stale list keeps answering while the new one loads                                         |
| `timeoutMs`        | `3000`                  | ms to wait for the backend                                                                                                                  |
| `skip`             | `/_next`, `/api`, files | `(path) => boolean`, paths never looked up                                                                                                  |
| `maxCacheEntries`  | `5000`                  | paths `lookup` mode remembers                                                                                                               |
| `fetch`, `onError` |                         | custom fetch, error callback (default `console.warn`)                                                                                       |

The helper imports no Medusa or Next.js code and runs on the Node.js runtime of `proxy.ts` and on the Edge runtime. A new or changed redirect reaches the storefront within `ttl`.

## Workflows

```ts
import { createRedirectsWorkflow } from "@topo-js/medusa-plugin-redirects/workflows";

await createRedirectsWorkflow(container).run({
  input: {
    redirects: [
      { path: "/black-friday", target: "/collections/sale", status_code: 302 },
    ],
  },
});
```

| Workflow                        | Input                                                                           | Hook                     | Hook data                        |
| ------------------------------- | ------------------------------------------------------------------------------- | ------------------------ | -------------------------------- |
| `createRedirectsWorkflow`       | `redirects` (`path`, `target`, `status_code?`, `metadata?`), `additional_data?` | `redirectsCreated`       | `redirects`, `additional_data`   |
| `updateRedirectsWorkflow`       | `redirects` (`id` + fields), `additional_data?`                                 | `redirectsUpdated`       | `redirects`, `additional_data`   |
| `upsertRedirectsWorkflow`       | like create; replaces existing paths                                            | `redirectsUpserted`      | `redirects`, `additional_data`   |
| `deleteRedirectsWorkflow`       | `ids`                                                                           |                          |                                  |
| `createHandleRedirectsWorkflow` | `entity`, `renames` (`{ id, from, to }[]`)                                      | `handleRedirectsCreated` | `entity`, `renames`, `redirects` |
| `trackHandleChangesWorkflow`    | `entity`, `ids`, `created?`                                                     | `handleRedirectsCreated` | `entity`, `renames`, `redirects` |

`entity` is `product`, `product_category` or `product_collection`. The subscriber (`redirects-track-handle-changes`) runs `trackHandleChangesWorkflow` on `product.*`, `product-category.*` and `product-collection.*` created, updated and deleted events. Deleting a record keeps its redirects.

Write redirects through these workflows, not the module service: the service doesn't check chains or loops.

## Extend

Read a project field from `additional_data`:

```ts
// src/api/middlewares.ts
import { defineMiddlewares } from "@medusajs/framework/http";
import { z } from "@medusajs/framework/zod";

export default defineMiddlewares({
  routes: [
    {
      method: ["POST"],
      matcher: "/admin/redirects",
      additionalDataValidator: { campaign: z.string().optional() },
    },
  ],
});
```

```ts
// src/workflows/hooks/redirects-created.ts
import { createRedirectsWorkflow } from "@topo-js/medusa-plugin-redirects/workflows/create-redirects";

createRedirectsWorkflow.hooks.redirectsCreated(
  async ({ redirects, additional_data }, { container }) => {
    // ...
  },
);
```

Import the workflow file directly, not the `workflows` index, like the example. Medusa allows one handler per hook: if your project already handles a hook, add to that handler.

### With @topo-js/medusa-plugin-ascii-handles

Handles the ascii-handles plugin renames **after the app is running** (its `*.created` subscriber) go through Medusa's update workflows, so this plugin sees the `*.updated` event and adds the redirect: nothing to set up.

Its **migration script** renames existing handles during `db:migrate`, when no subscriber runs. To keep those old URLs, pass its `handlesNormalized` hook to `createHandleRedirectsWorkflow` in your project:

```ts
// src/workflows/hooks/handles-normalized.ts
import { normalizeHandlesWorkflow } from "@topo-js/medusa-plugin-ascii-handles/workflows/normalize-handles";
import { createHandleRedirectsWorkflow } from "@topo-js/medusa-plugin-redirects/workflows/create-handle-redirects";

normalizeHandlesWorkflow.hooks.handlesNormalized(
  async ({ entity, renames }, { container }) => {
    if (renames.length) {
      await createHandleRedirectsWorkflow(container).run({
        input: { entity, renames },
      });
    }
  },
);
```

Neither plugin depends on the other. The workflow is idempotent: when the subscriber already made a redirect, running it again changes nothing. `handlesNormalized` takes one handler: if your project already has one, call the workflow inside it.

## Licence

MIT
