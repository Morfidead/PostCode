import type { Prisma } from "../../../../generated/prisma/client";
import type {
  CompanyRole,
  CompanyStatus,
  CompanyLimitMetric,
  LimitPolicy,
  ShipmentType,
  SubscriptionStatus,
  InvoiceStatus,
  PaymentStatus,
  DemoPaymentScenario,
  BillingPeriod,
} from "../../../../generated/prisma/client";
import type {
  AddEmployeeInput,
  CreateCompanyInput,
  CreateCompanyTariffInput,
  CreateInvoiceInput,
  InviteEmployeeInput,
  RecordUsageInput,
  UpdateCompanyInput,
  UpdateCompanyTariffInput,
  UpdateEmployeeInput,
  UpdateCompanySubscriptionInput,
} from "./schemas";

export type CompanyRecord = Prisma.CompanyGetPayload<{
  select: {
    id: true;
    legalName: true;
    inn: true;
    kpp: true;
    legalAddress: true;
    contactEmail: true;
    contactPhone: true;
    status: true;
    createdByUserId: true;
    createdAt: true;
    updatedAt: true;
  };
}>;

export type CompanyListRecord = {
  employeeId: string;
  role: CompanyRole;
  company: CompanyRecord;
};

export type EmployeeRecord = Prisma.CompanyEmployeeGetPayload<{
  select: {
    id: true;
    companyId: true;
    userId: true;
    email: true;
    role: true;
    status: true;
    invitationExpiresAt: true;
    joinedAt: true;
    createdAt: true;
    updatedAt: true;
    user: { select: { id: true; email: true; fullName: true } };
    invitedBy: { select: { id: true; email: true; fullName: true } };
  };
}>;

export type CompanyTariffRecord = Prisma.TariffGetPayload<{
  include: { limits: true };
}>;

export type CompanySubscriptionRecord = Prisma.CompanySubscriptionGetPayload<{
  include: { tariff: { include: { limits: true } }; limits: true };
}>;

export type CompanyLimitRecord = Prisma.CompanyLimitGetPayload<Record<string, never>>;

export type InvoiceRecord = Prisma.InvoiceGetPayload<{
  include: {
    lines: true;
    company: {
      select: {
        id: true;
        legalName: true;
        inn: true;
        kpp: true;
        legalAddress: true;
      };
    };
  };
}>;

export type InvoicePaymentRecord = {
  id: string;
  invoiceId: string;
  status: PaymentStatus;
  demoScenario: DemoPaymentScenario | null;
  amountKopecks: bigint;
  currency: string;
  demoOnly: boolean;
  completedAt: Date | null;
  createdAt: Date;
};

export type UsageRecord = Prisma.ShipmentGetPayload<{
  select: {
    id: true;
    companyId: true;
    companySubscriptionId: true;
    companyEmployeeId: true;
    type: true;
    units: true;
    idempotencyKey: true;
    occurredAt: true;
    createdAt: true;
  };
}>;

export type CompanyReportRecord = {
  employeeCount: number;
  shipmentCount: number;
  usageByType: Array<{ type: ShipmentType; units: bigint }>;
  paidAmountKopecks: bigint;
  demoPaidAmountKopecks: bigint;
  invoices: Array<{ id: string; number: string; amountKopecks: bigint | null; status: InvoiceStatus; createdAt: Date }>;
  limits: CompanyLimitRecord[];
  employeeActivity: Array<{ employee: EmployeeRecord; shipmentCount: number; units: bigint }>;
  subscription: CompanySubscriptionRecord | null;
};

export type CreateCompanyData = CreateCompanyInput & {
  createdByUserId: string;
};

export type CompanyRepository = {
  listCompanies(userId: string): Promise<CompanyListRecord[]>;
  createCompany(data: CreateCompanyData, now: Date): Promise<CompanyRecord>;
  getCompany(companyId: string): Promise<CompanyRecord | null>;
  updateCompany(companyId: string, data: UpdateCompanyInput): Promise<CompanyRecord | null>;
  listEmployees(companyId: string): Promise<EmployeeRecord[]>;
  addEmployee(companyId: string, data: AddEmployeeInput, now: Date): Promise<EmployeeRecord | null>;
  createInvitation(
    companyId: string,
    inviterUserId: string,
    data: InviteEmployeeInput,
    tokenHash: string,
    expiresAt: Date,
    now: Date,
  ): Promise<EmployeeRecord>;
  acceptInvitation(userId: string, email: string, tokenHash: string, now: Date): Promise<EmployeeRecord | null>;
  updateEmployee(companyId: string, employeeId: string, data: UpdateEmployeeInput): Promise<EmployeeRecord | null>;
  removeEmployee(companyId: string, employeeId: string, now: Date): Promise<EmployeeRecord | null>;
  listCompanyTariffs(now: Date): Promise<CompanyTariffRecord[]>;
  listAdminCompanyTariffs(): Promise<CompanyTariffRecord[]>;
  createCompanyTariff(data: CreateCompanyTariffInput, now: Date): Promise<CompanyTariffRecord>;
  updateCompanyTariff(id: string, data: UpdateCompanyTariffInput, now: Date): Promise<CompanyTariffRecord | null>;
  getCurrentSubscription(companyId: string, now: Date): Promise<CompanySubscriptionRecord | null>;
  listSubscriptionHistory(companyId: string): Promise<CompanySubscriptionRecord[]>;
  createSubscription(companyId: string, tariffId: string, now: Date): Promise<CompanySubscriptionRecord | null>;
  updateSubscription(
    companyId: string,
    data: UpdateCompanySubscriptionInput,
    now: Date,
  ): Promise<CompanySubscriptionRecord | null>;
  getLimits(companyId: string, now: Date): Promise<CompanyLimitRecord[]>;
  listUsage(companyId: string, from: Date, to: Date): Promise<UsageRecord[]>;
  recordUsage(companyId: string, userId: string, data: RecordUsageInput, now: Date): Promise<UsageRecord | null>;
  listInvoices(companyId: string, now: Date): Promise<InvoiceRecord[]>;
  createInvoice(companyId: string, data: CreateInvoiceInput, now: Date): Promise<InvoiceRecord | null>;
  getInvoice(companyId: string, invoiceId: string, now: Date): Promise<InvoiceRecord | null>;
  payInvoice(
    companyId: string,
    invoiceId: string,
    userId: string,
    idempotencyKey: string,
    now: Date,
  ): Promise<{ invoice: InvoiceRecord; payment: InvoicePaymentRecord } | null>;
  getReport(companyId: string, from: Date, to: Date, now: Date): Promise<CompanyReportRecord>;
};

export type CompanyPatch = UpdateCompanyInput;
export type CompanyCreateRequest = CreateCompanyInput;
export type CompanySubscriptionStatus = SubscriptionStatus;
export type CompanyStatusValue = CompanyStatus;
export type CompanyMetric = CompanyLimitMetric;
export type CompanyPolicy = LimitPolicy;
export type CompanyBillingPeriod = BillingPeriod;
