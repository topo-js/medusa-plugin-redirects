import {
  createHook,
  createWorkflow,
  transform,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import type { AdditionalData } from "@medusajs/framework/types";
import { applyRedirectChangesStep } from "./steps/apply-redirect-changes";
import { getRedirectChangesStep } from "./steps/get-redirect-changes";
import type { CreateRedirectInput } from "./types";
import type { RedirectOperation } from "./utils/plan-redirects";

export type CreateRedirectsWorkflowInput = {
  redirects: CreateRedirectInput[];
} & AdditionalData;

export const createRedirectsWorkflowId = "create-redirects";

/**
 * Creates redirects. Fails when a path already has one or a redirect would
 * loop. A target that is itself redirected is followed to its final target,
 * and existing redirects to the new path are repointed, so there are no chains.
 */
export const createRedirectsWorkflow = createWorkflow(
  createRedirectsWorkflowId,
  (input: CreateRedirectsWorkflowInput) => {
    const operations = transform(input, ({ redirects }) =>
      redirects.map((redirect): RedirectOperation => ({
        action: "create",
        ...redirect,
      })),
    );

    const changes = getRedirectChangesStep(operations);
    const redirects = applyRedirectChangesStep(changes);

    const redirectsCreated = createHook("redirectsCreated", {
      redirects,
      additional_data: input.additional_data,
    });

    return new WorkflowResponse(redirects, { hooks: [redirectsCreated] });
  },
);
