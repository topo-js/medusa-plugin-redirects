import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { upsertRedirectsWorkflow } from "../../../../workflows/upsert-redirects";
import type { PostAdminImportRedirectsSchemaType } from "../validators";

// Creates the redirects, replacing the ones their paths already have (a CSV
// export from another platform, pharmauto's Shopware URLs...).
export const POST = async (
  req: AuthenticatedMedusaRequest<PostAdminImportRedirectsSchemaType>,
  res: MedusaResponse,
) => {
  const { additional_data, redirects } = req.validatedBody;

  const { result } = await upsertRedirectsWorkflow(req.scope).run({
    input: { redirects, additional_data },
  });

  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
  const { data } = await query.graph({
    entity: "redirect",
    fields: req.queryConfig.fields,
    filters: { id: result.map((redirect) => redirect.id) },
  });

  res.json({ redirects: data, count: data.length });
};
