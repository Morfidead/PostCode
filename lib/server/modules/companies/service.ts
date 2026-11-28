import { randomBytes } from "node:crypto";
import { ApiError } from "../../http/api";
import { hashSessionToken } from "../../auth/session-cookie";
import type {
  AddEmployeeInput,
  CreateCompanyInput,
  CreateCompanySubscriptionInput,
  CreateCompanyTariffInput,
  CreateInvoiceInput,
  DemoInvoicePaymentInput,
  InviteEmployeeInput,
  RecordUsageInput,
  UpdateCompanyInput,
  UpdateCompanySubscriptionInput,
  UpdateCompanyTariffInput,
  UpdateEmployeeInput,
} from "./schemas";
import { CompanyConflictError } from "./service-errors";
import type { CompanyRepository } from "./types";

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export class CompanyService {
  constructor(
    private readonly repository: CompanyRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  listCompanies(userId: string) {
    return this.repository.listCompanies(userId);
  }

  createCompany(userId: string, input: CreateCompanyInput) {
    return this.repository.createCompany({ ...input, createdByUserId: userId }, this.clock())
      .catch((error: unknown) => {
        if (error instanceof CompanyConflictError) throw conflict(error);
        throw error;
      });
  }

  async getCompany(companyId: string) {
    const company = await this.repository.getCompany(companyId);
    if (!company) throw new ApiError(404, "COMPANY_NOT_FOUND", "Компания не найдена.");
    return company;
  }

  async updateCompany(companyId: string, input: UpdateCompanyInput) {
    let company;
    try {
      company = await this.repository.updateCompany(companyId, input);
    } catch (error) {
      if (error instanceof CompanyConflictError) throw conflict(error);
      throw error;
    }
    if (!company) throw new ApiError(404, "COMPANY_NOT_FOUND", "Компания не найдена.");
    return company;
  }

  listEmployees(companyId: string) {
    return this.repository.listEmployees(companyId);
  }

  async addEmployee(companyId: string, input: AddEmployeeInput) {
    const employee = await this.repository.addEmployee(companyId, input, this.clock());
    if (!employee) {
      throw new ApiError(404, "USER_NOT_FOUND", "Пользователь не найден или недоступен.");
    }
    return employee;
  }

  async createInvitation(
    companyId: string,
    inviterUserId: string,
    input: InviteEmployeeInput,
  ) {
    const token = randomBytes(32).toString("base64url");
    try {
      const employee = await this.repository.createInvitation(
        companyId,
        inviterUserId,
        input,
        hashSessionToken(token),
        new Date(this.clock().getTime() + INVITATION_TTL_MS),
        this.clock(),
      );
      return { employee, token, expiresInSeconds: INVITATION_TTL_MS / 1000 };
    } catch (error) {
      if (error instanceof CompanyConflictError) throw conflict(error);
      throw error;
    }
  }

  async acceptInvitation(userId: string, email: string, token: string) {
    const employee = await this.repository.acceptInvitation(
      userId,
      email.toLowerCase(),
      hashSessionToken(token),
      this.clock(),
    );
    if (!employee) {
      throw new ApiError(404, "INVITATION_NOT_FOUND", "Приглашение недействительно или истекло.");
    }
    return employee;
  }

  async updateEmployee(companyId: string, employeeId: string, input: UpdateEmployeeInput) {
    try {
      const employee = await this.repository.updateEmployee(companyId, employeeId, input);
      if (!employee) throw new ApiError(404, "EMPLOYEE_NOT_FOUND", "Сотрудник не найден.");
      return employee;
    } catch (error) {
      if (error instanceof CompanyConflictError) throw conflict(error);
      throw error;
    }
  }

  async removeEmployee(companyId: string, employeeId: string) {
    try {
      const employee = await this.repository.removeEmployee(companyId, employeeId, this.clock());
      if (!employee) throw new ApiError(404, "EMPLOYEE_NOT_FOUND", "Сотрудник не найден.");
      return employee;
    } catch (error) {
      if (error instanceof CompanyConflictError) throw conflict(error);
      throw error;
    }
  }

  listCompanyTariffs() {
    return this.repository.listCompanyTariffs(this.clock());
  }

  listAdminCompanyTariffs() {
    return this.repository.listAdminCompanyTariffs();
  }

  async createCompanyTariff(input: CreateCompanyTariffInput) {
    try {
      return await this.repository.createCompanyTariff(input, this.clock());
    } catch (error) {
      if (error instanceof CompanyConflictError) throw conflict(error);
      throw error;
    }
  }

  async updateCompanyTariff(id: string, input: UpdateCompanyTariffInput) {
    try {
      const tariff = await this.repository.updateCompanyTariff(id, input, this.clock());
      if (!tariff) throw new ApiError(404, "TARIFF_NOT_FOUND", "Корпоративный тариф не найден.");
      return tariff;
    } catch (error) {
      if (error instanceof CompanyConflictError) throw conflict(error);
      throw error;
    }
  }

  getSubscription(companyId: string) {
    return this.repository.getCurrentSubscription(companyId, this.clock());
  }

  getSubscriptionHistory(companyId: string) {
    return this.repository.listSubscriptionHistory(companyId);
  }

  async createSubscription(companyId: string, input: CreateCompanySubscriptionInput) {
    try {
      const subscription = await this.repository.createSubscription(
        companyId,
        input.tariffId,
        this.clock(),
      );
      if (!subscription) {
        throw new ApiError(404, "TARIFF_NOT_AVAILABLE", "Корпоративный тариф недоступен.");
      }
      return subscription;
    } catch (error) {
      if (error instanceof CompanyConflictError) throw conflict(error);
      throw error;
    }
  }

  async updateSubscription(companyId: string, input: UpdateCompanySubscriptionInput) {
    try {
      const subscription = await this.repository.updateSubscription(companyId, input, this.clock());
      if (!subscription) throw new ApiError(404, "SUBSCRIPTION_NOT_FOUND", "Корпоративная подписка не найдена.");
      return subscription;
    } catch (error) {
      if (error instanceof CompanyConflictError) throw conflict(error);
      throw error;
    }
  }

  getLimits(companyId: string) {
    return this.repository.getLimits(companyId, this.clock());
  }

  async getUsage(companyId: string, from?: Date, to?: Date) {
    const end = to ?? this.clock();
    const start = from ?? new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
    const [shipments, limits] = await Promise.all([
      this.repository.listUsage(companyId, start, end),
      this.repository.getLimits(companyId, this.clock()),
    ]);
    return { from: start, to: end, shipments, limits };
  }

  async recordUsage(companyId: string, userId: string, input: RecordUsageInput) {
    try {
      const shipment = await this.repository.recordUsage(companyId, userId, input, this.clock());
      if (!shipment) {
        throw new ApiError(409, "USAGE_LIMIT_UNAVAILABLE", "Нет действующей подписки или настроенного лимита.");
      }
      return shipment;
    } catch (error) {
      if (error instanceof CompanyConflictError) throw conflict(error);
      throw error;
    }
  }

  async listInvoices(companyId: string) {
    return this.repository.listInvoices(companyId, this.clock());
  }

  async createInvoice(companyId: string, input: CreateInvoiceInput) {
    try {
      const invoice = await this.repository.createInvoice(companyId, input, this.clock());
      if (!invoice) {
        throw new ApiError(409, "INVOICE_UNAVAILABLE", "Нужна подписка с заданной корпоративной ценой.");
      }
      return invoice;
    } catch (error) {
      if (error instanceof CompanyConflictError) throw conflict(error);
      throw error;
    }
  }

  async getInvoice(companyId: string, invoiceId: string) {
    const invoice = await this.repository.getInvoice(companyId, invoiceId, this.clock());
    if (!invoice) throw new ApiError(404, "INVOICE_NOT_FOUND", "Счёт не найден.");
    return withPrintableInvoice(invoice);
  }

  async payInvoice(
    companyId: string,
    invoiceId: string,
    userId: string,
    input: DemoInvoicePaymentInput,
  ) {
    try {
      const result = await this.repository.payInvoice(
        companyId,
        invoiceId,
        userId,
        input.idempotencyKey,
        this.clock(),
      );
      if (!result) throw new ApiError(404, "INVOICE_NOT_FOUND", "Счёт не найден.");
      return { ...result, demoOnly: true, realPaymentProcessed: false };
    } catch (error) {
      if (error instanceof CompanyConflictError) throw conflict(error);
      throw error;
    }
  }

  async getReport(companyId: string, from?: Date, to?: Date) {
    const end = to ?? this.clock();
    const start = from ?? new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
    return {
      from: start,
      to: end,
      ...(await this.repository.getReport(companyId, start, end, this.clock())),
    };
  }
}

function conflict(error: CompanyConflictError): ApiError {
  return new ApiError(409, error.code, error.message);
}

function withPrintableInvoice<T extends {
  number: string;
  status: string;
  amountKopecks: bigint | null;
  currency: string;
  description: string;
  periodStart: Date;
  periodEnd: Date;
  dueAt: Date | null;
  company: { legalName: string; inn: string | null; kpp: string | null; legalAddress: string | null };
  lines: Array<{ description: string; quantity: bigint; unitPriceKopecks: bigint; amountKopecks: bigint }>;
}>(invoice: T) {
  return {
    ...invoice,
    printable: {
      title: "Счёт на оплату · DEMO",
      company: invoice.company,
      number: invoice.number,
      status: invoice.status,
      description: invoice.description,
      periodStart: invoice.periodStart,
      periodEnd: invoice.periodEnd,
      dueAt: invoice.dueAt,
      lines: invoice.lines,
      amountKopecks: invoice.amountKopecks,
      currency: invoice.currency,
      realPaymentProcessed: false,
    },
  };
}
