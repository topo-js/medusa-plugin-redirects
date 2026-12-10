import { MedusaError } from "@medusajs/framework/utils";
import {
  DEFAULT_STATUS_CODE,
  MAX_REDIRECT_HOPS,
  normalizePath,
  normalizeTarget,
  targetKey,
} from "../../utils/paths";

export type RedirectRecord = {
  id: string;
  path: string;
  target: string;
  status_code: number;
};

/**
 * One change to the redirects. `create` fails when the path already has one,
 * `upsert` replaces it. `rename` is a handle change: the target is a live page
 * from now on, so a redirect away from it is dropped, and the old path's
 * redirect is replaced. `live` drops the redirect away from a path that now
 * serves a page (a new product took an old handle).
 */
type Metadata = Record<string, unknown> | null;

export type RedirectOperation =
  | {
      action: "create" | "upsert";
      path: string;
      target: string;
      status_code?: number;
      metadata?: Metadata;
    }
  | { action: "rename"; path: string; target: string; status_code?: number }
  | {
      action: "update";
      id: string;
      path?: string;
      target?: string;
      status_code?: number;
      metadata?: Metadata;
    }
  | { action: "live"; path: string }
  | { action: "delete"; id: string };

export type RedirectChanges = {
  create: (Omit<RedirectRecord, "id"> & { metadata?: Metadata })[];
  update: (RedirectRecord & { metadata?: Metadata })[];
  delete: string[];
  /** The path of every redirect the operations wrote, in order. */
  paths: string[];
};

type Entry = Omit<RedirectRecord, "id"> & {
  id?: string;
  // Set only when an operation gives metadata.
  metadata?: Metadata;
};

const duplicate = (path: string) =>
  new MedusaError(
    MedusaError.Types.DUPLICATE_ERROR,
    `A redirect from ${path} already exists`,
  );

const loop = (path: string, target: string) =>
  new MedusaError(
    MedusaError.Types.INVALID_DATA,
    `A redirect from ${path} to ${target} would make a redirect loop`,
  );

/**
 * Applies the operations to the redirects they touch (`existing`) and returns
 * what to create, update and delete so that no redirect points at another
 * redirect's path (no chains) and none comes back to itself (no loops):
 *
 * - A target that is itself redirected is followed to its final target
 *   (a -> b with b -> c stores a -> c).
 * - Redirects pointing at the new redirect's path are repointed to its target
 *   (x -> a, then a -> b, stores x -> b).
 * - A redirect to its own path, or a chain that comes back, is an error;
 *   `rename` and `live` drop the redirect that would loop instead.
 *
 * `existing` must hold every redirect whose path is one of the operations'
 * paths or targets (and the chain beyond), and every redirect whose target is
 * one of the operations' paths; `getRedirectChangesStep` loads them.
 */
export const planRedirects = (
  existing: RedirectRecord[],
  operations: RedirectOperation[],
): RedirectChanges => {
  const entries: Entry[] = existing.map((record) => ({ ...record }));
  const byPath = new Map(entries.map((entry) => [entry.path, entry]));
  const removed = new Set<Entry>();
  const written: string[] = [];

  const remove = (entry: Entry) => {
    byPath.delete(entry.path);
    removed.add(entry);
  };

  // Follows the target through existing redirects to where it really lands.
  const resolveTarget = (path: string, target: string, isLive: boolean) => {
    let current = target;
    const seen = new Set([path]);

    for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
      const key = targetKey(current);
      if (key === null) {
        return current;
      }

      if (seen.has(key)) {
        throw loop(path, target);
      }

      const next = byPath.get(key);
      if (!next) {
        return current;
      }

      if (isLive) {
        // The target serves a page now: a redirect away from it is stale.
        remove(next);

        return current;
      }

      seen.add(key);
      current = next.target;
    }

    throw loop(path, target);
  };

  // Points the redirects that land on `path` at `target` instead.
  const repoint = (path: string, target: string, self: Entry) => {
    for (const entry of [...byPath.values()]) {
      if (entry === self || targetKey(entry.target) !== path) {
        continue;
      }

      entry.target = target;

      if (targetKey(target) === entry.path) {
        remove(entry);
      }
    }
  };

  const write = (
    entry: Entry,
    path: string,
    rawTarget: string,
    isLive: boolean,
  ) => {
    const target = normalizeTarget(rawTarget);

    if (targetKey(target) === path) {
      if (isLive) {
        // Renamed back to the same handle: nothing to redirect.
        return false;
      }

      throw loop(path, target);
    }

    entry.path = path;
    entry.target = resolveTarget(path, target, isLive);
    byPath.set(path, entry);
    repoint(path, entry.target, entry);
    written.push(path);

    return true;
  };

  for (const operation of operations) {
    switch (operation.action) {
      case "live": {
        const entry = byPath.get(normalizePath(operation.path));
        if (entry) {
          remove(entry);
        }

        break;
      }

      case "delete": {
        const entry = entries.find(
          (e) => e.id === operation.id && !removed.has(e),
        );

        if (!entry) {
          throw new MedusaError(
            MedusaError.Types.NOT_FOUND,
            `Redirect with id: ${operation.id} was not found`,
          );
        }

        remove(entry);
        break;
      }

      case "update": {
        const entry = entries.find(
          (e) => e.id === operation.id && !removed.has(e),
        );

        if (!entry) {
          throw new MedusaError(
            MedusaError.Types.NOT_FOUND,
            `Redirect with id: ${operation.id} was not found`,
          );
        }

        const path =
          operation.path === undefined
            ? entry.path
            : normalizePath(operation.path);

        const owner = byPath.get(path);
        if (owner && owner !== entry) {
          throw duplicate(path);
        }

        byPath.delete(entry.path);
        entry.status_code = operation.status_code ?? entry.status_code;
        if (operation.metadata !== undefined) {
          entry.metadata = operation.metadata;
        }

        write(entry, path, operation.target ?? entry.target, false);
        break;
      }

      default: {
        const path = normalizePath(operation.path);
        const isLive = operation.action === "rename";
        const current = byPath.get(path);

        if (current && operation.action === "create") {
          throw duplicate(path);
        }

        const entry: Entry = current ?? {
          path,
          target: "",
          status_code: DEFAULT_STATUS_CODE,
        };

        const previous = { ...entry };

        if (operation.status_code !== undefined) {
          entry.status_code = operation.status_code;
        }

        if ("metadata" in operation && operation.metadata !== undefined) {
          entry.metadata = operation.metadata;
        }

        if (!current) {
          entries.push(entry);
        }

        if (!write(entry, path, operation.target, isLive)) {
          // Nothing to redirect: an existing entry stays as it was.
          Object.assign(entry, previous);
          if (!current) {
            entries.splice(entries.indexOf(entry), 1);
          }
        }
      }
    }
  }

  const original = new Map(existing.map((record) => [record.id, record]));
  const changes: RedirectChanges = {
    create: [],
    update: [],
    delete: [],
    paths: [...new Set(written)].filter((path) => byPath.has(path)),
  };

  for (const entry of entries) {
    if (removed.has(entry)) {
      if (entry.id) {
        changes.delete.push(entry.id);
      }

      continue;
    }

    const { id, path, target, status_code, metadata } = entry;
    const withMetadata = metadata === undefined ? {} : { metadata };

    if (!id) {
      changes.create.push({ path, target, status_code, ...withMetadata });
      continue;
    }

    const before = original.get(id)!;
    if (
      before.path !== path ||
      before.target !== target ||
      before.status_code !== status_code ||
      metadata !== undefined
    ) {
      changes.update.push({ id, path, target, status_code, ...withMetadata });
    }
  }

  return changes;
};
