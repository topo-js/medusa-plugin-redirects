import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { REDIRECT_MODULE } from "../modules/redirect";
import type RedirectModuleService from "../modules/redirect/service";
import { HANDLE_ENTITIES } from "../utils/handle-events";

const PAGE_SIZE = 500;

// Runs once on `medusa db:migrate`: records the handles of the products,
// categories and collections created before the plugin was installed, so their
// first handle change gets a redirect too.
export default async function redirectsTrackHandles({
  container,
}: {
  container: MedusaContainer;
}) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const service = container.resolve<RedirectModuleService>(REDIRECT_MODULE);

  for (const entity of HANDLE_ENTITIES) {
    if (!(await service.getHandlePathTemplate(entity))) {
      continue;
    }

    for (let skip = 0; ; skip += PAGE_SIZE) {
      const { data } = (await query.graph({
        entity,
        fields: ["id", "handle"],
        pagination: { skip, take: PAGE_SIZE, order: { id: "ASC" } },
      })) as { data: { id: string; handle: string | null }[] };

      const records = data.filter((r) => r.handle);
      if (records.length) {
        const tracked = await service.listTrackedHandles(
          { entity, entity_id: records.map((r) => r.id) },
          { select: ["entity_id"], take: null },
        );

        const known = new Set(tracked.map((t) => t.entity_id));
        const fresh = records.filter((r) => !known.has(r.id));

        if (fresh.length) {
          await service.createTrackedHandles(
            fresh.map((r) => ({ entity, entity_id: r.id, handle: r.handle! })),
          );
        }
      }

      if (data.length < PAGE_SIZE) {
        break;
      }
    }
  }
}
