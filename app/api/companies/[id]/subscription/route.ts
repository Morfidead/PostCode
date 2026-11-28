import type { NextRequest } from "next/server";
import { companyHandlers } from "@/lib/server/modules/companies/handlers";

export async function GET(request: NextRequest, context: RouteContext<"/api/companies/[id]/subscription">) {
  const { id } = await context.params;
  return companyHandlers.getSubscription(id)(request);
}

export async function POST(request: NextRequest, context: RouteContext<"/api/companies/[id]/subscription">) {
  const { id } = await context.params;
  return companyHandlers.createSubscription(id)(request);
}

export async function PATCH(request: NextRequest, context: RouteContext<"/api/companies/[id]/subscription">) {
  const { id } = await context.params;
  return companyHandlers.updateSubscription(id)(request);
}
