import type { NextRequest } from "next/server";
import { companyHandlers } from "@/lib/server/modules/companies/handlers";

export async function GET(
  request: NextRequest,
  context: RouteContext<"/api/companies/[id]/invoices/[invoiceId]">,
) {
  const { id, invoiceId } = await context.params;
  return companyHandlers.getInvoice(id, invoiceId)(request);
}
