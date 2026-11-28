import type { NextRequest } from "next/server";
import { companyHandlers } from "@/lib/server/modules/companies/handlers";

export async function GET(request: NextRequest, context: RouteContext<"/api/companies/[id]/reports">) {
  const { id } = await context.params;
  return companyHandlers.getReport(id)(request);
}
