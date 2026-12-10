import {
  type MiddlewareRoute,
  validateAndTransformQuery,
} from "@medusajs/framework/http";
import { storeRedirectQueryConfig } from "./query-config";
import { GetStoreRedirectsSchema } from "./validators";

export const storeRedirectRoutesMiddlewares: MiddlewareRoute[] = [
  {
    method: ["GET"],
    matcher: "/store/redirects",
    middlewares: [
      validateAndTransformQuery(
        GetStoreRedirectsSchema,
        storeRedirectQueryConfig.list,
      ),
    ],
  },
];
