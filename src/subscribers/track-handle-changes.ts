import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework";
import { REDIRECT_MODULE } from "../modules/redirect";
import type RedirectModuleService from "../modules/redirect/service";
import {
  eventIds,
  HANDLE_EVENTS,
  handleEventInput,
} from "../utils/handle-events";
import { trackHandleChangesWorkflow } from "../workflows/track-handle-changes";

// When a product, category or collection handle changes (admin, import, sync,
// the ascii-handles plugin), the old URL gets a 301 to the new one.
export default async function trackHandleChangesHandler({
  event: { name, data },
  container,
}: SubscriberArgs<unknown>) {
  const input = handleEventInput(name);
  const ids = eventIds(data);
  if (!input || !ids.length) {
    return;
  }

  const service = container.resolve<RedirectModuleService>(REDIRECT_MODULE);
  if (!(await service.getHandlePathTemplate(input.entity))) {
    return;
  }

  await trackHandleChangesWorkflow(container).run({
    input: { ...input, ids },
  });
}

export const config: SubscriberConfig = {
  event: HANDLE_EVENTS,
  // Explicit id: Medusa otherwise infers it from the function name, which could
  // collide with a project's own subscriber.
  context: { subscriberId: "redirects-track-handle-changes" },
};
