export const defaultAdminRedirectFields = [
  "id",
  "path",
  "target",
  "status_code",
  "metadata",
  "created_at",
  "updated_at",
];

export const adminRedirectQueryConfig = {
  retrieve: { defaults: defaultAdminRedirectFields, isList: false },
  list: { defaults: defaultAdminRedirectFields, isList: true },
};
