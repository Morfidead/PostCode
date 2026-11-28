import { companyRepository } from "./repository";
import { CompanyService } from "./service";

export const companyService = new CompanyService(companyRepository);
