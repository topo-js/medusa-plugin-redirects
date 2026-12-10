import { defineMiddlewares } from "@medusajs/framework/http";
import { adminRedirectRoutesMiddlewares } from "./admin/redirects/middlewares";
import { storeRedirectRoutesMiddlewares } from "./store/redirects/middlewares";

export default defineMiddlewares({
  routes: [
    ...adminRedirectRoutesMiddlewares,
    ...storeRedirectRoutesMiddlewares,
  ],
});
