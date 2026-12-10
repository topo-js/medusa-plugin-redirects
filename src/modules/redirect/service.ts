import { MedusaService } from "@medusajs/framework/utils";
import {
  DEFAULT_STATUS_CODE,
  handlePath,
  isRedirectStatusCode,
  type RedirectStatusCode,
} from "../../utils/paths";
import Redirect from "./models/redirect";
import TrackedHandle from "./models/tracked-handle";
import type { HandleEntity, RedirectModuleOptions } from "./types";

export const DEFAULT_HANDLE_PATHS: Record<HandleEntity, string> = {
  product: "/products/:handle",
  product_category: "/categories/:handle",
  product_collection: "/collections/:handle",
};

// Generated CRUD: listRedirects, listAndCountRedirects, createRedirects,
// updateRedirects, deleteRedirects, listTrackedHandles... Each emits
// redirect.created/updated/deleted. Write redirects through the workflows, which
// keep them free of chains and loops.
// The plugin's options (medusa-config.ts) arrive here as the module's options.
class RedirectModuleService extends MedusaService({
  Redirect,
  TrackedHandle,
}) {
  protected readonly options_: RedirectModuleOptions;

  // Medusa passes (container, options); both go on to MedusaService.
  constructor(
    ...args: [Record<string, unknown>, RedirectModuleOptions?, ...unknown[]]
  ) {
    super(...args);
    const [, options = {}] = args;
    this.options_ = options;
  }

  /** The storefront path template of an entity, `null` when not tracked. */
  async getHandlePathTemplate(entity: HandleEntity): Promise<string | null> {
    const paths = this.options_.handlePaths;
    if (paths === false) {
      return null;
    }

    const template = paths?.[entity];
    if (template === false) {
      return null;
    }

    return template || DEFAULT_HANDLE_PATHS[entity];
  }

  /** "/products/shirt" for ("product", "shirt"); `null` when not tracked. */
  async getHandlePath(
    entity: HandleEntity,
    handle: string,
  ): Promise<string | null> {
    const template = await this.getHandlePathTemplate(entity);

    return template ? handlePath(template, handle) : null;
  }

  async getHandleStatusCode(): Promise<RedirectStatusCode> {
    const code = this.options_.handleStatusCode;

    return isRedirectStatusCode(code) ? code : DEFAULT_STATUS_CODE;
  }
}

export default RedirectModuleService;
