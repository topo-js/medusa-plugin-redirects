export const defaultStoreRedirectFields = ["path", "target", "status_code"];

export const storeRedirectQueryConfig = {
  list: {
    defaults: defaultStoreRedirectFields,
    allowed: ["id", ...defaultStoreRedirectFields],
    isList: true,
  },
};
