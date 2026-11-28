import { randomBytes } from "node:crypto";
import {
  BonusActivationStatus,
  BonusCategory,
  BonusScope,
  BonusValueType,
  BillingPeriod,
  CompanyEmployeeStatus,
  CompanyLimitMetric,
  CompanyRole,
  CompanyStatus,
  ConsentPurpose,
  DemoPaymentScenario,
  InvoiceStatus,
  LeadStatus,
  LimitPolicy,
  PaymentStatus,
  Prisma,
  ShipmentType,
  SubscriptionStatus,
  TariffScope,
  UserRole,
  UserStatus,
} from "../generated/prisma/client";
import { prisma } from "../lib/server/db/prisma";
import { hashPassword } from "../lib/server/auth/password";

const IDS = {
  users: [
    "10000000-0000-4000-8000-000000000001",
    "10000000-0000-4000-8000-000000000002",
    "10000000-0000-4000-8000-000000000003",
    "10000000-0000-4000-8000-000000000004",
    "10000000-0000-4000-8000-000000000005",
  ],
  admin: "10000000-0000-4000-8000-000000000099",
  personalTariff: "20000000-0000-4000-8000-000000000001",
  companyTariff: "20000000-0000-4000-8000-000000000002",
  personalSubscriptions: [
    "30000000-0000-4000-8000-000000000001",
    "30000000-0000-4000-8000-000000000002",
  ],
  companies: [
    "40000000-0000-4000-8000-000000000001",
    "40000000-0000-4000-8000-000000000002",
  ],
  companyEmployees: [
    "50000000-0000-4000-8000-000000000001",
    "50000000-0000-4000-8000-000000000002",
    "50000000-0000-4000-8000-000000000003",
    "50000000-0000-4000-8000-000000000004",
    "50000000-0000-4000-8000-000000000005",
  ],
  companySubscriptions: [
    "60000000-0000-4000-8000-000000000001",
    "60000000-0000-4000-8000-000000000002",
  ],
  bonuses: [
    "70000000-0000-4000-8000-000000000001",
    "70000000-0000-4000-8000-000000000002",
    "70000000-0000-4000-8000-000000000003",
  ],
} as const;

const DEMO_USERS = [
  { id: IDS.users[0], email: "member01@example.invalid", fullName: "Демо Участник 01", firstName: "Демо", lastName: "Участник 01" },
  { id: IDS.users[1], email: "member02@example.invalid", fullName: "Демо Участник 02", firstName: "Демо", lastName: "Участник 02" },
  { id: IDS.users[2], email: "member03@example.invalid", fullName: "Демо Участник 03", firstName: "Демо", lastName: "Участник 03" },
  { id: IDS.users[3], email: "member04@example.invalid", fullName: "Демо Участник 04", firstName: "Демо", lastName: "Участник 04" },
  { id: IDS.users[4], email: "member05@example.invalid", fullName: "Демо Участник 05", firstName: "Демо", lastName: "Участник 05" },
];

function nextMonth(date: Date): Date {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
}

async function seedAdmin(transaction: Prisma.TransactionClient): Promise<void> {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email && !password) {
    console.info("ADMIN_EMAIL/ADMIN_PASSWORD are unset; skipping ADMIN account.");
    return;
  }
  if (!email || !password) {
    throw new Error("Set both ADMIN_EMAIL and ADMIN_PASSWORD to seed an ADMIN account.");
  }
  if (!email.includes("@") || password.length < 12) {
    throw new Error("ADMIN_EMAIL must be valid and ADMIN_PASSWORD must be at least 12 characters.");
  }
  if (DEMO_USERS.some((user) => user.email === email)) {
    throw new Error("ADMIN_EMAIL must not match a synthetic demo-user address.");
  }

  const passwordHash = await hashPassword(password);
  await transaction.user.upsert({
    where: { id: IDS.admin },
    create: {
      id: IDS.admin,
      email,
      fullName: "Локальный администратор",
      firstName: "Локальный",
      lastName: "Администратор",
      passwordHash,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
    },
    update: {
      email,
      fullName: "Локальный администратор",
      firstName: "Локальный",
      lastName: "Администратор",
      passwordHash,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
    },
  });
}

async function main(): Promise<void> {
  const now = new Date();
  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const periodEnd = nextMonth(periodStart);

  await prisma.$transaction(async (transaction) => {
    for (const demoUser of DEMO_USERS) {
      const passwordHash = await hashPassword(randomBytes(32).toString("base64url"));
      await transaction.user.upsert({
        where: { email: demoUser.email },
        create: {
          ...demoUser,
          passwordHash,
          role: UserRole.USER,
          status: UserStatus.ACTIVE,
        },
        update: {
          fullName: demoUser.fullName,
          firstName: demoUser.firstName,
          lastName: demoUser.lastName,
        },
      });
    }

    await seedAdmin(transaction);

    await transaction.tariff.upsert({
      where: { code_version: { code: "personal-monthly-demo", version: 1 } },
      create: {
        id: IDS.personalTariff,
        code: "personal-monthly-demo",
        version: 1,
        name: "Почта Премиум — демо",
        description: "Демонстрационная личная подписка; условия и преимущества требуют подтверждения.",
        scope: TariffScope.PERSONAL,
        priceKopecks: BigInt(2_900),
        currency: "RUB",
        active: true,
        demoOnly: true,
        startsAt: now,
      },
      update: {},
    });

    await transaction.tariff.upsert({
      where: { code_version: { code: "company-unpriced-demo", version: 1 } },
      create: {
        id: IDS.companyTariff,
        code: "company-unpriced-demo",
        version: 1,
        name: "Корпоративный сценарий — без цены",
        description: "Демо-запись для проверки схемы. Цена и корпоративные условия не определены.",
        scope: TariffScope.COMPANY,
        priceKopecks: null,
        currency: "RUB",
        active: false,
        demoOnly: true,
      },
      update: {},
    });

    for (const bonus of [
      {
        id: IDS.bonuses[0],
        code: "demo-shipment-benefit",
        title: "Демо-преимущество для отправлений",
        description: "Сценарное преимущество без подтверждённой денежной ставки.",
        category: BonusCategory.SHIPMENT_DISCOUNT,
        scope: BonusScope.BOTH,
      },
      {
        id: IDS.bonuses[1],
        code: "demo-priority-service",
        title: "Демо-приоритетное обслуживание",
        description: "Демонстрационная возможность; доступность и условия не подтверждены.",
        category: BonusCategory.PRIORITY_SERVICE,
        scope: BonusScope.COMPANY,
      },
      {
        id: IDS.bonuses[2],
        code: "demo-partner-offer",
        title: "Демо-предложение партнёра",
        description: "Демонстрационная запись; не означает действующее партнёрство.",
        category: BonusCategory.PARTNER_OFFER,
        scope: BonusScope.BOTH,
      },
    ]) {
      await transaction.bonus.upsert({
        where: { code: bonus.code },
        create: {
          ...bonus,
          valueType: BonusValueType.NONE,
          terms: "Условия не подтверждены; денежная ценность не задана.",
          active: true,
          demoOnly: true,
        },
        update: {},
      });
    }

    for (const [index, subscriptionId] of IDS.personalSubscriptions.entries()) {
      const status = index === 0 ? SubscriptionStatus.ACTIVE : SubscriptionStatus.PAUSED;
      await transaction.subscription.upsert({
        where: { id: subscriptionId },
        create: {
          id: subscriptionId,
          userId: IDS.users[index],
          tariffId: IDS.personalTariff,
          status,
          billingPeriod: BillingPeriod.MONTH,
          priceKopecks: BigInt(2_900),
          currency: "RUB",
          startedAt: now,
          currentPeriodStart: periodStart,
          currentPeriodEnd: periodEnd,
          demoOnly: true,
        },
        update: {},
      });
    }

    await transaction.payment.upsert({
      where: { idempotencyKey: "seed-demo-personal-payment-v1" },
      create: {
        id: "80000000-0000-4000-8000-000000000001",
        userId: IDS.users[0],
        subscriptionId: IDS.personalSubscriptions[0],
        amountKopecks: BigInt(2_900),
        currency: "RUB",
        status: PaymentStatus.SUCCEEDED,
        demoScenario: DemoPaymentScenario.SUCCESS,
        demoOnly: true,
        idempotencyKey: "seed-demo-personal-payment-v1",
        completedAt: now,
      },
      update: {},
    });

    const companyNames = ["Демо-компания Альфа", "Демо-компания Бета"];
    for (const [index, companyId] of IDS.companies.entries()) {
      await transaction.company.upsert({
        where: { id: companyId },
        create: {
          id: companyId,
          legalName: companyNames[index],
          status: CompanyStatus.ACTIVE,
          createdByUserId: IDS.users[index === 0 ? 0 : 2],
        },
        update: {},
      });
    }

    const employeeRows = [
      { companyIndex: 0, userIndex: 0, role: CompanyRole.COMPANY_ADMIN },
      { companyIndex: 0, userIndex: 1, role: CompanyRole.COMPANY_EMPLOYEE },
      { companyIndex: 0, userIndex: 2, role: CompanyRole.COMPANY_EMPLOYEE },
      { companyIndex: 1, userIndex: 2, role: CompanyRole.COMPANY_ADMIN },
      { companyIndex: 1, userIndex: 3, role: CompanyRole.COMPANY_EMPLOYEE },
    ] as const;
    const employeeIds: string[] = [];

    for (const [index, membership] of employeeRows.entries()) {
      const email = DEMO_USERS[membership.userIndex].email;
      const employee = await transaction.companyEmployee.upsert({
        where: {
          companyId_email: {
            companyId: IDS.companies[membership.companyIndex],
            email,
          },
        },
        create: {
          id: IDS.companyEmployees[index],
          companyId: IDS.companies[membership.companyIndex],
          userId: IDS.users[membership.userIndex],
          email,
          role: membership.role,
          status: CompanyEmployeeStatus.ACTIVE,
          joinedAt: now,
        },
        update: {},
      });
      employeeIds.push(employee.id);
    }

    const companySubscriptions: string[] = [];
    for (const [index, companyId] of IDS.companies.entries()) {
      const subscription = await transaction.companySubscription.upsert({
        where: { id: IDS.companySubscriptions[index] },
        create: {
          id: IDS.companySubscriptions[index],
          companyId,
          tariffId: IDS.companyTariff,
          status: SubscriptionStatus.ACTIVE,
          billingPeriod: BillingPeriod.MONTH,
          priceKopecks: null,
          currency: "RUB",
          startedAt: now,
          currentPeriodStart: periodStart,
          currentPeriodEnd: periodEnd,
          demoOnly: true,
        },
        update: {},
      });
      companySubscriptions.push(subscription.id);

      for (const metric of [
        CompanyLimitMetric.SHIPMENTS,
        CompanyLimitMetric.PARCELS,
        CompanyLimitMetric.ADDITIONAL_SERVICES,
        CompanyLimitMetric.EMPLOYEES,
      ]) {
        const usedUnits = metric === CompanyLimitMetric.EMPLOYEES
          ? BigInt(await transaction.companyEmployee.count({
              where: { companyId, status: CompanyEmployeeStatus.ACTIVE },
            }))
          : BigInt(0);
        await transaction.companyLimit.upsert({
          where: {
            companySubscriptionId_metric_periodStart: {
              companySubscriptionId: subscription.id,
              metric,
              periodStart,
            },
          },
          create: {
            companyId,
            companySubscriptionId: subscription.id,
            metric,
            policy: LimitPolicy.HARD,
            maxUnits: null,
            usedUnits,
            periodStart,
            periodEnd,
          },
          update: {},
        });
      }
    }

    const shipmentSeeds = [
      {
        id: "90000000-0000-4000-8000-000000000001",
        companyIndex: 0,
        employeeIndex: 0,
        type: ShipmentType.SHIPMENT,
        key: "seed-company-alpha-shipment-1",
      },
      {
        id: "90000000-0000-4000-8000-000000000002",
        companyIndex: 0,
        employeeIndex: 1,
        type: ShipmentType.PARCEL,
        key: "seed-company-alpha-parcel-1",
      },
      {
        id: "90000000-0000-4000-8000-000000000003",
        companyIndex: 1,
        employeeIndex: 3,
        type: ShipmentType.ADDITIONAL_SERVICE,
        key: "seed-company-beta-service-1",
      },
    ] as const;
    for (const shipment of shipmentSeeds) {
      const companyId = IDS.companies[shipment.companyIndex];
      const idempotencyKey = shipment.key;
      const existing = await transaction.shipment.findUnique({
        where: { companyId_idempotencyKey: { companyId, idempotencyKey } },
      });
      await transaction.shipment.upsert({
        where: {
          companyId_idempotencyKey: {
            companyId,
            idempotencyKey,
          },
        },
        create: {
          id: shipment.id,
          companyId,
          companySubscriptionId: companySubscriptions[shipment.companyIndex],
          companyEmployeeId: employeeIds[shipment.employeeIndex],
          type: shipment.type,
          units: BigInt(1),
          idempotencyKey,
          occurredAt: now,
        },
        update: {},
      });
      if (!existing) {
        const metric =
          shipment.type === ShipmentType.SHIPMENT
            ? CompanyLimitMetric.SHIPMENTS
            : shipment.type === ShipmentType.PARCEL
              ? CompanyLimitMetric.PARCELS
              : CompanyLimitMetric.ADDITIONAL_SERVICES;
        await transaction.companyLimit.updateMany({
          where: {
            companySubscriptionId: companySubscriptions[shipment.companyIndex],
            metric,
            periodStart,
          },
          data: { usedUnits: { increment: BigInt(1) } },
        });
      }
    }

    for (const [index, companyId] of IDS.companies.entries()) {
      const number = `DEMO-${index + 1}-DRAFT`;
      await transaction.invoice.upsert({
        where: { number },
        create: {
          id: `a0000000-0000-4000-8000-00000000000${index + 1}`,
          number,
          companyId,
          companySubscriptionId: companySubscriptions[index],
          status: InvoiceStatus.DRAFT,
          amountKopecks: null,
          currency: "RUB",
          description: "Демо-счёт без установленной корпоративной цены.",
          periodStart,
          periodEnd,
          demoOnly: true,
        },
        update: {},
      });
    }

    await transaction.bonusActivation.upsert({
      where: { id: "b0000000-0000-4000-8000-000000000001" },
      create: {
        id: "b0000000-0000-4000-8000-000000000001",
        bonusId: IDS.bonuses[1],
        userId: IDS.users[0],
        companyId: IDS.companies[0],
        companyEmployeeId: employeeIds[0],
        status: BonusActivationStatus.ACTIVE,
        activatedAt: now,
      },
      update: {},
    });

    const leadId = "c0000000-0000-4000-8000-000000000001";
    await transaction.lead.upsert({
      where: { id: leadId },
      create: {
        id: leadId,
        name: "Демо-заявитель",
        contact: "lead@example.invalid",
        tariffInterest: "Демонстрационная подписка",
        status: LeadStatus.NEW,
        consentVersion: "demo-v1",
        consentedAt: now,
      },
      update: {},
    });
    await transaction.consent.upsert({
      where: { id: "d0000000-0000-4000-8000-000000000001" },
      create: {
        id: "d0000000-0000-4000-8000-000000000001",
        leadId,
        purpose: ConsentPurpose.LEAD_CONTACT,
        policyVersion: "demo-v1",
        acceptedAt: now,
        source: "seed-demo",
      },
      update: {},
    });

    for (const event of [
      {
        id: "e0000000-0000-4000-8000-000000000001",
        eventType: "demo_subscription_active",
        userId: IDS.users[0],
        companyId: IDS.companies[0],
      },
      {
        id: "e0000000-0000-4000-8000-000000000002",
        eventType: "demo_company_created",
        userId: IDS.users[2],
        companyId: IDS.companies[1],
      },
    ]) {
      await transaction.analyticsEvent.upsert({
        where: { id: event.id },
        create: {
          ...event,
          properties: { demo: true } satisfies Prisma.InputJsonObject,
          occurredAt: now,
        },
        update: {},
      });
    }
  }, { timeout: 30_000 });

  console.info("Synthetic PostCode seed data is ready.");
}

main()
  .catch((error: unknown) => {
    console.error("Prisma seed failed.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
