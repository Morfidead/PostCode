import type { NextRequest } from "next/server";
import { companyHandlers } from "@/lib/server/modules/companies/handlers";

export async function POST(request: NextRequest, context: RouteContext<"/api/invitations/[token]/accept">) {
  const { token } = await context.params;
  return companyHandlers.acceptInvitation(token)(request);
}
