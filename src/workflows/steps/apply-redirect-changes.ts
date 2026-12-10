import { createStep, StepResponse } from "@medusajs/framework/workflows-sdk";
import { REDIRECT_MODULE } from "../../modules/redirect";
import type RedirectModuleService from "../../modules/redirect/service";
import type { RedirectChanges } from "../utils/plan-redirects";

type Snapshot = {
  id: string;
  path: string;
  target: string;
  status_code: number;
  metadata: Record<string, unknown> | null;
};

type Compensation = {
  created: string[];
  updated: Snapshot[];
  deleted: Snapshot[];
};

export const applyRedirectChangesStepId = "apply-redirect-changes";

const FIELDS = ["id", "path", "target", "status_code", "metadata"];

const snapshot = ({ id, path, target, status_code, metadata }: Snapshot) => ({
  id,
  path,
  target,
  status_code,
  metadata,
});

/**
 * Deletes, updates and creates redirects (in that order, so a path freed by a
 * delete can be taken again), and returns the redirects at `changes.paths`.
 * Compensation puts everything back.
 */
export const applyRedirectChangesStep = createStep(
  applyRedirectChangesStepId,
  async (input: RedirectChanges, { container }) => {
    const service = container.resolve<RedirectModuleService>(REDIRECT_MODULE);
    const touched = [...input.delete, ...input.update.map((r) => r.id)];
    const before = touched.length
      ? ((await service.listRedirects(
          { id: touched },
          { select: FIELDS, take: null },
        )) as Snapshot[])
      : [];

    const byId = new Map(before.map((r) => [r.id, snapshot(r)]));

    const compensation: Compensation = {
      created: [],
      updated: input.update.map((r) => byId.get(r.id)!).filter(Boolean),
      deleted: input.delete.map((id) => byId.get(id)!).filter(Boolean),
    };

    if (input.delete.length) {
      await service.deleteRedirects(input.delete);
    }

    if (input.update.length) {
      await service.updateRedirects(input.update);
    }

    if (input.create.length) {
      const created = await service.createRedirects(input.create);
      compensation.created = created.map((r) => r.id);
    }

    const redirects = input.paths.length
      ? await service.listRedirects(
          { path: input.paths },
          { select: FIELDS, take: null },
        )
      : [];

    const order = new Map(input.paths.map((path, i) => [path, i]));
    redirects.sort((a, b) => order.get(a.path)! - order.get(b.path)!);

    return new StepResponse(redirects, compensation);
  },
  async (compensation, { container }) => {
    if (!compensation) {
      return;
    }

    const service = container.resolve<RedirectModuleService>(REDIRECT_MODULE);

    if (compensation.created.length) {
      await service.deleteRedirects(compensation.created);
    }

    if (compensation.updated.length) {
      await service.updateRedirects(compensation.updated);
    }

    if (compensation.deleted.length) {
      await service.createRedirects(compensation.deleted);
    }
  },
);
