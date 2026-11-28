import type { NextRequest } from "next/server";
import { commerceHandlers } from "@/lib/server/modules/commerce/handlers";

export async function POST(
  request: NextRequest,
  context: RouteContext<"/api/bonuses/[id]/activate">,
): Promise<Response> {
  const { id } = await context.params;
  return commerceHandlers.activateBonus(id)(request);
}
