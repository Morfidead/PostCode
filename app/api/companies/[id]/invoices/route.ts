import type { NextRequest } from "next/server";
import { companyHandlers } from "@/lib/server/modules/companies/handlers";

export async function GET(request: NextRequest, context: RouteContext<"/api/companies/[id]/invoices">) {
  const { id } = await context.params;
  return companyHandlers.listInvoices(id)(request);
}

export async function POST(request: NextRequest, context: RouteContext<"/api/companies/[id]/invoices">) {
  const { id } = await context.params;
  return companyHandlers.createInvoice(id)(request);
}
