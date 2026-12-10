import { z } from "@medusajs/framework/zod";
import { createFindParams } from "@medusajs/medusa/api/utils/validators";
import { normalizePath } from "../../../utils/paths";

// ?path=/Old-Page/ finds the redirect stored as "/old-page".
export const GetStoreRedirectsSchema = createFindParams({
  limit: 100,
  offset: 0,
  order: "path",
}).extend({
  path: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((value) =>
      value === undefined
        ? value
        : Array.isArray(value)
          ? value.map(normalizePath)
          : normalizePath(value),
    ),
});

export type GetStoreRedirectsSchemaType = z.infer<
  typeof GetStoreRedirectsSchema
>;
