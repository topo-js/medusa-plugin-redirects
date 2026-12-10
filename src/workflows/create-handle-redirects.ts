import {
  createHook,
  createWorkflow,
  transform,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { applyRedirectChangesStep } from "./steps/apply-redirect-changes";
import { getHandleRedirectOperationsStep } from "./steps/get-handle-redirect-operations";
import { getRedirectChangesStep } from "./steps/get-redirect-changes";
import { upsertTrackedHandlesStep } from "./steps/upsert-tracked-handles";
import type { HandleEntity, HandleRename } from "./types";

export type CreateHandleRedirectsWorkflowInput = {
  /** `product`, `product_category` or `product_collection`. */
  entity: HandleEntity;
  /** Handle changes, e.g. the `renames` of the ascii-handles plugin's hook. */
  renames: HandleRename[];
};

export const createHandleRedirectsWorkflowId = "create-handle-redirects";

/**
 * Redirects the old storefront path of each renamed record to its new one
 * (paths from the `handlePaths` option), and records the new handle so the
 * `*.updated` subscriber doesn't redirect it again. Safe to run twice: a
 * redirect that already exists is kept as it is.
 */
export const createHandleRedirectsWorkflow = createWorkflow(
  createHandleRedirectsWorkflowId,
  (input: CreateHandleRedirectsWorkflowInput) => {
    const operations = getHandleRedirectOperationsStep({
      entity: input.entity,
      renames: input.renames,
    });

    const changes = getRedirectChangesStep(operations);
    const redirects = applyRedirectChangesStep(changes);

    upsertTrackedHandlesStep(
      transform(input, ({ entity, renames }) => ({
        entity,
        handles: renames.map(({ id, to }) => ({ id, handle: to })),
      })),
    );

    const handleRedirectsCreated = createHook("handleRedirectsCreated", {
      entity: input.entity,
      renames: input.renames,
      redirects,
    });

    return new WorkflowResponse(redirects, { hooks: [handleRedirectsCreated] });
  },
);
