import type { RedirectStatusCode } from "../../utils/paths";

/** Records whose handle changes get a redirect (query.graph entity names). */
export type HandleEntity =
  "product" | "product_category" | "product_collection";

export type RedirectModuleOptions = {
  /**
   * The storefront path of each record type, with `:handle` where the handle
   * goes. Set one to `false`, or the whole option to `false`, to stop creating
   * redirects when its handles change.
   * Default: `/products/:handle`, `/categories/:handle`, `/collections/:handle`.
   */
  handlePaths?: false | Partial<Record<HandleEntity, string | false>>;
  /** Status code of the redirects created on handle changes. Default: 301. */
  handleStatusCode?: RedirectStatusCode;
};
