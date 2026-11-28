import {
  Prisma,
} from "../../../../generated/prisma/client";
import type {
  AdminCompaniesQuery,
  AdminInvoicesQuery,
  AdminPaymentsQuery,
  AdminSubscriptionsQuery,
  AdminUsersQuery,
} from "./schemas";

function pageResult<T>(items: T[], total: number, page: number, pageSize: number) {
  return {
    items,
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
}

export class AdminRepository {
  private async database() {
    return (await import("../../db/prisma")).prisma;
  }

  async listUsers(query: AdminUsersQuery) {
    const prisma = await this.database();
    const where: Prisma.UserWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.role ? { role: query.role } : {}),
      ...(query.q ? {
        OR: [
          { email: { contains: query.q, mode: "insensitive" } },
          { fullName: { contains: query.q, mode: "insensitive" } },
        ],
      } : {}),
    };
    const orderBy = query.sortBy === "email"
      ? { email: query.direction }
      : query.sortBy === "fullName"
        ? { fullName: query.direction }
        : { createdAt: query.direction };
    const [items, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          fullName: true,
          firstName: true,
          lastName: true,
          role: true,
          status: true,
          createdAt: true,
          deletedAt: true,
        },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy,
      }),
      prisma.user.count({ where }),
    ]);
    return pageResult(items, total, query.page, query.pageSize);
  }

  async getUser(id: string) {
    const prisma = await this.database();
    return prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        fullName: true,
        firstName: true,
        lastName: true,
        role: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        deletedAt: true,
        subscriptions: {
          orderBy: { createdAt: "desc" },
          take: 20,
          select: {
            id: true,
            status: true,
            priceKopecks: true,
            currency: true,
            startedAt: true,
            currentPeriodEnd: true,
            demoOnly: true,
            tariff: { select: { id: true, name: true, billingPeriod: true } },
          },
        },
        companyMemberships: {
          orderBy: { createdAt: "desc" },
          take: 20,
          select: {
            id: true,
            role: true,
            status: true,
            joinedAt: true,
            company: { select: { id: true, legalName: true, status: true } },
          },
        },
      },
    });
  }

  async listCompanies(query: AdminCompaniesQuery) {
    const prisma = await this.database();
    const where: Prisma.CompanyWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.q ? {
        OR: [
          { legalName: { contains: query.q, mode: "insensitive" } },
          { inn: { contains: query.q } },
        ],
      } : {}),
    };
    const orderBy = query.sortBy === "legalName"
      ? { legalName: query.direction }
      : { createdAt: query.direction };
    const [items, total] = await prisma.$transaction([
      prisma.company.findMany({
        where,
        include: {
          _count: { select: { employees: true, invoices: true, subscriptions: true, shipments: true } },
        },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy,
      }),
      prisma.company.count({ where }),
    ]);
    return pageResult(items, total, query.page, query.pageSize);
  }

  async getCompany(id: string) {
    const prisma = await this.database();
    return prisma.company.findUnique({
      where: { id },
      include: {
        employees: {
          orderBy: { createdAt: "desc" },
          take: 100,
          select: {
            id: true,
            email: true,
            role: true,
            status: true,
            joinedAt: true,
            user: { select: { id: true, fullName: true } },
          },
        },
        subscriptions: {
          orderBy: { createdAt: "desc" },
          take: 20,
          include: { tariff: { select: { id: true, name: true, billingPeriod: true } } },
        },
        _count: { select: { invoices: true, shipments: true } },
      },
    });
  }

  async listSubscriptions(query: AdminSubscriptionsQuery) {
    const prisma = await this.database();
    if (query.scope === "company") {
      const where: Prisma.CompanySubscriptionWhereInput = {
        ...(query.status ? { status: query.status } : {}),
        ...(query.q ? {
          company: { legalName: { contains: query.q, mode: "insensitive" } },
        } : {}),
      };
      const orderBy = query.sortBy === "currentPeriodEnd"
        ? { currentPeriodEnd: query.direction }
        : { createdAt: query.direction };
      const [items, total] = await prisma.$transaction([
        prisma.companySubscription.findMany({
          where,
          include: {
            company: { select: { id: true, legalName: true } },
            tariff: { select: { id: true, name: true, billingPeriod: true } },
            _count: { select: { invoices: true, shipments: true } },
          },
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
          orderBy,
        }),
        prisma.companySubscription.count({ where }),
      ]);
      return { scope: "company" as const, ...pageResult(items, total, query.page, query.pageSize) };
    }

    const where: Prisma.SubscriptionWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.q ? {
        user: {
          OR: [
            { email: { contains: query.q, mode: "insensitive" } },
            { fullName: { contains: query.q, mode: "insensitive" } },
          ],
        },
      } : {}),
    };
    const orderBy = query.sortBy === "currentPeriodEnd"
      ? { currentPeriodEnd: query.direction }
      : { createdAt: query.direction };
    const [items, total] = await prisma.$transaction([
      prisma.subscription.findMany({
        where,
        include: {
          user: { select: { id: true, email: true, fullName: true } },
          tariff: { select: { id: true, name: true, billingPeriod: true } },
          _count: { select: { payments: true } },
        },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy,
      }),
      prisma.subscription.count({ where }),
    ]);
    return { scope: "personal" as const, ...pageResult(items, total, query.page, query.pageSize) };
  }

  async listPayments(query: AdminPaymentsQuery) {
    const prisma = await this.database();
    const where: Prisma.PaymentWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.demoOnly ? { demoOnly: query.demoOnly === "true" } : {}),
      ...(query.q ? {
        OR: [
          { user: { email: { contains: query.q, mode: "insensitive" } } },
          { company: { legalName: { contains: query.q, mode: "insensitive" } } },
          { invoice: { number: { contains: query.q, mode: "insensitive" } } },
        ],
      } : {}),
    };
    const orderBy = query.sortBy === "amountKopecks"
      ? { amountKopecks: query.direction }
      : query.sortBy === "completedAt"
        ? { completedAt: query.direction }
        : { createdAt: query.direction };
    const [items, total] = await prisma.$transaction([
      prisma.payment.findMany({
        where,
        select: {
          id: true,
          userId: true,
          companyId: true,
          subscriptionId: true,
          companySubscriptionId: true,
          invoiceId: true,
          amountKopecks: true,
          currency: true,
          status: true,
          demoScenario: true,
          demoOnly: true,
          completedAt: true,
          createdAt: true,
          user: { select: { id: true, email: true, fullName: true } },
          company: { select: { id: true, legalName: true } },
          invoice: { select: { id: true, number: true, status: true } },
        },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy,
      }),
      prisma.payment.count({ where }),
    ]);
    return pageResult(items, total, query.page, query.pageSize);
  }

  async listInvoices(query: AdminInvoicesQuery) {
    const prisma = await this.database();
    const where: Prisma.InvoiceWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.q ? {
        OR: [
          { number: { contains: query.q, mode: "insensitive" } },
          { company: { legalName: { contains: query.q, mode: "insensitive" } } },
        ],
      } : {}),
    };
    const orderBy = query.sortBy === "amountKopecks"
      ? { amountKopecks: query.direction }
      : query.sortBy === "dueAt"
        ? { dueAt: query.direction }
        : { createdAt: query.direction };
    const [items, total] = await prisma.$transaction([
      prisma.invoice.findMany({
        where,
        select: {
          id: true,
          number: true,
          companyId: true,
          companySubscriptionId: true,
          status: true,
          amountKopecks: true,
          currency: true,
          periodStart: true,
          periodEnd: true,
          issuedAt: true,
          dueAt: true,
          demoOnly: true,
          createdAt: true,
          company: { select: { id: true, legalName: true } },
          _count: { select: { payments: true, lines: true } },
        },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy,
      }),
      prisma.invoice.count({ where }),
    ]);
    return pageResult(items, total, query.page, query.pageSize);
  }
}

export const adminRepository = new AdminRepository();
