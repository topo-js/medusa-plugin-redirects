import {
  type MiddlewareRoute,
  validateAndTransformBody,
  validateAndTransformQuery,
} from "@medusajs/framework/http";
import { adminRedirectQueryConfig } from "./query-config";
import {
  GetAdminRedirectSchema,
  GetAdminRedirectsSchema,
  PostAdminCreateRedirectSchema,
  PostAdminImportRedirectsSchema,
  PostAdminUpdateRedirectSchema,
} from "./validators";

export const adminRedirectRoutesMiddlewares: MiddlewareRoute[] = [
  {
    method: ["GET"],
    matcher: "/admin/redirects",
    middlewares: [
      validateAndTransformQuery(
        GetAdminRedirectsSchema,
        adminRedirectQueryConfig.list,
      ),
    ],
  },
  {
    method: ["POST"],
    matcher: "/admin/redirects",
    middlewares: [
      validateAndTransformBody(PostAdminCreateRedirectSchema),
      validateAndTransformQuery(
        GetAdminRedirectSchema,
        adminRedirectQueryConfig.retrieve,
      ),
    ],
  },
  {
    method: ["POST"],
    matcher: "/admin/redirects/import",
    middlewares: [
      validateAndTransformBody(PostAdminImportRedirectsSchema),
      validateAndTransformQuery(
        GetAdminRedirectSchema,
        adminRedirectQueryConfig.list,
      ),
    ],
  },
  {
    method: ["GET"],
    matcher: "/admin/redirects/:id",
    middlewares: [
      validateAndTransformQuery(
        GetAdminRedirectSchema,
        adminRedirectQueryConfig.retrieve,
      ),
    ],
  },
  {
    method: ["POST"],
    matcher: "/admin/redirects/:id",
    middlewares: [
      validateAndTransformBody(PostAdminUpdateRedirectSchema),
      validateAndTransformQuery(
        GetAdminRedirectSchema,
        adminRedirectQueryConfig.retrieve,
      ),
    ],
  },
];
