import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { deleteRedirectsWorkflow } from "../../../../workflows/delete-redirects";
import { updateRedirectsWorkflow } from "../../../../workflows/update-redirects";
import { refetchRedirect } from "../helpers";
import type { PostAdminUpdateRedirectSchemaType } from "../validators";

export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) => {
  const redirect = await refetchRedirect(
    req.params.id,
    req.scope,
    req.queryConfig.fields,
  );

  res.json({ redirect });
};

export const POST = async (
  req: AuthenticatedMedusaRequest<PostAdminUpdateRedirectSchemaType>,
  res: MedusaResponse,
) => {
  const { additional_data, ...update } = req.validatedBody;

  await updateRedirectsWorkflow(req.scope).run({
    input: { redirects: [{ id: req.params.id, ...update }], additional_data },
  });

  const redirect = await refetchRedirect(
    req.params.id,
    req.scope,
    req.queryConfig.fields,
  );

  res.json({ redirect });
};

export const DELETE = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) => {
  await deleteRedirectsWorkflow(req.scope).run({
    input: { ids: [req.params.id] },
  });

  res.json({ id: req.params.id, object: "redirect", deleted: true });
};
