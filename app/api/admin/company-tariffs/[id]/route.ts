import type { NextRequest } from "next/server";
import { companyHandlers } from "@/lib/server/modules/companies/handlers";

export async function PATCH(request: NextRequest, context: RouteContext<"/api/admin/company-tariffs/[id]">) {
  const { id } = await context.params;
  return companyHandlers.updateCompanyTariff(id)(request);
}
