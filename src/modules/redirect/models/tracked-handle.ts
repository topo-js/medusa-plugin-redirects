import { model } from "@medusajs/framework/utils";

// The last handle the plugin saw for a product, category or collection. When a
// `*.updated` event brings a different handle, the old URL gets a redirect to
// the new one.
const TrackedHandle = model
  .define(
    { name: "tracked_handle", tableName: "topojs_tracked_handle" },
    {
      id: model.id({ prefix: "trkhdl" }).primaryKey(),
      // product, product_category or product_collection
      entity: model.text(),
      entity_id: model.text(),
      handle: model.text(),
    },
  )
  .indexes([
    {
      name: "IDX_topojs_tracked_handle_entity_entity_id_unique",
      on: ["entity", "entity_id"],
      unique: true,
      where: "deleted_at IS NULL",
    },
  ]);

export default TrackedHandle;
