import { createStep, StepResponse } from "@medusajs/framework/workflows-sdk";
import { REDIRECT_MODULE } from "../../modules/redirect";
import type RedirectModuleService from "../../modules/redirect/service";
import type { HandleEntity, HandleRename } from "../types";
import type { RedirectOperation } from "../utils/plan-redirects";

export type GetHandleRedirectOperationsStepInput = {
  entity: HandleEntity;
  renames: HandleRename[];
  /** New handles: a redirect away from their path is dropped. */
  live?: string[];
};

export const getHandleRedirectOperationsStepId =
  "get-handle-redirect-operations";

/**
 * Turns handle changes into redirect operations with the storefront paths from
 * the plugin's `handlePaths` option. None when the entity isn't tracked.
 */
export const getHandleRedirectOperationsStep = createStep(
  getHandleRedirectOperationsStepId,
  async (
    { entity, renames, live = [] }: GetHandleRedirectOperationsStepInput,
    { container },
  ) => {
    const service = container.resolve<RedirectModuleService>(REDIRECT_MODULE);
    const operations: RedirectOperation[] = [];
    const pathOf = (handle: string) => service.getHandlePath(entity, handle);
    const statusCode = await service.getHandleStatusCode();

    for (const handle of live) {
      const path = await pathOf(handle);
      if (path) {
        operations.push({ action: "live", path });
      }
    }

    for (const { from, to } of renames) {
      const path = await pathOf(from);
      const target = await pathOf(to);
      if (path && target && from !== to) {
        operations.push({
          action: "rename",
          path,
          target,
          status_code: statusCode,
        });
      }
    }

    return new StepResponse(operations);
  },
);
