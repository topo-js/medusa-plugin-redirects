import {
  createHook,
  createWorkflow,
  transform,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import type { AdditionalData } from "@medusajs/framework/types";
import { applyRedirectChangesStep } from "./steps/apply-redirect-changes";
import { getRedirectChangesStep } from "./steps/get-redirect-changes";
import type { UpdateRedirectInput } from "./types";
import type { RedirectOperation } from "./utils/plan-redirects";

export type UpdateRedirectsWorkflowInput = {
  redirects: UpdateRedirectInput[];
} & AdditionalData;

export const updateRedirectsWorkflowId = "update-redirects";

/**
 * Updates redirects by id, with the same rules as `createRedirectsWorkflow`:
 * no duplicate paths, chains flattened, loops rejected.
 */
export const updateRedirectsWorkflow = createWorkflow(
  updateRedirectsWorkflowId,
  (input: UpdateRedirectsWorkflowInput) => {
    const operations = transform(input, ({ redirects }) =>
      redirects.map((redirect): RedirectOperation => ({
        action: "update",
        ...redirect,
      })),
    );

    const changes = getRedirectChangesStep(operations);
    const redirects = applyRedirectChangesStep(changes);

    const redirectsUpdated = createHook("redirectsUpdated", {
      redirects,
      additional_data: input.additional_data,
    });

    return new WorkflowResponse(redirects, { hooks: [redirectsUpdated] });
  },
);
