import { createStep, StepResponse } from "@medusajs/framework/workflows-sdk";
import { REDIRECT_MODULE } from "../../modules/redirect";
import type RedirectModuleService from "../../modules/redirect/service";
import { MAX_REDIRECT_HOPS, normalizePath, targetKey } from "../../utils/paths";
import {
  planRedirects,
  type RedirectOperation,
  type RedirectRecord,
} from "../utils/plan-redirects";

export const getRedirectChangesStepId = "get-redirect-changes";

// Above this many operations, loading every redirect is cheaper than
// looking each path up.
const LOAD_ALL_ABOVE = 50;

const FIELDS = ["id", "path", "target", "status_code"];

const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

const toRecord = (redirect: RedirectRecord): RedirectRecord => ({
  id: redirect.id,
  path: redirect.path,
  target: redirect.target,
  status_code: redirect.status_code,
});

// Every redirect the operations touch: by id, by path along target chains, and
// the ones whose target is one of the operations' paths.
const loadRelated = async (
  service: RedirectModuleService,
  operations: RedirectOperation[],
): Promise<RedirectRecord[]> => {
  const list = (filters: Record<string, unknown>) =>
    service.listRedirects(filters, {
      select: FIELDS,
      take: null,
    }) as Promise<RedirectRecord[]>;

  if (operations.length > LOAD_ALL_ABOVE) {
    return (await list({})).map(toRecord);
  }

  const records = new Map<string, RedirectRecord>();
  const add = (found: RedirectRecord[]) =>
    found.forEach((r) => records.set(r.id, toRecord(r)));

  const ids: string[] = [];
  const paths = new Set<string>();
  const pointed = new Set<string>();

  for (const operation of operations) {
    if ("id" in operation) {
      ids.push(operation.id);
    }

    if ("path" in operation && operation.path !== undefined) {
      const path = normalizePath(operation.path);
      paths.add(path);
      pointed.add(path);
    }

    if ("target" in operation && operation.target !== undefined) {
      const key = targetKey(operation.target);
      if (key) {
        paths.add(key);
      }
    }
  }

  if (ids.length) {
    const found = await list({ id: ids });
    add(found);
    for (const { path, target } of found) {
      paths.add(path);
      pointed.add(path);
      const key = targetKey(target);
      if (key) {
        paths.add(key);
      }
    }
  }

  // Follow the targets: a -> b -> c needs the redirects from b and c.
  const fetched = new Set<string>();
  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    const next = [...paths].filter((path) => !fetched.has(path));
    if (!next.length) {
      break;
    }

    next.forEach((path) => fetched.add(path));
    const found = await list({ path: next });
    add(found);
    for (const { target } of found) {
      const key = targetKey(target);
      if (key) {
        paths.add(key);
      }
    }
  }

  if (pointed.size) {
    // Targets are stored cleaned, so "/a" matches "/a", "/A", "/a?x=1", "/a#y".
    add(
      await list({
        $or: [...pointed].flatMap((path) => {
          const like = escapeLike(path);

          return [
            { target: { $ilike: like } },
            { target: { $ilike: `${like}?%` } },
            { target: { $ilike: `${like}#%` } },
          ];
        }),
      }),
    );
  }

  return [...records.values()];
};

/**
 * Works out the redirects to create, update and delete for the operations,
 * without chains or loops (see `planRedirects`). Writes nothing.
 */
export const getRedirectChangesStep = createStep(
  getRedirectChangesStepId,
  async (operations: RedirectOperation[], { container }) => {
    const service = container.resolve<RedirectModuleService>(REDIRECT_MODULE);
    const existing = await loadRelated(service, operations);

    return new StepResponse(planRedirects(existing, operations));
  },
);
