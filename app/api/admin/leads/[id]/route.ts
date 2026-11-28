import { leadHandlers } from "@/lib/server/modules/leads/handlers";
import type { NextRequest } from "next/server";

export async function PATCH(
  request: NextRequest,
  context: RouteContext<"/api/admin/leads/[id]">,
) {
  const { id } = await context.params;
  return leadHandlers.updateLead(id)(request);
}
