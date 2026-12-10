import type { HandleEntity } from "../modules/redirect/types";

// The workflow events of the records whose handles the plugin tracks.
const EVENTS: Record<HandleEntity, string> = {
  product: "product",
  product_category: "product-category",
  product_collection: "product-collection",
};

export const HANDLE_ENTITIES = Object.keys(EVENTS) as HandleEntity[];

export const HANDLE_EVENTS = HANDLE_ENTITIES.flatMap((entity) =>
  ["created", "updated", "deleted"].map(
    (action) => `${EVENTS[entity]}.${action}`,
  ),
);

/** "product-category.updated" -> { entity: "product_category", created: false } */
export const handleEventInput = (
  name: string,
): { entity: HandleEntity; created: boolean } | null => {
  const [prefix, action] = name.split(".");
  const entity = HANDLE_ENTITIES.find((e) => EVENTS[e] === prefix);

  return entity && action ? { entity, created: action === "created" } : null;
};

/** `{ id }` or `{ id: [...] }` -> ids */
export const eventIds = (data: unknown): string[] => {
  const id = (data as { id?: unknown } | null)?.id;

  return ([] as unknown[])
    .concat(id ?? [])
    .filter((value): value is string => typeof value === "string" && !!value);
};
