import type { MedusaContainer } from "@medusajs/framework/types";
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils";

// Reads a redirect back with the fields the request asked for (?fields=).
export const refetchRedirect = async (
  id: string,
  scope: MedusaContainer,
  fields: string[],
) => {
  const query = scope.resolve(ContainerRegistrationKeys.QUERY);
  const { data } = await query.graph({
    entity: "redirect",
    fields,
    filters: { id },
  });

  if (!data[0]) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Redirect with id: ${id} was not found`,
    );
  }

  return data[0];
};
