import { model } from "@medusajs/framework/utils";

// One redirect: a storefront `path` that sends visitors to `target`.
// `path` is stored normalized (see normalizePath in src/utils/paths.ts), so
// lookups match it whatever the case, trailing slash or query of the request.
// Table prefixed with "topojs_" so it never clashes with a project's own table;
// the entity stays "redirect".
const Redirect = model
  .define(
    { name: "redirect", tableName: "topojs_redirect" },
    {
      id: model.id({ prefix: "redir" }).primaryKey(),
      path: model.text().searchable(),
      // A storefront path ("/products/shirt?color=red") or an absolute URL.
      target: model.text().searchable(),
      // 301, 302, 307 or 308.
      status_code: model.number().default(301),
      metadata: model.json().nullable(),
    },
  )
  .indexes([
    {
      name: "IDX_topojs_redirect_path_unique",
      on: ["path"],
      unique: true,
      where: "deleted_at IS NULL",
    },
  ]);

export default Redirect;
