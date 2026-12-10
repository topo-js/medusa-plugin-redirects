import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { sdk } from "./sdk";
import type {
  RedirectInput,
  RedirectListResponse,
  RedirectResponse,
} from "./types";

// Every redirect query key starts with this, so one invalidation refreshes them all.
const REDIRECTS = "topojs-redirects";

// Rows per POST /admin/redirects/import request.
const IMPORT_CHUNK = 1000;

export const useRedirects = (query: {
  q?: string;
  limit: number;
  offset: number;
  // "path" or "-path" (descending).
  order?: string;
}) =>
  useQuery({
    queryKey: [REDIRECTS, "list", query],
    queryFn: () =>
      sdk.client.fetch<RedirectListResponse>("/admin/redirects", {
        query: { ...query, q: query.q || undefined },
      }),
    placeholderData: keepPreviousData,
  });

const useInvalidateRedirects = () => {
  const client = useQueryClient();

  return () => client.invalidateQueries({ queryKey: [REDIRECTS] });
};

export const useCreateRedirect = () => {
  const invalidate = useInvalidateRedirects();

  return useMutation({
    mutationFn: (body: RedirectInput) =>
      sdk.client.fetch<RedirectResponse>("/admin/redirects", {
        method: "POST",
        body,
      }),
    onSuccess: invalidate,
  });
};

export const useUpdateRedirect = (id: string) => {
  const invalidate = useInvalidateRedirects();

  return useMutation({
    mutationFn: (body: Partial<RedirectInput>) =>
      sdk.client.fetch<RedirectResponse>(`/admin/redirects/${id}`, {
        method: "POST",
        body,
      }),
    onSuccess: invalidate,
  });
};

export const useDeleteRedirect = () => {
  const invalidate = useInvalidateRedirects();

  return useMutation({
    mutationFn: (id: string) =>
      sdk.client.fetch(`/admin/redirects/${id}`, { method: "DELETE" }),
    onSuccess: invalidate,
  });
};

// Sends the rows in chunks; resolves with how many were saved.
export const useImportRedirects = () => {
  const invalidate = useInvalidateRedirects();

  return useMutation({
    mutationFn: async (redirects: RedirectInput[]) => {
      let saved = 0;
      for (let i = 0; i < redirects.length; i += IMPORT_CHUNK) {
        const { count } = await sdk.client.fetch<{ count: number }>(
          "/admin/redirects/import",
          {
            method: "POST",
            body: { redirects: redirects.slice(i, i + IMPORT_CHUNK) },
            query: { fields: "id" },
          },
        );

        saved += count;
      }

      return saved;
    },
    onSettled: invalidate,
  });
};
