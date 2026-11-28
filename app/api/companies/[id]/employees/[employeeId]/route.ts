import type { NextRequest } from "next/server";
import { companyHandlers } from "@/lib/server/modules/companies/handlers";

export async function PATCH(
  request: NextRequest,
  context: RouteContext<"/api/companies/[id]/employees/[employeeId]">,
) {
  const { id, employeeId } = await context.params;
  return companyHandlers.updateEmployee(id, employeeId)(request);
}

export async function DELETE(
  request: NextRequest,
  context: RouteContext<"/api/companies/[id]/employees/[employeeId]">,
) {
  const { id, employeeId } = await context.params;
  return companyHandlers.removeEmployee(id, employeeId)(request);
}
