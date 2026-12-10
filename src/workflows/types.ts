import type { HandleEntity } from "../modules/redirect/types";

export type { HandleEntity };

export type CreateRedirectInput = {
  /** The storefront path to redirect, e.g. "/products/old-shirt". */
  path: string;
  /** A storefront path ("/products/shirt") or an absolute URL. */
  target: string;
  /** 301 (default), 302, 307 or 308. */
  status_code?: number;
  metadata?: Record<string, unknown> | null;
};

export type UpdateRedirectInput = Partial<CreateRedirectInput> & { id: string };

/** One handle change: the record's id, its old and its new handle. */
export type HandleRename = { id: string; from: string; to: string };
