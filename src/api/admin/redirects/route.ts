import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { createRedirectsWorkflow } from "../../../workflows/create-redirects";
import { refetchRedirect } from "./helpers";
import type {
  GetAdminRedirectsSchemaType,
  PostAdminCreateRedirectSchemaType,
} from "./validators";

export const GET = async (
  req: AuthenticatedMedusaRequest<unknown, GetAdminRedirectsSchemaType>,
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

export const POST = async (
  req: AuthenticatedMedusaRequest<PostAdminCreateRedirectSchemaType>,
  res: MedusaResponse,
) => {
  const { additional_data, ...redirect } = req.validatedBody;

  const { result } = await createRedirectsWorkflow(req.scope).run({
    input: { redirects: [redirect], additional_data },
  });

  res.status(201).json({
    redirect: await refetchRedirect(
      result[0].id,
      req.scope,
      req.queryConfig.fields,
    ),
  });
};
