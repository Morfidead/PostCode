import type { NextRequest } from "next/server";
import { companyHandlers } from "@/lib/server/modules/companies/handlers";

export async function POST(
  request: NextRequest,
  context: RouteContext<"/api/companies/[id]/invoices/[invoiceId]/demo-pay">,
) {
  const { id, invoiceId } = await context.params;
  return companyHandlers.payInvoice(id, invoiceId)(request);
}
