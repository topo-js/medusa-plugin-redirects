import { eventIds, HANDLE_EVENTS, handleEventInput } from "../handle-events";

describe("handle events", () => {
  it("lists the created, updated and deleted events", () => {
    expect(HANDLE_EVENTS).toEqual([
      "product.created",
      "product.updated",
      "product.deleted",
      "product-category.created",
      "product-category.updated",
      "product-category.deleted",
      "product-collection.created",
      "product-collection.updated",
      "product-collection.deleted",
    ]);
  });

  it("maps an event to its entity", () => {
    expect(handleEventInput("product-category.created")).toEqual({
      entity: "product_category",
      created: true,
    });
    expect(handleEventInput("product.updated")).toEqual({
      entity: "product",
      created: false,
    });
    expect(handleEventInput("product-variant.updated")).toBeNull();
  });

  it("reads one or many ids", () => {
    expect(eventIds({ id: "prod_1" })).toEqual(["prod_1"]);
    expect(eventIds({ id: ["prod_1", "prod_2"] })).toEqual([
      "prod_1",
      "prod_2",
    ]);
    expect(eventIds({})).toEqual([]);
    expect(eventIds(null)).toEqual([]);
  });
});
