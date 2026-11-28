import { randomUUID } from "node:crypto";
import {
  CompanyEmployeeStatus,
  CompanyLimitMetric,
  CompanyRole,
  CompanyStatus,
  DemoPaymentScenario,
  InvoiceStatus,
  LimitPolicy,
  PaymentStatus,
  Prisma,
  ShipmentType,
  SubscriptionStatus,
  TariffScope,
  UserStatus,
} from "../../../../generated/prisma/client";
import { addBillingPeriod } from "../commerce/repository";
import { CompanyConflictError } from "./service-errors";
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
import type {
  CompanyListRecord,
  CompanyRecord,
  CompanyReportRecord,
  CompanyRepository,
  CompanySubscriptionRecord,
  CompanyTariffRecord,
  EmployeeRecord,
  InvoicePaymentRecord,
  InvoiceRecord,
  UsageRecord,
} from "./types";

const companySelect = {
  id: true,
  legalName: true,
  inn: true,
  kpp: true,
  legalAddress: true,
  contactEmail: true,
  contactPhone: true,
  status: true,
  createdByUserId: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CompanySelect;

const employeeSelect = {
  id: true,
  companyId: true,
  userId: true,
  email: true,
  role: true,
  status: true,
  invitationExpiresAt: true,
  joinedAt: true,
  createdAt: true,
  updatedAt: true,
  user: { select: { id: true, email: true, fullName: true } },
  invitedBy: { select: { id: true, email: true, fullName: true } },
} satisfies Prisma.CompanyEmployeeSelect;

const subscriptionInclude = {
  tariff: { include: { limits: true } },
  limits: true,
} satisfies Prisma.CompanySubscriptionInclude;

const invoiceInclude = {
  lines: { orderBy: { createdAt: "asc" } },
  company: {
    select: {
      id: true,
      legalName: true,
      inn: true,
      kpp: true,
      legalAddress: true,
    },
  },
} satisfies Prisma.InvoiceInclude;

function activeTariffWhere(now: Date): Prisma.TariffWhereInput {
  return {
    scope: TariffScope.COMPANY,
    active: true,
    priceKopecks: { not: null },
    AND: [
      { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
      { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    ],
  };
}

function isUniqueConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function limitMetricForShipment(type: ShipmentType): CompanyLimitMetric {
  switch (type) {
    case ShipmentType.SHIPMENT:
      return CompanyLimitMetric.SHIPMENTS;
    case ShipmentType.PARCEL:
      return CompanyLimitMetric.PARCELS;
    case ShipmentType.ADDITIONAL_SERVICE:
      return CompanyLimitMetric.ADDITIONAL_SERVICES;
  }
}

export class PrismaCompanyRepository implements CompanyRepository {
  private async database() {
    return (await import("../../db/prisma")).prisma;
  }

  async listCompanies(userId: string): Promise<CompanyListRecord[]> {
    const prisma = await this.database();
    const memberships = await prisma.companyEmployee.findMany({
      where: {
        userId,
        status: CompanyEmployeeStatus.ACTIVE,
        company: { status: CompanyStatus.ACTIVE },
      },
      select: {
        id: true,
        role: true,
        company: { select: companySelect },
      },
      orderBy: { createdAt: "asc" },
    });
    return memberships.map(({ id, role, company }) => ({
      employeeId: id,
      role,
      company,
    }));
  }

  async createCompany(
    input: CreateCompanyInput & { createdByUserId: string },
    now: Date,
  ): Promise<CompanyRecord> {
    const prisma = await this.database();
    try {
      return await prisma.$transaction(async (transaction) => {
        const owner = await transaction.user.findFirst({
          where: { id: input.createdByUserId, status: UserStatus.ACTIVE, deletedAt: null },
          select: { id: true, email: true },
        });
        if (!owner) throw new CompanyConflictError("USER_NOT_AVAILABLE", "Активный пользователь не найден.");

        const company = await transaction.company.create({
          data: {
            legalName: input.legalName,
            inn: input.inn ?? null,
            kpp: input.kpp ?? null,
            legalAddress: input.legalAddress ?? null,
            contactEmail: input.contactEmail ?? null,
            contactPhone: input.contactPhone ?? null,
            status: CompanyStatus.ACTIVE,
            createdByUserId: owner.id,
            employees: {
              create: {
                userId: owner.id,
                email: owner.email,
                role: CompanyRole.COMPANY_ADMIN,
                status: CompanyEmployeeStatus.ACTIVE,
                joinedAt: now,
              },
            },
          },
          select: companySelect,
        });
        return company;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof CompanyConflictError) throw error;
      if (isUniqueConflict(error)) {
        throw new CompanyConflictError("COMPANY_INN_EXISTS", "Компания с таким ИНН уже зарегистрирована.");
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        throw new CompanyConflictError("COMPANY_CREATE_CONFLICT", "Повторите создание компании.");
      }
      throw error;
    }
  }

  async getCompany(companyId: string): Promise<CompanyRecord | null> {
    const prisma = await this.database();
    return prisma.company.findFirst({
      where: { id: companyId, status: CompanyStatus.ACTIVE },
      select: companySelect,
    });
  }

  async updateCompany(companyId: string, input: UpdateCompanyInput): Promise<CompanyRecord | null> {
    const prisma = await this.database();
    try {
      const changed = await prisma.company.updateMany({
        where: { id: companyId, status: CompanyStatus.ACTIVE },
        data: input,
      });
      if (changed.count !== 1) return null;
      return prisma.company.findUnique({ where: { id: companyId }, select: companySelect });
    } catch (error) {
      if (isUniqueConflict(error)) {
        throw new CompanyConflictError("COMPANY_INN_EXISTS", "Компания с таким ИНН уже зарегистрирована.");
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        throw new CompanyConflictError("COMPANY_UPDATE_CONFLICT", "Повторите изменение данных компании.");
      }
      throw error;
    }
  }

  async listEmployees(companyId: string): Promise<EmployeeRecord[]> {
    const prisma = await this.database();
    return prisma.companyEmployee.findMany({
      where: { companyId },
      select: employeeSelect,
      orderBy: [{ status: "asc" }, { email: "asc" }],
    });
  }

  async addEmployee(
    companyId: string,
    input: AddEmployeeInput,
    now: Date,
  ): Promise<EmployeeRecord | null> {
    const prisma = await this.database();
    try {
      return await prisma.$transaction(async (transaction) => {
        const [company, user] = await Promise.all([
          transaction.company.findFirst({
            where: { id: companyId, status: CompanyStatus.ACTIVE },
            select: { id: true },
          }),
          transaction.user.findFirst({
            where: { email: input.email, status: UserStatus.ACTIVE, deletedAt: null },
            select: { id: true, email: true },
          }),
        ]);
        if (!company || !user) return null;

        await reserveEmployeeSeat(transaction, companyId, now);
        const existing = await transaction.companyEmployee.findUnique({
          where: { companyId_email: { companyId, email: user.email } },
          select: { id: true, status: true },
        });
        if (existing?.status === CompanyEmployeeStatus.ACTIVE) {
          throw new CompanyConflictError("EMPLOYEE_ALREADY_ACTIVE", "Сотрудник уже состоит в компании.");
        }

        const employee = existing
          ? await transaction.companyEmployee.update({
              where: { id: existing.id },
              data: {
                userId: user.id,
                role: input.role,
                status: CompanyEmployeeStatus.ACTIVE,
                joinedAt: now,
                invitationTokenHash: null,
                invitationExpiresAt: null,
                invitedByUserId: null,
              },
              select: employeeSelect,
            })
          : await transaction.companyEmployee.create({
              data: {
                companyId,
                userId: user.id,
                email: user.email,
                role: input.role,
                status: CompanyEmployeeStatus.ACTIVE,
                joinedAt: now,
              },
              select: employeeSelect,
            });
        return employee;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof CompanyConflictError) throw error;
      if (isUniqueConflict(error)) {
        throw new CompanyConflictError("EMPLOYEE_ALREADY_ACTIVE", "Сотрудник уже состоит в компании.");
      }
      throw error;
    }
  }

  async createInvitation(
    companyId: string,
    inviterUserId: string,
    input: InviteEmployeeInput,
    tokenHash: string,
    expiresAt: Date,
    now: Date,
  ): Promise<EmployeeRecord> {
    const prisma = await this.database();
    try {
      return await prisma.$transaction(async (transaction) => {
        const company = await transaction.company.findFirst({
          where: { id: companyId, status: CompanyStatus.ACTIVE },
          select: { id: true },
        });
        if (!company) throw new CompanyConflictError("COMPANY_NOT_FOUND", "Компания не найдена.");

        const existing = await transaction.companyEmployee.findUnique({
          where: { companyId_email: { companyId, email: input.email } },
        });
        if (existing?.status === CompanyEmployeeStatus.ACTIVE) {
          throw new CompanyConflictError("EMPLOYEE_ALREADY_ACTIVE", "Сотрудник уже состоит в компании.");
        }
        const data = {
          userId: null,
          role: input.role,
          status: CompanyEmployeeStatus.INVITED,
          invitationTokenHash: tokenHash,
          invitationExpiresAt: expiresAt,
          invitedByUserId: inviterUserId,
          joinedAt: null,
        };
        return existing
          ? transaction.companyEmployee.update({
              where: { id: existing.id },
              data,
              select: employeeSelect,
            })
          : transaction.companyEmployee.create({
              data: { companyId, email: input.email, createdAt: now, updatedAt: now, ...data },
              select: employeeSelect,
            });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof CompanyConflictError) throw error;
      if (isUniqueConflict(error)) {
        throw new CompanyConflictError("INVITATION_EXISTS", "Для этого адреса уже есть действующее членство или приглашение.");
      }
      throw error;
    }
  }

  async acceptInvitation(
    userId: string,
    email: string,
    tokenHash: string,
    now: Date,
  ): Promise<EmployeeRecord | null> {
    const prisma = await this.database();
    try {
      return await prisma.$transaction(async (transaction) => {
        const user = await transaction.user.findFirst({
          where: { id: userId, email, status: UserStatus.ACTIVE, deletedAt: null },
          select: { id: true, email: true },
        });
        if (!user) return null;
        const invitation = await transaction.companyEmployee.findFirst({
          where: {
            invitationTokenHash: tokenHash,
            email,
            status: CompanyEmployeeStatus.INVITED,
            invitationExpiresAt: { gt: now },
            company: { status: CompanyStatus.ACTIVE },
          },
          select: { id: true, companyId: true },
        });
        if (!invitation) return null;

        await reserveEmployeeSeat(transaction, invitation.companyId, now);
        const accepted = await transaction.companyEmployee.updateMany({
          where: {
            id: invitation.id,
            companyId: invitation.companyId,
            email,
            status: CompanyEmployeeStatus.INVITED,
            invitationTokenHash: tokenHash,
            invitationExpiresAt: { gt: now },
          },
          data: {
            userId: user.id,
            status: CompanyEmployeeStatus.ACTIVE,
            joinedAt: now,
            invitationTokenHash: null,
            invitationExpiresAt: null,
          },
        });
        if (accepted.count !== 1) return null;
        return transaction.companyEmployee.findUnique({
          where: { id: invitation.id },
          select: employeeSelect,
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof CompanyConflictError) throw error;
      if (isUniqueConflict(error)) {
        throw new CompanyConflictError("MEMBERSHIP_ALREADY_EXISTS", "У пользователя уже есть членство в этой компании.");
      }
      throw error;
    }
  }

  async updateEmployee(
    companyId: string,
    employeeId: string,
    input: UpdateEmployeeInput,
  ): Promise<EmployeeRecord | null> {
    const prisma = await this.database();
    return prisma.$transaction(async (transaction) => {
      const employee = await transaction.companyEmployee.findFirst({
        where: { id: employeeId, companyId },
        select: { id: true, role: true, status: true },
      });
      if (!employee) return null;
      if (
        employee.status === CompanyEmployeeStatus.ACTIVE &&
        employee.role === CompanyRole.COMPANY_ADMIN &&
        input.role !== CompanyRole.COMPANY_ADMIN
      ) {
        const admins = await transaction.companyEmployee.count({
          where: {
            companyId,
            role: CompanyRole.COMPANY_ADMIN,
            status: CompanyEmployeeStatus.ACTIVE,
          },
        });
        if (admins <= 1) {
          throw new CompanyConflictError("LAST_COMPANY_ADMIN", "Нельзя удалить последнего администратора компании.");
        }
      }
      return transaction.companyEmployee.update({
        where: { id: employeeId },
        data: { role: input.role },
        select: employeeSelect,
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async removeEmployee(
    companyId: string,
    employeeId: string,
    now: Date,
  ): Promise<EmployeeRecord | null> {
    const prisma = await this.database();
    return prisma.$transaction(async (transaction) => {
      const employee = await transaction.companyEmployee.findFirst({
        where: { id: employeeId, companyId },
        select: { id: true, role: true, status: true },
      });
      if (!employee || employee.status === CompanyEmployeeStatus.REMOVED) return null;
      if (
        employee.status === CompanyEmployeeStatus.ACTIVE &&
        employee.role === CompanyRole.COMPANY_ADMIN
      ) {
        const admins = await transaction.companyEmployee.count({
          where: {
            companyId,
            role: CompanyRole.COMPANY_ADMIN,
            status: CompanyEmployeeStatus.ACTIVE,
          },
        });
        if (admins <= 1) {
          throw new CompanyConflictError("LAST_COMPANY_ADMIN", "Нельзя удалить последнего администратора компании.");
        }
      }

      const updated = await transaction.companyEmployee.update({
        where: { id: employeeId },
        data: {
          status: CompanyEmployeeStatus.REMOVED,
          invitationTokenHash: null,
          invitationExpiresAt: null,
        },
        select: employeeSelect,
      });
      if (employee.status === CompanyEmployeeStatus.ACTIVE) {
        const subscription = await transaction.companySubscription.findFirst({
          where: {
            companyId,
            status: SubscriptionStatus.ACTIVE,
            currentPeriodStart: { lte: now },
            currentPeriodEnd: { gt: now },
          },
          select: { id: true, currentPeriodStart: true },
        });
        if (subscription?.currentPeriodStart) {
          await transaction.companyLimit.updateMany({
            where: {
              companyId,
              companySubscriptionId: subscription.id,
              metric: CompanyLimitMetric.EMPLOYEES,
              periodStart: subscription.currentPeriodStart,
              usedUnits: { gt: 0n },
            },
            data: { usedUnits: { decrement: 1n } },
          });
        }
      }
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async listCompanyTariffs(now: Date): Promise<CompanyTariffRecord[]> {
    const prisma = await this.database();
    return prisma.tariff.findMany({
      where: activeTariffWhere(now),
      include: { limits: { orderBy: { metric: "asc" } } },
      orderBy: [{ priceKopecks: "asc" }, { name: "asc" }],
    });
  }

  async listAdminCompanyTariffs(): Promise<CompanyTariffRecord[]> {
    const prisma = await this.database();
    return prisma.tariff.findMany({
      where: { scope: TariffScope.COMPANY },
      include: { limits: { orderBy: { metric: "asc" } } },
      orderBy: [{ code: "asc" }, { version: "desc" }],
    });
  }

  async createCompanyTariff(
    input: CreateCompanyTariffInput,
    now: Date,
  ): Promise<CompanyTariffRecord> {
    const prisma = await this.database();
    try {
      return await prisma.$transaction(async (transaction) => {
        const tariff = await transaction.tariff.create({
          data: {
            code: input.code,
            version: input.version,
            name: input.name,
            description: input.description,
            scope: TariffScope.COMPANY,
            priceKopecks: input.priceKopecks === null ? null : BigInt(input.priceKopecks),
            currency: "RUB",
            billingPeriod: input.billingPeriod,
            active: input.active,
            demoOnly: true,
            startsAt: input.active ? now : null,
          },
        });
        await transaction.tariffLimit.createMany({
          data: input.limits.map((limit) => ({
            tariffId: tariff.id,
            metric: limit.metric,
            policy: limit.policy,
            maxUnits: limit.maxUnits === null ? null : BigInt(limit.maxUnits),
          })),
        });
        return transaction.tariff.findUniqueOrThrow({
          where: { id: tariff.id },
          include: { limits: { orderBy: { metric: "asc" } } },
        });
      });
    } catch (error) {
      if (isUniqueConflict(error)) {
        throw new CompanyConflictError("TARIFF_VERSION_EXISTS", "Такая версия корпоративного тарифа уже существует.");
      }
      throw error;
    }
  }

  async updateCompanyTariff(
    id: string,
    input: UpdateCompanyTariffInput,
    now: Date,
  ): Promise<CompanyTariffRecord | null> {
    const prisma = await this.database();
    try {
      return await prisma.$transaction(async (transaction) => {
        const current = await transaction.tariff.findFirst({
          where: { id, scope: TariffScope.COMPANY },
          select: { id: true, priceKopecks: true, active: true },
        });
        if (!current) return null;
        const priceKopecks = input.priceKopecks === undefined
          ? current.priceKopecks
          : input.priceKopecks === null
            ? null
            : BigInt(input.priceKopecks);
        const active = input.active ?? current.active;
        if (active && priceKopecks === null) {
          throw new CompanyConflictError("TARIFF_PRICE_REQUIRED", "Активному тарифу нужна цена в копейках.");
        }

        await transaction.tariff.update({
          where: { id },
          data: {
            ...(input.name === undefined ? {} : { name: input.name }),
            ...(input.description === undefined ? {} : { description: input.description }),
            ...(input.priceKopecks === undefined ? {} : { priceKopecks }),
            ...(input.billingPeriod === undefined ? {} : { billingPeriod: input.billingPeriod }),
            ...(input.active === undefined ? {} : { active }),
            ...(input.active === true ? { startsAt: now } : {}),
          },
        });
        if (input.limits) {
          await transaction.tariffLimit.deleteMany({ where: { tariffId: id } });
          await transaction.tariffLimit.createMany({
            data: input.limits.map((limit) => ({
              tariffId: id,
              metric: limit.metric,
              policy: limit.policy,
              maxUnits: limit.maxUnits === null ? null : BigInt(limit.maxUnits),
            })),
          });
        }
        return transaction.tariff.findUnique({
          where: { id },
          include: { limits: { orderBy: { metric: "asc" } } },
        });
      });
    } catch (error) {
      if (error instanceof CompanyConflictError) throw error;
      if (isUniqueConflict(error)) {
        throw new CompanyConflictError("TARIFF_LIMIT_CONFLICT", "Не удалось сохранить конфигурацию лимитов.");
      }
      throw error;
    }
  }

  async getCurrentSubscription(
    companyId: string,
    now: Date,
  ): Promise<CompanySubscriptionRecord | null> {
    const prisma = await this.database();
    await prisma.companySubscription.updateMany({
      where: {
        companyId,
        status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAUSED] },
        currentPeriodEnd: { lte: now },
      },
      data: { status: SubscriptionStatus.EXPIRED },
    });
    return prisma.companySubscription.findFirst({
      where: {
        companyId,
        status: { in: [SubscriptionStatus.PENDING, SubscriptionStatus.ACTIVE, SubscriptionStatus.PAUSED] },
      },
      include: subscriptionInclude,
      orderBy: { createdAt: "desc" },
    });
  }

  async listSubscriptionHistory(companyId: string): Promise<CompanySubscriptionRecord[]> {
    const prisma = await this.database();
    return prisma.companySubscription.findMany({
      where: { companyId },
      include: subscriptionInclude,
      orderBy: { createdAt: "desc" },
    });
  }

  async createSubscription(
    companyId: string,
    tariffId: string,
    now: Date,
  ): Promise<CompanySubscriptionRecord | null> {
    const prisma = await this.database();
    try {
      return await prisma.$transaction(async (transaction) => {
        const company = await transaction.company.findFirst({
          where: { id: companyId, status: CompanyStatus.ACTIVE },
          select: { id: true },
        });
        if (!company) return null;
        await transaction.companySubscription.updateMany({
          where: {
            companyId,
            status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAUSED] },
            currentPeriodEnd: { lte: now },
          },
          data: { status: SubscriptionStatus.EXPIRED },
        });
        const tariff = await transaction.tariff.findFirst({
          where: { id: tariffId, ...activeTariffWhere(now) },
          include: { limits: true },
        });
        if (!tariff || tariff.priceKopecks === null) return null;
        if (tariff.limits.length !== Object.values(CompanyLimitMetric).length) {
          throw new CompanyConflictError("TARIFF_LIMITS_UNCONFIGURED", "У тарифа не настроены все типы лимитов.");
        }
        const current = await transaction.companySubscription.findFirst({
          where: {
            companyId,
            status: { in: [SubscriptionStatus.PENDING, SubscriptionStatus.ACTIVE, SubscriptionStatus.PAUSED] },
          },
          select: { id: true },
        });
        if (current) {
          throw new CompanyConflictError("OPEN_SUBSCRIPTION_EXISTS", "У компании уже есть незавершённая подписка.");
        }
        return transaction.companySubscription.create({
          data: {
            companyId,
            tariffId,
            status: SubscriptionStatus.PENDING,
            billingPeriod: tariff.billingPeriod,
            priceKopecks: tariff.priceKopecks,
            currency: tariff.currency,
            demoOnly: true,
          },
          include: subscriptionInclude,
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof CompanyConflictError) throw error;
      if (isUniqueConflict(error)) {
        throw new CompanyConflictError("OPEN_SUBSCRIPTION_EXISTS", "У компании уже есть незавершённая подписка.");
      }
      throw error;
    }
  }

  async updateSubscription(
    companyId: string,
    input: UpdateCompanySubscriptionInput,
    now: Date,
  ): Promise<CompanySubscriptionRecord | null> {
    const prisma = await this.database();
    return prisma.$transaction(async (transaction) => {
      const current = await transaction.companySubscription.findFirst({
        where: {
          companyId,
          status: { in: [SubscriptionStatus.PENDING, SubscriptionStatus.ACTIVE, SubscriptionStatus.PAUSED] },
        },
        include: subscriptionInclude,
        orderBy: { createdAt: "desc" },
      });
      if (!current) return null;

      if (input.action === "cancel") {
        const updated = await transaction.companySubscription.update({
          where: { id: current.id },
          data: { status: SubscriptionStatus.CANCELLED, cancelledAt: now },
          include: subscriptionInclude,
        });
        await transaction.invoice.updateMany({
          where: {
            companyId,
            companySubscriptionId: current.id,
            status: { in: [InvoiceStatus.DRAFT, InvoiceStatus.ISSUED, InvoiceStatus.OVERDUE] },
          },
          data: { status: InvoiceStatus.CANCELLED },
        });
        return updated;
      }

      const tariff = await transaction.tariff.findFirst({
        where: { id: input.tariffId, ...activeTariffWhere(now) },
        include: { limits: true },
      });
      if (!tariff || tariff.priceKopecks === null) return null;
      if (tariff.limits.length !== Object.values(CompanyLimitMetric).length) {
        throw new CompanyConflictError("TARIFF_LIMITS_UNCONFIGURED", "У тарифа не настроены все типы лимитов.");
      }
      await transaction.invoice.updateMany({
        where: {
          companyId,
          companySubscriptionId: current.id,
          status: { in: [InvoiceStatus.DRAFT, InvoiceStatus.ISSUED, InvoiceStatus.OVERDUE] },
        },
        data: { status: InvoiceStatus.CANCELLED },
      });
      return transaction.companySubscription.update({
        where: { id: current.id },
        data: {
          tariffId: tariff.id,
          billingPeriod: tariff.billingPeriod,
          priceKopecks: tariff.priceKopecks,
          currency: tariff.currency,
        },
        include: subscriptionInclude,
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async getLimits(companyId: string, now: Date) {
    const subscription = await this.getCurrentSubscription(companyId, now);
    if (!subscription?.currentPeriodStart || !subscription.currentPeriodEnd) return [];
    return subscription.limits.filter((limit) =>
      limit.periodStart <= now && limit.periodEnd > now,
    );
  }

  async listUsage(companyId: string, from: Date, to: Date): Promise<UsageRecord[]> {
    const prisma = await this.database();
    return prisma.shipment.findMany({
      where: { companyId, occurredAt: { gte: from, lt: to } },
      select: {
        id: true,
        companyId: true,
        companySubscriptionId: true,
        companyEmployeeId: true,
        type: true,
        units: true,
        idempotencyKey: true,
        occurredAt: true,
        createdAt: true,
      },
      orderBy: { occurredAt: "desc" },
      take: 1000,
    });
  }

  async recordUsage(
    companyId: string,
    userId: string,
    input: RecordUsageInput,
    now: Date,
  ): Promise<UsageRecord | null> {
    const prisma = await this.database();
    const units = BigInt(input.units);
    try {
      return await prisma.$transaction(async (transaction) => {
        const existing = await transaction.shipment.findUnique({
          where: { companyId_idempotencyKey: { companyId, idempotencyKey: input.idempotencyKey } },
          include: { companyEmployee: { select: { userId: true } } },
        });
        if (existing) {
          if (
            existing.companyEmployee.userId !== userId ||
            existing.type !== input.type ||
            existing.units !== units
          ) {
            throw new CompanyConflictError("IDEMPOTENCY_KEY_REUSED", "Ключ идемпотентности уже использован.");
          }
          return selectUsage(existing);
        }

        const [membership, subscription] = await Promise.all([
          transaction.companyEmployee.findFirst({
            where: {
              companyId,
              userId,
              status: CompanyEmployeeStatus.ACTIVE,
              company: { status: CompanyStatus.ACTIVE },
            },
            select: { id: true },
          }),
          transaction.companySubscription.findFirst({
            where: {
              companyId,
              status: SubscriptionStatus.ACTIVE,
              currentPeriodStart: { lte: now },
              currentPeriodEnd: { gt: now },
            },
            select: { id: true, currentPeriodStart: true },
          }),
        ]);
        if (!membership || !subscription || !subscription.currentPeriodStart) return null;

        const metric = limitMetricForShipment(input.type);
        const limit = await transaction.companyLimit.findUnique({
          where: {
            companySubscriptionId_metric_periodStart: {
              companySubscriptionId: subscription.id,
              metric,
              periodStart: subscription.currentPeriodStart,
            },
          },
        });
        if (!limit || limit.periodEnd <= now) return null;

        const conditions: Prisma.CompanyLimitWhereInput["OR"] = [
          { maxUnits: null },
        ];
        if (limit.policy === LimitPolicy.WARN) {
          conditions.push({ policy: LimitPolicy.WARN });
        } else if (limit.maxUnits !== null && limit.maxUnits >= units) {
          conditions.push({
            maxUnits: { gte: units },
            usedUnits: { lte: limit.maxUnits - units },
          });
        }
        const reserved = await transaction.companyLimit.updateMany({
          where: { id: limit.id, OR: conditions },
          data: { usedUnits: { increment: units } },
        });
        if (reserved.count !== 1) {
          throw new CompanyConflictError("COMPANY_LIMIT_EXCEEDED", "Достигнут лимит использования услуги.");
        }
        const shipment = await transaction.shipment.create({
          data: {
            companyId,
            companySubscriptionId: subscription.id,
            companyEmployeeId: membership.id,
            type: input.type,
            units,
            idempotencyKey: input.idempotencyKey,
            occurredAt: now,
          },
          select: {
            id: true,
            companyId: true,
            companySubscriptionId: true,
            companyEmployeeId: true,
            type: true,
            units: true,
            idempotencyKey: true,
            occurredAt: true,
            createdAt: true,
          },
        });
        return shipment;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof CompanyConflictError) throw error;
      if (isUniqueConflict(error)) {
        const existing = await prisma.shipment.findUnique({
          where: { companyId_idempotencyKey: { companyId, idempotencyKey: input.idempotencyKey } },
          include: { companyEmployee: { select: { userId: true } } },
        });
        if (
          existing?.companyEmployee.userId === userId &&
          existing.type === input.type &&
          existing.units === units
        ) return selectUsage(existing);
        throw new CompanyConflictError("IDEMPOTENCY_KEY_REUSED", "Ключ идемпотентности уже использован.");
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        throw new CompanyConflictError("USAGE_CONFLICT_RETRY", "Параллельное изменение лимита; повторите запрос.");
      }
      throw error;
    }
  }

  async listInvoices(companyId: string, now: Date): Promise<InvoiceRecord[]> {
    const prisma = await this.database();
    await prisma.invoice.updateMany({
      where: { companyId, status: InvoiceStatus.ISSUED, dueAt: { lt: now } },
      data: { status: InvoiceStatus.OVERDUE },
    });
    return prisma.invoice.findMany({
      where: { companyId },
      include: invoiceInclude,
      orderBy: { createdAt: "desc" },
    });
  }

  async createInvoice(
    companyId: string,
    input: CreateInvoiceInput,
    now: Date,
  ): Promise<InvoiceRecord | null> {
    const prisma = await this.database();
    try {
      return await prisma.$transaction(async (transaction) => {
        const subscription = await transaction.companySubscription.findFirst({
          where: {
            companyId,
            status: { in: [
              SubscriptionStatus.PENDING,
              SubscriptionStatus.ACTIVE,
              SubscriptionStatus.PAUSED,
              SubscriptionStatus.EXPIRED,
            ] },
          },
          include: { tariff: true },
          orderBy: { createdAt: "desc" },
        });
        if (!subscription || subscription.priceKopecks === null) return null;

        const periodStart = subscription.status !== SubscriptionStatus.PENDING &&
          subscription.currentPeriodEnd !== null &&
          subscription.currentPeriodEnd > now
          ? subscription.currentPeriodEnd
          : now;
        const periodEnd = addBillingPeriod(periodStart, subscription.billingPeriod);
        const existing = await transaction.invoice.findUnique({
          where: {
            companySubscriptionId_periodStart: {
              companySubscriptionId: subscription.id,
              periodStart,
            },
          },
          include: invoiceInclude,
        });
        if (existing && existing.status !== InvoiceStatus.CANCELLED) {
          throw new CompanyConflictError("INVOICE_ALREADY_EXISTS", "Для этого периода счёт уже создан.");
        }

        const dueAt = input.dueAt ?? null;
        const status = dueAt !== null && dueAt <= now
          ? InvoiceStatus.OVERDUE
          : InvoiceStatus.ISSUED;
        const created = await transaction.invoice.create({
          data: {
            number: `PC-${now.toISOString().slice(0, 10).replace(/-/g, "")}-${randomUUID().slice(0, 8).toUpperCase()}`,
            companyId,
            companySubscriptionId: subscription.id,
            status,
            amountKopecks: subscription.priceKopecks,
            currency: subscription.currency,
            description: `Корпоративная подписка «${subscription.tariff.name}»`,
            periodStart,
            periodEnd,
            issuedAt: now,
            dueAt,
            demoOnly: true,
            lines: {
              create: {
                description: subscription.tariff.name,
                quantity: 1n,
                unitPriceKopecks: subscription.priceKopecks,
                amountKopecks: subscription.priceKopecks,
              },
            },
          },
          include: invoiceInclude,
        });
        return created;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof CompanyConflictError) throw error;
      if (isUniqueConflict(error)) {
        throw new CompanyConflictError("INVOICE_ALREADY_EXISTS", "Для этого периода счёт уже создан.");
      }
      throw error;
    }
  }

  async getInvoice(companyId: string, invoiceId: string, now: Date): Promise<InvoiceRecord | null> {
    const prisma = await this.database();
    await prisma.invoice.updateMany({
      where: { companyId, status: InvoiceStatus.ISSUED, dueAt: { lt: now } },
      data: { status: InvoiceStatus.OVERDUE },
    });
    return prisma.invoice.findFirst({
      where: { id: invoiceId, companyId },
      include: invoiceInclude,
    });
  }

  async payInvoice(
    companyId: string,
    invoiceId: string,
    userId: string,
    idempotencyKey: string,
    now: Date,
  ): Promise<{ invoice: InvoiceRecord; payment: InvoicePaymentRecord } | null> {
    const prisma = await this.database();
    try {
      return await prisma.$transaction(async (transaction) => {
        const keyPayment = await transaction.payment.findUnique({
          where: { idempotencyKey },
          select: {
            id: true,
            invoiceId: true,
            companyId: true,
            status: true,
            demoScenario: true,
            amountKopecks: true,
            currency: true,
            demoOnly: true,
            completedAt: true,
            createdAt: true,
          },
        });
        if (keyPayment) {
          if (keyPayment.companyId !== companyId || keyPayment.invoiceId !== invoiceId) {
            throw new CompanyConflictError("IDEMPOTENCY_KEY_REUSED", "Ключ идемпотентности уже использован.");
          }
          const invoice = await transaction.invoice.findFirst({
            where: { id: invoiceId, companyId },
            include: invoiceInclude,
          });
          return invoice ? { invoice, payment: paymentView(keyPayment) } : null;
        }

        const invoice = await transaction.invoice.findFirst({
          where: { id: invoiceId, companyId },
          include: {
            ...invoiceInclude,
            companySubscription: {
              include: { tariff: { include: { limits: true } } },
            },
          },
        });
        if (!invoice) return null;

        const existingPayment = await transaction.payment.findFirst({
          where: { invoiceId, companyId },
          select: {
            id: true,
            invoiceId: true,
            companyId: true,
            status: true,
            demoScenario: true,
            amountKopecks: true,
            currency: true,
            demoOnly: true,
            completedAt: true,
            createdAt: true,
          },
        });
        if (existingPayment && (invoice.status === InvoiceStatus.PAID || invoice.status === InvoiceStatus.PAID_DEMO)) {
          return { invoice, payment: paymentView(existingPayment) };
        }
        if (invoice.status !== InvoiceStatus.ISSUED && invoice.status !== InvoiceStatus.OVERDUE) {
          throw new CompanyConflictError("INVOICE_NOT_PAYABLE", "Счёт нельзя оплатить в текущем статусе.");
        }
        if (invoice.amountKopecks === null) {
          throw new CompanyConflictError("INVOICE_AMOUNT_MISSING", "У счёта не задана сумма.");
        }

        const subscription = invoice.companySubscription;
        if (
          subscription.status !== SubscriptionStatus.PENDING &&
          subscription.status !== SubscriptionStatus.ACTIVE &&
          subscription.status !== SubscriptionStatus.PAUSED &&
          subscription.status !== SubscriptionStatus.EXPIRED
        ) {
          throw new CompanyConflictError("SUBSCRIPTION_NOT_PAYABLE", "Подписка не может быть активирована или продлена.");
        }
        if (
          subscription.status === SubscriptionStatus.ACTIVE &&
          subscription.currentPeriodEnd &&
          invoice.periodStart.getTime() !== subscription.currentPeriodEnd.getTime()
        ) {
          throw new CompanyConflictError("INVOICE_PERIOD_STALE", "Период счёта больше не актуален.");
        }
        if (invoice.periodStart > now) {
          throw new CompanyConflictError(
            "RENEWAL_NOT_DUE",
            "Продление можно подтвердить не раньше начала указанного периода.",
          );
        }

        const changed = await transaction.invoice.updateMany({
          where: {
            id: invoiceId,
            companyId,
            status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.OVERDUE] },
          },
          data: { status: InvoiceStatus.PAID_DEMO },
        });
        if (changed.count !== 1) {
          throw new CompanyConflictError("INVOICE_ALREADY_PROCESSED", "Счёт уже обработан.");
        }

        const payment = await transaction.payment.create({
          data: {
            userId,
            companyId,
            companySubscriptionId: subscription.id,
            invoiceId,
            amountKopecks: invoice.amountKopecks,
            currency: invoice.currency,
            status: PaymentStatus.SUCCEEDED,
            demoScenario: DemoPaymentScenario.SUCCESS,
            demoOnly: true,
            idempotencyKey,
            completedAt: now,
          },
          select: {
            id: true,
            invoiceId: true,
            companyId: true,
            status: true,
            demoScenario: true,
            amountKopecks: true,
            currency: true,
            demoOnly: true,
            completedAt: true,
            createdAt: true,
          },
        });

        const changedSubscription = await transaction.companySubscription.updateMany({
          where: {
            id: subscription.id,
            companyId,
            status: subscription.status,
            currentPeriodEnd: subscription.currentPeriodEnd,
          },
          data: {
            status: SubscriptionStatus.ACTIVE,
            startedAt: subscription.startedAt ?? now,
            currentPeriodStart: invoice.periodStart,
            currentPeriodEnd: invoice.periodEnd,
            cancelledAt: null,
          },
        });
        if (changedSubscription.count !== 1) {
          throw new CompanyConflictError("SUBSCRIPTION_ALREADY_CHANGED", "Подписка уже была изменена.");
        }

        await createPeriodLimits(
          transaction,
          companyId,
          subscription.id,
          subscription.tariff.limits,
          invoice.periodStart,
          invoice.periodEnd,
        );

        const paidInvoice = await transaction.invoice.findFirstOrThrow({
          where: { id: invoiceId, companyId },
          include: invoiceInclude,
        });
        return { invoice: paidInvoice, payment: paymentView(payment) };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof CompanyConflictError) throw error;
      if (isUniqueConflict(error)) {
        const existing = await prisma.payment.findUnique({
          where: { idempotencyKey },
          select: {
            id: true,
            invoiceId: true,
            companyId: true,
            status: true,
            demoScenario: true,
            amountKopecks: true,
            currency: true,
            demoOnly: true,
            completedAt: true,
            createdAt: true,
          },
        });
        if (existing?.companyId === companyId && existing.invoiceId === invoiceId) {
          const invoice = await prisma.invoice.findFirst({
            where: { id: invoiceId, companyId },
            include: invoiceInclude,
          });
          if (invoice) return { invoice, payment: paymentView(existing) };
        }
        throw new CompanyConflictError("INVOICE_ALREADY_PROCESSED", "Счёт уже был обработан.");
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        throw new CompanyConflictError("INVOICE_ALREADY_PROCESSED", "Счёт был изменён параллельным запросом.");
      }
      throw error;
    }
  }

  async getReport(
    companyId: string,
    from: Date,
    to: Date,
    now: Date,
  ): Promise<CompanyReportRecord> {
    const prisma = await this.database();
    await prisma.invoice.updateMany({
      where: { companyId, status: InvoiceStatus.ISSUED, dueAt: { lt: now } },
      data: { status: InvoiceStatus.OVERDUE },
    });
    const where = { companyId, occurredAt: { gte: from, lt: to } };
    const [
      employeeCount,
      shipmentCount,
      usageByType,
      paidPayments,
      demoPaidPayments,
      invoices,
      limits,
      groupedActivity,
      subscription,
    ] = await Promise.all([
      prisma.companyEmployee.count({
        where: { companyId, status: CompanyEmployeeStatus.ACTIVE },
      }),
      prisma.shipment.count({ where }),
      prisma.shipment.groupBy({
        by: ["type"],
        where,
        _sum: { units: true },
      }),
      prisma.payment.aggregate({
        where: {
          companyId,
          status: PaymentStatus.SUCCEEDED,
          demoOnly: false,
          completedAt: { gte: from, lt: to },
        },
        _sum: { amountKopecks: true },
      }),
      prisma.payment.aggregate({
        where: {
          companyId,
          status: PaymentStatus.SUCCEEDED,
          demoOnly: true,
          completedAt: { gte: from, lt: to },
        },
        _sum: { amountKopecks: true },
      }),
      prisma.invoice.findMany({
        where: { companyId, createdAt: { gte: from, lt: to } },
        select: { id: true, number: true, amountKopecks: true, status: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      }),
      this.getLimits(companyId, now),
      prisma.shipment.groupBy({
        by: ["companyEmployeeId"],
        where,
        _sum: { units: true },
        _count: { _all: true },
      }),
      this.getCurrentSubscription(companyId, now),
    ]);

    const employees = groupedActivity.length
      ? await prisma.companyEmployee.findMany({
          where: {
            companyId,
            id: { in: groupedActivity.map((item) => item.companyEmployeeId) },
          },
          select: employeeSelect,
        })
      : [];
    const employeesById = new Map(employees.map((employee) => [employee.id, employee]));
    return {
      employeeCount,
      shipmentCount,
      usageByType: usageByType.map((item) => ({
        type: item.type,
        units: item._sum.units ?? 0n,
      })),
      paidAmountKopecks: paidPayments._sum.amountKopecks ?? 0n,
      demoPaidAmountKopecks: demoPaidPayments._sum.amountKopecks ?? 0n,
      invoices,
      limits,
      employeeActivity: groupedActivity.flatMap((item) => {
        const employee = employeesById.get(item.companyEmployeeId);
        return employee
          ? [{
              employee,
              shipmentCount: item._count._all,
              units: item._sum.units ?? 0n,
            }]
          : [];
      }),
      subscription,
    };
  }
}

async function reserveEmployeeSeat(
  transaction: Prisma.TransactionClient,
  companyId: string,
  now: Date,
): Promise<void> {
  const subscription = await transaction.companySubscription.findFirst({
    where: {
      companyId,
      status: SubscriptionStatus.ACTIVE,
      currentPeriodStart: { lte: now },
      currentPeriodEnd: { gt: now },
    },
    select: { id: true, currentPeriodStart: true },
  });
  if (!subscription?.currentPeriodStart) return;
  const limit = await transaction.companyLimit.findUnique({
    where: {
      companySubscriptionId_metric_periodStart: {
        companySubscriptionId: subscription.id,
        metric: CompanyLimitMetric.EMPLOYEES,
        periodStart: subscription.currentPeriodStart,
      },
    },
    select: { id: true, maxUnits: true, usedUnits: true, policy: true },
  });
  if (!limit) {
    throw new CompanyConflictError("EMPLOYEE_LIMIT_UNAVAILABLE", "Не настроен лимит сотрудников.");
  }
  const where: Prisma.CompanyLimitWhereInput = { id: limit.id };
  if (limit.maxUnits !== null && limit.policy === LimitPolicy.HARD) {
    where.maxUnits = { gte: 1n };
    where.usedUnits = { lt: limit.maxUnits };
  }
  const reserved = await transaction.companyLimit.updateMany({
    where,
    data: { usedUnits: { increment: 1n } },
  });
  if (reserved.count !== 1) {
    throw new CompanyConflictError("EMPLOYEE_LIMIT_EXCEEDED", "Достигнут лимит сотрудников.");
  }
}

async function createPeriodLimits(
  transaction: Prisma.TransactionClient,
  companyId: string,
  subscriptionId: string,
  tariffLimits: Array<{ metric: CompanyLimitMetric; policy: LimitPolicy; maxUnits: bigint | null }>,
  periodStart: Date,
  periodEnd: Date,
): Promise<void> {
  const activeEmployeeCount = BigInt(await transaction.companyEmployee.count({
    where: { companyId, status: CompanyEmployeeStatus.ACTIVE },
  }));
  for (const limit of tariffLimits) {
    const usedUnits = limit.metric === CompanyLimitMetric.EMPLOYEES ? activeEmployeeCount : 0n;
    if (
      limit.metric === CompanyLimitMetric.EMPLOYEES &&
      limit.policy === LimitPolicy.HARD &&
      limit.maxUnits !== null &&
      usedUnits > limit.maxUnits
    ) {
      throw new CompanyConflictError("EMPLOYEE_LIMIT_EXCEEDED", "Число сотрудников превышает лимит тарифа.");
    }
    await transaction.companyLimit.upsert({
      where: {
        companySubscriptionId_metric_periodStart: {
          companySubscriptionId: subscriptionId,
          metric: limit.metric,
          periodStart,
        },
      },
      create: {
        companyId,
        companySubscriptionId: subscriptionId,
        metric: limit.metric,
        policy: limit.policy,
        maxUnits: limit.maxUnits,
        usedUnits,
        periodStart,
        periodEnd,
      },
      update: {},
    });
  }
}

function selectUsage(
  shipment: {
    id: string;
    companyId: string;
    companySubscriptionId: string;
    companyEmployeeId: string;
    type: ShipmentType;
    units: bigint;
    idempotencyKey: string;
    occurredAt: Date;
    createdAt: Date;
  },
): UsageRecord {
  return {
    id: shipment.id,
    companyId: shipment.companyId,
    companySubscriptionId: shipment.companySubscriptionId,
    companyEmployeeId: shipment.companyEmployeeId,
    type: shipment.type,
    units: shipment.units,
    idempotencyKey: shipment.idempotencyKey,
    occurredAt: shipment.occurredAt,
    createdAt: shipment.createdAt,
  };
}

function paymentView(payment: {
  id: string;
  invoiceId: string | null;
  status: PaymentStatus;
  demoScenario: DemoPaymentScenario | null;
  amountKopecks: bigint;
  currency: string;
  demoOnly: boolean;
  completedAt: Date | null;
  createdAt: Date;
}): InvoicePaymentRecord {
  if (!payment.invoiceId) {
    throw new CompanyConflictError("INVOICE_PAYMENT_MISSING", "Не найдена связь платежа со счётом.");
  }
  return {
    id: payment.id,
    invoiceId: payment.invoiceId,
    status: payment.status,
    demoScenario: payment.demoScenario,
    amountKopecks: payment.amountKopecks,
    currency: payment.currency,
    demoOnly: payment.demoOnly,
    completedAt: payment.completedAt,
    createdAt: payment.createdAt,
  };
}

export const companyRepository = new PrismaCompanyRepository();
