import {
  createHook,
  createWorkflow,
  transform,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { applyRedirectChangesStep } from "./steps/apply-redirect-changes";
import { deleteTrackedHandlesStep } from "./steps/delete-tracked-handles";
import { getHandleChangesStep } from "./steps/get-handle-changes";
import { getHandleRedirectOperationsStep } from "./steps/get-handle-redirect-operations";
import { getRedirectChangesStep } from "./steps/get-redirect-changes";
import { upsertTrackedHandlesStep } from "./steps/upsert-tracked-handles";
import type { HandleEntity } from "./types";

export type TrackHandleChangesWorkflowInput = {
  /** `product`, `product_category` or `product_collection`. */
  entity: HandleEntity;
  ids: string[];
  /**
   * The records were just created: a redirect away from their path (an old
   * handle they took over) is dropped, so the new page shows.
   */
  created?: boolean;
};

export const trackHandleChangesWorkflowId = "track-handle-changes";

/**
 * Compares the records' handles with the last ones seen and redirects the old
 * path of every changed one to the new path. Run by the plugin's subscriber on
 * `product.*`, `product-category.*` and `product-collection.*` events.
 */
export const trackHandleChangesWorkflow = createWorkflow(
  trackHandleChangesWorkflowId,
  (input: TrackHandleChangesWorkflowInput) => {
    const handleChanges = getHandleChangesStep({
      entity: input.entity,
      ids: input.ids,
    });

    const operations = getHandleRedirectOperationsStep(
      transform({ input, handleChanges }, ({ input, handleChanges }) => ({
        entity: input.entity,
        renames: handleChanges.renames,
        live: input.created
          ? handleChanges.untracked.map(({ handle }) => handle)
          : [],
      })),
    );

    const changes = getRedirectChangesStep(operations);
    const redirects = applyRedirectChangesStep(changes);

    upsertTrackedHandlesStep(
      transform({ input, handleChanges }, ({ input, handleChanges }) => ({
        entity: input.entity,
        handles: [
          ...handleChanges.renames.map(({ id, to }) => ({ id, handle: to })),
          ...handleChanges.untracked,
        ],
      })),
    );

    deleteTrackedHandlesStep(
      transform({ input, handleChanges }, ({ input, handleChanges }) => ({
        entity: input.entity,
        ids: handleChanges.missing,
      })),
    );

    const handleRedirectsCreated = createHook("handleRedirectsCreated", {
      entity: input.entity,
      renames: handleChanges.renames,
      redirects,
    });

    return new WorkflowResponse(redirects, { hooks: [handleRedirectsCreated] });
  },
);
