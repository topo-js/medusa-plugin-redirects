import type { AdditionalData } from "@medusajs/framework/types";
import { z } from "@medusajs/framework/zod";
import {
  createFindParams,
  createSelectParams,
  WithAdditionalData,
} from "@medusajs/medusa/api/utils/validators";
import {
  isAbsoluteUrl,
  isRedirectStatusCode,
  normalizePath,
} from "../../../utils/paths";

export const GetAdminRedirectSchema = createSelectParams();

// "/Old-Page/" finds "/old-page": paths are matched as they are stored.
const pathFilter = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((value) =>
    value === undefined
      ? value
      : Array.isArray(value)
        ? value.map(normalizePath)
        : normalizePath(value),
  );

export const GetAdminRedirectsSchema = createFindParams({
  limit: 50,
  offset: 0,
  order: "path",
}).extend({
  q: z.string().optional(),
  id: z.union([z.string(), z.array(z.string())]).optional(),
  path: pathFilter,
});

const path = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .refine((value) => normalizePath(value) !== "/", {
    message: "The home page can't be redirected",
  });

const target = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .refine((value) => !isAbsoluteUrl(value) || URL.canParse(value), {
    message: "Enter a path (/products/shirt) or a full URL (https://…)",
  });

const statusCode = z.number().int().refine(isRedirectStatusCode, {
  message: "Use 301, 302, 307 or 308",
});

export const CreateRedirectSchema = z.object({
  path,
  target,
  status_code: statusCode.optional(),
  metadata: z.record(z.string(), z.unknown()).nullish(),
});

export const UpdateRedirectSchema = CreateRedirectSchema.partial();

// Accept `additional_data`, like core's POST /admin/products. Projects validate
// it with `additionalDataValidator` in their middlewares and read it in the
// `redirectsCreated` / `redirectsUpdated` / `redirectsUpserted` workflow hooks.
export const PostAdminCreateRedirectSchema =
  WithAdditionalData(CreateRedirectSchema);

export const PostAdminUpdateRedirectSchema =
  WithAdditionalData(UpdateRedirectSchema);

export const MAX_IMPORT_ROWS = 5000;

const ImportRedirectsSchema = z.object({
  redirects: z.array(CreateRedirectSchema).min(1).max(MAX_IMPORT_ROWS),
});

export const PostAdminImportRedirectsSchema = WithAdditionalData(
  ImportRedirectsSchema,
);

export type GetAdminRedirectsSchemaType = z.infer<
  typeof GetAdminRedirectsSchema
>;

export type PostAdminCreateRedirectSchemaType = z.infer<
  typeof CreateRedirectSchema
> &
  AdditionalData;

export type PostAdminUpdateRedirectSchemaType = z.infer<
  typeof UpdateRedirectSchema
> &
  AdditionalData;

export type PostAdminImportRedirectsSchemaType = z.infer<
  typeof ImportRedirectsSchema
> &
  AdditionalData;
