import type { NextRequest } from "next/server";
import { companyHandlers } from "@/lib/server/modules/companies/handlers";

export async function POST(request: NextRequest, context: RouteContext<"/api/companies/[id]/invitations">) {
  const { id } = await context.params;
  return companyHandlers.createInvitation(id)(request);
}
