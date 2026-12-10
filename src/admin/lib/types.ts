export type Redirect = {
  id: string;
  path: string;
  target: string;
  status_code: number;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

export type RedirectInput = {
  path: string;
  target: string;
  status_code?: number;
  metadata?: Record<string, unknown> | null;
};

export type RedirectResponse = { redirect: Redirect };

export type RedirectListResponse = {
  redirects: Redirect[];
  count: number;
  offset: number;
  limit: number;
};
