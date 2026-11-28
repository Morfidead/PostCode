import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import {
  BillingPeriod,
  CompanyEmployeeStatus,
  CompanyLimitMetric,
  CompanyRole,
  CompanyStatus,
  DemoPaymentScenario,
  InvoiceStatus,
  LimitPolicy,
  PaymentStatus,
  ShipmentType,
  SubscriptionStatus,
  TariffScope,
  UserRole,
  UserStatus,
} from "../generated/prisma/client";
import { ApiError } from "../lib/server/http/api";
import { createCompanyHandlers } from "../lib/server/modules/companies/handlers";
import { CompanyService } from "../lib/server/modules/companies/service";
import { CompanyConflictError } from "../lib/server/modules/companies/service-errors";
import type {
  CompanyRecord,
  CompanyRepository,
  CompanyReportRecord,
  CompanySubscriptionRecord,
  CompanyTariffRecord,
  EmployeeRecord,
  InvoicePaymentRecord,
  InvoiceRecord,
  UsageRecord,
} from "../lib/server/modules/companies/types";
import type { AuthContext, AuthOperations, CompanyMembershipRecord, PublicUser } from "../lib/server/modules/users/types";

const companyId = "41000000-0000-4000-8000-000000000001";
const otherCompanyId = "41000000-0000-4000-8000-000000000002";
const employeeId = "51000000-0000-4000-8000-000000000001";
const invoiceId = "61000000-0000-4000-8000-000000000001";
const tariffId = "21000000-0000-4000-8000-000000000001";
const actorId = "11000000-0000-4000-8000-000000000001";
const sessionToken = "b".repeat(43);
const now = new Date("2026-11-28T12:00:00.000Z");

function companyRecord(id = companyId): CompanyRecord {
  return {
    id,
    legalName: "Синтетическая компания",
    inn: null,
    kpp: null,
    legalAddress: null,
    contactEmail: null,
    contactPhone: null,
    status: CompanyStatus.ACTIVE,
    createdByUserId: actorId,
    createdAt: now,
    updatedAt: now,
  };
}

function employeeRecord(
  role: CompanyRole = CompanyRole.COMPANY_EMPLOYEE,
  status: CompanyEmployeeStatus = CompanyEmployeeStatus.ACTIVE,
): EmployeeRecord {
  return {
    id: employeeId,
    companyId,
    userId: actorId,
    email: "worker@example.invalid",
    role,
    status,
    invitationExpiresAt: null,
    joinedAt: now,
    createdAt: now,
    updatedAt: now,
    user: {
      id: actorId,
      email: "worker@example.invalid",
      fullName: "Demo Worker",
    },
    invitedBy: null,
  };
}

function tariffRecord(): CompanyTariffRecord {
  return {
    id: tariffId,
    code: "company-demo",
    version: 1,
    name: "Демо-тариф",
    description: "Демонстрационные условия.",
    scope: TariffScope.COMPANY,
    priceKopecks: 25000n,
    currency: "RUB",
    billingPeriod: BillingPeriod.MONTH,
    active: true,
    demoOnly: true,
    startsAt: now,
    endsAt: null,
    createdAt: now,
    updatedAt: now,
    limits: [
      CompanyLimitMetric.SHIPMENTS,
      CompanyLimitMetric.PARCELS,
      CompanyLimitMetric.ADDITIONAL_SERVICES,
      CompanyLimitMetric.EMPLOYEES,
    ].map((metric, index) => ({
      id: `71000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      tariffId,
      metric,
      policy: LimitPolicy.HARD,
      maxUnits: metric === CompanyLimitMetric.EMPLOYEES ? 10n : 100n,
      createdAt: now,
      updatedAt: now,
    })),
  };
}

function subscriptionRecord(): CompanySubscriptionRecord {
  const tariff = tariffRecord();
  return {
    id: "81000000-0000-4000-8000-000000000001",
    companyId,
    tariffId,
    status: SubscriptionStatus.ACTIVE,
    billingPeriod: BillingPeriod.MONTH,
    priceKopecks: 25000n,
    currency: "RUB",
    seatCount: 10,
    startedAt: now,
    currentPeriodStart: now,
    currentPeriodEnd: new Date("2026-12-28T12:00:00.000Z"),
    cancelledAt: null,
    demoOnly: true,
    createdAt: now,
    updatedAt: now,
    tariff,
    limits: [],
  };
}

function invoiceRecord(status: InvoiceStatus = InvoiceStatus.ISSUED): InvoiceRecord {
  return {
    id: invoiceId,
    number: "PC-20261128-DEMO0001",
    companyId,
    companySubscriptionId: subscriptionRecord().id,
    status,
    amountKopecks: 25000n,
    currency: "RUB",
    description: "Демо-счёт",
    periodStart: now,
    periodEnd: new Date("2026-12-28T12:00:00.000Z"),
    issuedAt: now,
    dueAt: null,
    demoOnly: true,
    createdAt: now,
    updatedAt: now,
    lines: [{
      id: "91000000-0000-4000-8000-000000000001",
      invoiceId,
      description: "Демо-тариф",
      quantity: 1n,
      unitPriceKopecks: 25000n,
      amountKopecks: 25000n,
      createdAt: now,
      updatedAt: now,
    }],
    company: {
      id: companyId,
      legalName: "Синтетическая компания",
      inn: null,
      kpp: null,
      legalAddress: null,
    },
  };
}

function paymentRecord(): InvoicePaymentRecord {
  return {
    id: "a1000000-0000-4000-8000-000000000001",
    invoiceId,
    status: PaymentStatus.SUCCEEDED,
    demoScenario: DemoPaymentScenario.SUCCESS,
    amountKopecks: 25000n,
    currency: "RUB",
    demoOnly: true,
    completedAt: now,
    createdAt: now,
  };
}

function usageRecord(input: {
  type: ShipmentType;
  units: bigint;
  idempotencyKey: string;
}): UsageRecord {
  return {
    id: "b1000000-0000-4000-8000-000000000001",
    companyId,
    companySubscriptionId: subscriptionRecord().id,
    companyEmployeeId: employeeId,
    type: input.type,
    units: input.units,
    idempotencyKey: input.idempotencyKey,
    occurredAt: now,
    createdAt: now,
  };
}

const unused = async (): Promise<never> => {
  throw new Error("Unexpected repository call in test.");
};

function createRepository(overrides: Partial<CompanyRepository> = {}): CompanyRepository {
  const base: CompanyRepository = {
    listCompanies: unused,
    createCompany: unused,
    getCompany: unused,
    updateCompany: unused,
    listEmployees: unused,
    addEmployee: unused,
    createInvitation: unused,
    acceptInvitation: unused,
    updateEmployee: unused,
    removeEmployee: unused,
    listCompanyTariffs: unused,
    listAdminCompanyTariffs: unused,
    createCompanyTariff: unused,
    updateCompanyTariff: unused,
    getCurrentSubscription: unused,
    listSubscriptionHistory: unused,
    createSubscription: unused,
    updateSubscription: unused,
    getLimits: unused,
    listUsage: unused,
    recordUsage: unused,
    listInvoices: unused,
    createInvoice: unused,
    getInvoice: unused,
    payInvoice: unused,
    getReport: unused,
  };
  return { ...base, ...overrides };
}

function authFor(membership: CompanyMembershipRecord | null, role = UserRole.USER): AuthOperations {
  const user: PublicUser = {
    id: actorId,
    email: "worker@example.invalid",
    fullName: "Demo Worker",
    firstName: "Demo",
    lastName: "Worker",
    role,
    status: UserStatus.ACTIVE,
    createdAt: now,
  };
  const context: AuthContext = { user, sessionId: "test-session" };
  return {
    register: async () => { throw new Error("Not implemented."); },
    login: async () => { throw new Error("Not implemented."); },
    authenticateToken: async (token) => token === sessionToken ? context : null,
    logout: async () => undefined,
    logoutAll: async () => undefined,
    changePassword: async () => { throw new Error("Not implemented."); },
    updateProfile: async () => user,
    findCompanyMembership: async (_userId, requestedCompanyId) =>
      requestedCompanyId === membership?.companyId ? membership : null,
  };
}

function activeMembership(
  targetCompanyId: string = companyId,
  role: CompanyRole = CompanyRole.COMPANY_ADMIN,
): CompanyMembershipRecord {
  return {
    companyId: targetCompanyId,
    userId: actorId,
    role,
    status: CompanyEmployeeStatus.ACTIVE,
  };
}

function postRequest(path: string, body: unknown): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost",
      Cookie: `postcode_session=${sessionToken}`,
    },
    body: JSON.stringify(body),
  });
}

function patchRequest(path: string, body: unknown): Request {
  return new Request(`http://localhost${path}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost",
      Cookie: `postcode_session=${sessionToken}`,
    },
    body: JSON.stringify(body),
  });
}

test("company creation binds the authenticated user as its creator", async () => {
  let creatorId = "";
  const repository = createRepository({
    createCompany: async (data) => {
      creatorId = data.createdByUserId;
      return companyRecord();
    },
  });
  const service = new CompanyService(repository, () => now);
  const created = await service.createCompany(actorId, { legalName: "Синтетическая компания" });
  assert.equal(creatorId, actorId);
  assert.equal(created.createdByUserId, actorId);
});

test("employee invitations use a one-time hashed token and accept only matching account email", async () => {
  let storedTokenHash = "";
  let acceptedTokenHash = "";
  const repository = createRepository({
    createInvitation: async (_companyId, _inviterId, _input, tokenHash) => {
      storedTokenHash = tokenHash;
      return {
        ...employeeRecord(CompanyRole.COMPANY_EMPLOYEE, CompanyEmployeeStatus.INVITED),
        userId: null,
        user: null,
        invitedBy: {
          id: actorId,
          email: "worker@example.invalid",
          fullName: "Demo Worker",
        },
        invitationExpiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      };
    },
    acceptInvitation: async (_userId, email, tokenHash) => {
      acceptedTokenHash = tokenHash;
      return email === "worker@example.invalid" ? employeeRecord() : null;
    },
  });
  const service = new CompanyService(repository, () => now);
  const invitation = await service.createInvitation(companyId, actorId, {
    email: "worker@example.invalid",
    role: CompanyRole.COMPANY_EMPLOYEE,
  });
  assert.match(invitation.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(storedTokenHash, createHash("sha256").update(invitation.token).digest("hex"));
  assert.notEqual(storedTokenHash, invitation.token);
  const accepted = await service.acceptInvitation(actorId, "worker@example.invalid", invitation.token);
  assert.equal(accepted.id, employeeId);
  assert.equal(acceptedTokenHash, storedTokenHash);
});

test("company membership checks isolate companies and prevent employee admin operations", async () => {
  let updateCalled = false;
  const service = new CompanyService(createRepository({
    updateCompany: async () => {
      updateCalled = true;
      return companyRecord();
    },
    getCompany: async (id) => id === companyId ? companyRecord() : null,
  }), () => now);
  const handlers = createCompanyHandlers({
    service,
    auth: authFor(activeMembership(companyId, CompanyRole.COMPANY_EMPLOYEE)),
    recordEvent: async () => {},
  });

  const foreignCompany = await handlers.getCompany(otherCompanyId)(
    new Request(`http://localhost/api/companies/${otherCompanyId}`, {
      headers: { Cookie: `postcode_session=${sessionToken}` },
    }),
  );
  assert.equal(foreignCompany.status, 403);

  const employeeUpdate = await handlers.updateCompany(companyId)(
    patchRequest(`/api/companies/${companyId}`, { legalName: "Изменённое имя" }),
  );
  assert.equal(employeeUpdate.status, 403);
  assert.equal(updateCalled, false);
});

test("concurrent usage requests cannot exceed a hard limit", async () => {
  let used = 0n;
  let shipmentNumber = 0;
  const service = new CompanyService(createRepository({
    recordUsage: async (_id, _userId, input) => {
      const units = BigInt(input.units);
      if (used + units > 5n) {
        throw new CompanyConflictError("COMPANY_LIMIT_EXCEEDED", "Достигнут лимит.");
      }
      used += units;
      return { ...usageRecord({ ...input, units }), id: `shipment-${++shipmentNumber}` };
    },
  }), () => now);

  const results = await Promise.allSettled([
    service.recordUsage(companyId, actorId, {
      type: ShipmentType.SHIPMENT,
      units: "4",
      idempotencyKey: "usage-request-0001",
    }),
    service.recordUsage(companyId, actorId, {
      type: ShipmentType.SHIPMENT,
      units: "4",
      idempotencyKey: "usage-request-0002",
    }),
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  const rejected = results.find((result) => result.status === "rejected");
  assert.ok(rejected?.status === "rejected");
  assert.ok(rejected.reason instanceof ApiError);
  assert.equal(rejected.reason.code, "COMPANY_LIMIT_EXCEEDED");
  assert.equal(used, 4n);
});

test("invoice creation, demo payment, and reporting expose only company-scoped data", async () => {
  let requestedCompanyId = "";
  let requestedFrom: Date | undefined;
  const invoice = invoiceRecord();
  const report: CompanyReportRecord = {
    employeeCount: 2,
    shipmentCount: 3,
    usageByType: [{ type: ShipmentType.SHIPMENT, units: 3n }],
    paidAmountKopecks: 0n,
    demoPaidAmountKopecks: 25000n,
    invoices: [{
      id: invoiceId,
      number: invoice.number,
      amountKopecks: invoice.amountKopecks,
      status: InvoiceStatus.PAID_DEMO,
      createdAt: now,
    }],
    limits: [{
      id: "c1000000-0000-4000-8000-000000000001",
      companyId,
      companySubscriptionId: subscriptionRecord().id,
      metric: CompanyLimitMetric.SHIPMENTS,
      policy: LimitPolicy.HARD,
      maxUnits: 100n,
      usedUnits: 3n,
      periodStart: now,
      periodEnd: new Date("2026-12-28T12:00:00.000Z"),
      createdAt: now,
      updatedAt: now,
    }],
    employeeActivity: [{ employee: employeeRecord(), shipmentCount: 3, units: 3n }],
    subscription: subscriptionRecord(),
  };
  const service = new CompanyService(createRepository({
    createInvoice: async (id) => {
      requestedCompanyId = id;
      return invoice;
    },
    getInvoice: async () => invoice,
    payInvoice: async () => ({
      invoice: invoiceRecord(InvoiceStatus.PAID_DEMO),
      payment: paymentRecord(),
    }),
    getReport: async (id, from) => {
      requestedCompanyId = id;
      requestedFrom = from;
      return report;
    },
  }), () => now);

  const createdInvoice = await service.createInvoice(companyId, {});
  assert.equal(requestedCompanyId, companyId);
  assert.equal(createdInvoice.amountKopecks, 25000n);
  const invoiceDetail = await service.getInvoice(companyId, invoiceId);
  assert.equal(invoiceDetail.printable.realPaymentProcessed, false);

  const paid = await service.payInvoice(companyId, invoiceId, actorId, {
    idempotencyKey: "company-invoice-payment-01",
  });
  assert.equal(paid.payment.status, PaymentStatus.SUCCEEDED);
  assert.equal(paid.demoOnly, true);
  assert.equal(paid.realPaymentProcessed, false);

  const from = new Date("2026-11-01T00:00:00.000Z");
  const result = await service.getReport(companyId, from, now);
  assert.equal(requestedCompanyId, companyId);
  assert.equal(requestedFrom, from);
  assert.equal(result.employeeCount, 2);
  assert.equal(result.paidAmountKopecks, 0n);
  assert.equal(result.demoPaidAmountKopecks, 25000n);
});

test("invalid direct employee operations require Zod fields and company admins", async () => {
  let addCalled = false;
  const service = new CompanyService(createRepository({
    addEmployee: async () => {
      addCalled = true;
      return employeeRecord();
    },
  }), () => now);
  const handlers = createCompanyHandlers({
    service,
    auth: authFor(activeMembership(companyId, CompanyRole.COMPANY_EMPLOYEE)),
    recordEvent: async () => {},
  });
  const response = await handlers.addEmployee(companyId)(postRequest(
    `/api/companies/${companyId}/employees`,
    { email: "worker@example.invalid", role: CompanyRole.COMPANY_ADMIN },
  ));
  assert.equal(response.status, 403);
  assert.equal(addCalled, false);
});
