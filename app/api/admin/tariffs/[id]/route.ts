import type { NextRequest } from "next/server";
import { commerceHandlers } from "@/lib/server/modules/commerce/handlers";

export async function PATCH(
  request: NextRequest,
  context: RouteContext<"/api/admin/tariffs/[id]">,
): Promise<Response> {
  const { id } = await context.params;
  return commerceHandlers.updateTariff(id)(request);
}
