import { leadHandlers } from "@/lib/server/modules/leads/handlers";

export const GET = leadHandlers.listLeads;
export const POST = leadHandlers.createLead;
