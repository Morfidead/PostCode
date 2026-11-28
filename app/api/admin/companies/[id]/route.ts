import { adminHandlers } from "@/lib/server/modules/admin/handlers";
import type { NextRequest } from "next/server";

export async function GET(
  request: NextRequest,
  context: RouteContext<"/api/admin/companies/[id]">,
) {
  const { id } = await context.params;
  return adminHandlers.getCompany(id)(request);
}
