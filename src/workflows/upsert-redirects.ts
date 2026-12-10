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

export type UpsertRedirectsWorkflowInput = {
  redirects: CreateRedirectInput[];
} & AdditionalData;

export const upsertRedirectsWorkflowId = "upsert-redirects";

/**
 * Creates redirects, or replaces the one a path already has (imports). Fails
 * when a redirect would loop; chains are flattened as in
 * `createRedirectsWorkflow`.
 */
export const upsertRedirectsWorkflow = createWorkflow(
  upsertRedirectsWorkflowId,
  (input: UpsertRedirectsWorkflowInput) => {
    const operations = transform(input, ({ redirects }) =>
      redirects.map((redirect): RedirectOperation => ({
        action: "upsert",
        ...redirect,
      })),
    );

    const changes = getRedirectChangesStep(operations);
    const redirects = applyRedirectChangesStep(changes);

    const redirectsUpserted = createHook("redirectsUpserted", {
      redirects,
      additional_data: input.additional_data,
    });

    return new WorkflowResponse(redirects, { hooks: [redirectsUpserted] });
  },
);
