import { createStep, StepResponse } from "@medusajs/framework/workflows-sdk";
import { REDIRECT_MODULE } from "../../modules/redirect";
import type RedirectModuleService from "../../modules/redirect/service";
import type { HandleEntity } from "../types";

export type UpsertTrackedHandlesStepInput = {
  entity: HandleEntity;
  handles: { id: string; handle: string }[];
};

type Compensation = {
  created: string[];
  updated: { id: string; handle: string }[];
};

export const upsertTrackedHandlesStepId = "upsert-tracked-handles";

/** Stores each record's current handle, to compare with on the next update. */
export const upsertTrackedHandlesStep = createStep(
  upsertTrackedHandlesStepId,
  async ({ entity, handles }: UpsertTrackedHandlesStepInput, { container }) => {
    const compensation: Compensation = { created: [], updated: [] };
    if (!handles.length) {
      return new StepResponse(undefined, compensation);
    }

    const service = container.resolve<RedirectModuleService>(REDIRECT_MODULE);
    const existing = await service.listTrackedHandles(
      { entity, entity_id: handles.map((h) => h.id) },
      { take: null },
    );

    const byEntityId = new Map(existing.map((t) => [t.entity_id, t]));

    const toUpdate = handles.flatMap(({ id, handle }) => {
      const tracked = byEntityId.get(id);

      return tracked && tracked.handle !== handle
        ? [{ id: tracked.id, handle }]
        : [];
    });

    const toCreate = handles
      .filter(({ id }) => !byEntityId.has(id))
      .map(({ id, handle }) => ({ entity, entity_id: id, handle }));

    if (toUpdate.length) {
      compensation.updated = toUpdate.map(({ id }) => {
        const tracked = existing.find((t) => t.id === id)!;

        return { id, handle: tracked.handle };
      });
      await service.updateTrackedHandles(toUpdate);
    }

    if (toCreate.length) {
      const created = await service.createTrackedHandles(toCreate);
      compensation.created = created.map((t) => t.id);
    }

    return new StepResponse(undefined, compensation);
  },
  async (compensation, { container }) => {
    if (!compensation) {
      return;
    }

    const service = container.resolve<RedirectModuleService>(REDIRECT_MODULE);

    if (compensation.created.length) {
      await service.deleteTrackedHandles(compensation.created);
    }

    if (compensation.updated.length) {
      await service.updateTrackedHandles(compensation.updated);
    }
  },
);
