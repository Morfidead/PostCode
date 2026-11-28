import type { NextRequest } from "next/server";
import { commerceHandlers } from "@/lib/server/modules/commerce/handlers";

export async function GET(
  _request: NextRequest,
  context: RouteContext<"/api/tariffs/[id]">,
): Promise<Response> {
  const { id } = await context.params;
  return commerceHandlers.getTariff(id)(_request);
}
