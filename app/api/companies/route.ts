import { companyHandlers } from "@/lib/server/modules/companies/handlers";

export const GET = companyHandlers.listCompanies;
export const POST = companyHandlers.createCompany;
