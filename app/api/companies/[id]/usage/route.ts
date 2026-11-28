import type { NextRequest } from "next/server";
import { companyHandlers } from "@/lib/server/modules/companies/handlers";

export async function GET(request: NextRequest, context: RouteContext<"/api/companies/[id]/usage">) {
  const { id } = await context.params;
  return companyHandlers.getUsage(id)(request);
}

export async function POST(request: NextRequest, context: RouteContext<"/api/companies/[id]/usage">) {
  const { id } = await context.params;
  return companyHandlers.recordUsage(id)(request);
}
