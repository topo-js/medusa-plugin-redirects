import { createStep, StepResponse } from "@medusajs/framework/workflows-sdk";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { REDIRECT_MODULE } from "../../modules/redirect";
import type RedirectModuleService from "../../modules/redirect/service";
import type { HandleEntity, HandleRename } from "../types";

export type GetHandleChangesStepInput = {
  entity: HandleEntity;
  ids: string[];
};

export type HandleChanges = {
  /** Records whose handle differs from the tracked one. */
  renames: HandleRename[];
  /** Records with no tracked handle yet. */
  untracked: { id: string; handle: string }[];
  /** Tracked records that no longer exist. */
  missing: string[];
};

export const getHandleChangesStepId = "get-handle-changes";

/** Compares the records' current handles with the last ones the plugin saw. */
export const getHandleChangesStep = createStep(
  getHandleChangesStepId,
  async ({ entity, ids }: GetHandleChangesStepInput, { container }) => {
    const changes: HandleChanges = { renames: [], untracked: [], missing: [] };
    if (!ids.length) {
      return new StepResponse(changes);
    }

    const query = container.resolve(ContainerRegistrationKeys.QUERY);
    const service = container.resolve<RedirectModuleService>(REDIRECT_MODULE);

    const { data: records } = (await query.graph({
      entity,
      fields: ["id", "handle"],
      filters: { id: ids },
    })) as { data: { id: string; handle: string | null }[] };

    const tracked = await service.listTrackedHandles(
      { entity, entity_id: ids },
      { take: null },
    );

    const trackedById = new Map(tracked.map((t) => [t.entity_id, t.handle]));
    const current = new Set(records.map((r) => r.id));

    for (const { id, handle } of records) {
      if (!handle) {
        continue;
      }

      const previous = trackedById.get(id);
      if (previous === undefined) {
        changes.untracked.push({ id, handle });
      } else if (previous !== handle) {
        changes.renames.push({ id, from: previous, to: handle });
      }
    }

    changes.missing = tracked
      .map((t) => t.entity_id)
      .filter((id) => !current.has(id));

    return new StepResponse(changes);
  },
);
