import {
  createWorkflow,
  transform,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { applyRedirectChangesStep } from "./steps/apply-redirect-changes";
import { getRedirectChangesStep } from "./steps/get-redirect-changes";
import type { RedirectOperation } from "./utils/plan-redirects";

export type DeleteRedirectsWorkflowInput = { ids: string[] };

export const deleteRedirectsWorkflowId = "delete-redirects";

/** Deletes redirects by id; fails when one doesn't exist. */
export const deleteRedirectsWorkflow = createWorkflow(
  deleteRedirectsWorkflowId,
  (input: DeleteRedirectsWorkflowInput) => {
    const operations = transform(input, ({ ids }) =>
      ids.map((id): RedirectOperation => ({ action: "delete", id })),
    );

    const changes = getRedirectChangesStep(operations);
    applyRedirectChangesStep(changes);

    return new WorkflowResponse(input.ids);
  },
);
