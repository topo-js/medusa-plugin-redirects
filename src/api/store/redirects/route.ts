import type {
  MedusaResponse,
  MedusaStoreRequest,
} from "@medusajs/framework/http";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import type { GetStoreRedirectsSchemaType } from "./validators";

// The storefront looks a request's path up here (?path=/old-page), or loads
// every redirect page by page; see the plugin's /storefront helper.
export const GET = async (
  req: MedusaStoreRequest<unknown, GetStoreRedirectsSchemaType>,
  res: MedusaResponse,
) => {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
  const { data: redirects, metadata } = await query.graph({
    entity: "redirect",
    fields: req.queryConfig.fields,
    filters: req.filterableFields,
    pagination: req.queryConfig.pagination,
  });

  res.json({
    redirects,
    count: metadata?.count ?? redirects.length,
    offset: metadata?.skip ?? 0,
    limit: metadata?.take ?? redirects.length,
  });
};
