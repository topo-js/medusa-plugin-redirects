import { createStep, StepResponse } from "@medusajs/framework/workflows-sdk";
import { REDIRECT_MODULE } from "../../modules/redirect";
import type RedirectModuleService from "../../modules/redirect/service";
import type { HandleEntity } from "../types";

export type DeleteTrackedHandlesStepInput = {
  entity: HandleEntity;
  ids: string[];
};

export const deleteTrackedHandlesStepId = "delete-tracked-handles";

/**
 * Forgets the handles of deleted records. Their redirects stay: the old URLs
 * keep landing where they did.
 */
export const deleteTrackedHandlesStep = createStep(
  deleteTrackedHandlesStepId,
  async ({ entity, ids }: DeleteTrackedHandlesStepInput, { container }) => {
    if (!ids.length) {
      return new StepResponse(undefined, []);
    }

    const service = container.resolve<RedirectModuleService>(REDIRECT_MODULE);
    const tracked = await service.listTrackedHandles(
      { entity, entity_id: ids },
      { take: null },
    );

    if (tracked.length) {
      await service.deleteTrackedHandles(tracked.map((t) => t.id));
    }

    return new StepResponse(
      undefined,
      tracked.map(({ id, entity, entity_id, handle }) => ({
        id,
        entity,
        entity_id,
        handle,
      })),
    );
  },
  async (deleted, { container }) => {
    if (!deleted?.length) {
      return;
    }

    const service = container.resolve<RedirectModuleService>(REDIRECT_MODULE);
    await service.createTrackedHandles(deleted);
  },
);
