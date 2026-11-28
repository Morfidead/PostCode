import type { NextRequest } from "next/server";
import { companyHandlers } from "@/lib/server/modules/companies/handlers";

export async function GET(request: NextRequest, context: RouteContext<"/api/companies/[id]">) {
  const { id } = await context.params;
  return companyHandlers.getCompany(id)(request);
}

export async function PATCH(request: NextRequest, context: RouteContext<"/api/companies/[id]">) {
  const { id } = await context.params;
  return companyHandlers.updateCompany(id)(request);
}
