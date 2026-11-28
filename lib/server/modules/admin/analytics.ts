import {
  CompanyEmployeeStatus,
  CompanyStatus,
  PaymentStatus,
  SubscriptionStatus,
  TariffScope,
  UserStatus,
} from "../../../../generated/prisma/client";
import { ApiError } from "../../http/api";
import { Prisma } from "../../../../generated/prisma/client";
import {
  buildRevenueForecast,
  calculateArpuKopecks,
  calculateChurnRate,
  calculateConversionRate,
  calculateMonthlyRecurringKopecks,
  type RecurringSubscription,
} from "../../../finance";
import type { AnalyticsQuery } from "./schemas";

type RevenueRow = { day: string; demoOnly: boolean; amount: bigint; count: bigint };

function dateRange(query: AnalyticsQuery, now: Date): { from: Date; to: Date } {
  const to = query.to ?? now;
  const from = query.from ?? new Date(to.getTime() - 29 * 24 * 60 * 60 * 1000);
  if (from > to) throw new ApiError(400, "INVALID_DATE_RANGE", "Некорректный диапазон дат.");
  if (to.getTime() - from.getTime() > 366 * 24 * 60 * 60 * 1000) {
    throw new ApiError(400, "DATE_RANGE_TOO_LARGE", "Максимальный период аналитики — 366 дней.");
  }
  return { from, to };
}

function buildDailySeries(from: Date, to: Date, rows: RevenueRow[]) {
  const days = new Map<string, { revenueKopecks: bigint; demoPaymentsKopecks: bigint; paymentCount: number; demoPaymentCount: number }>();
  const firstDay = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const lastDay = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()));
  for (let cursor = firstDay; cursor <= lastDay; cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000)) {
    days.set(cursor.toISOString().slice(0, 10), {
      revenueKopecks: 0n,
      demoPaymentsKopecks: 0n,
      paymentCount: 0,
      demoPaymentCount: 0,
    });
  }
  for (const row of rows) {
    const bucket = days.get(row.day);
    if (!bucket) continue;
    if (row.demoOnly) {
      bucket.demoPaymentsKopecks += row.amount;
      bucket.demoPaymentCount += Number(row.count);
    } else {
      bucket.revenueKopecks += row.amount;
      bucket.paymentCount += Number(row.count);
    }
  }
  return [...days.entries()].map(([date, value]) => ({ date, ...value }));
}

export class AdminAnalyticsService {
  constructor(private readonly clock: () => Date = () => new Date()) {}

  async overview(query: AnalyticsQuery = {}) {
    const now = this.clock();
    const { from, to } = dateRange(query, now);
    const todayFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const mauFrom = new Date(todayFrom.getTime() - 29 * 24 * 60 * 60 * 1000);
    const { prisma } = await import("../../db/prisma");

    const [
      dauRows,
      mauRows,
      registrations,
      leadCount,
      eventGroups,
      siteVisits,
      activePersonal,
      activeCompanies,
    ] = await Promise.all([
      prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
        SELECT COUNT(DISTINCT event."userId")::bigint AS count
        FROM "analytics_events" AS event
        JOIN "users" AS user_record ON user_record."id" = event."userId"
        WHERE event."occurredAt" >= ${todayFrom}
          AND event."occurredAt" <= ${now}
          AND user_record."status" = 'ACTIVE'::"UserStatus"
          AND user_record."deletedAt" IS NULL
      `),
      prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
        SELECT COUNT(DISTINCT event."userId")::bigint AS count
        FROM "analytics_events" AS event
        JOIN "users" AS user_record ON user_record."id" = event."userId"
        WHERE event."occurredAt" >= ${mauFrom}
          AND event."occurredAt" <= ${now}
          AND user_record."status" = 'ACTIVE'::"UserStatus"
          AND user_record."deletedAt" IS NULL
      `),
      prisma.user.count({
        where: { status: UserStatus.ACTIVE, deletedAt: null, createdAt: { gte: from, lte: to } },
      }),
      prisma.lead.count({ where: { createdAt: { gte: from, lte: to } } }),
      prisma.analyticsEvent.groupBy({
        by: ["eventType"],
        where: { occurredAt: { gte: from, lte: to } },
        _count: { _all: true },
      }),
      prisma.analyticsEvent.count({
        where: { eventType: "SITE_VISIT", occurredAt: { gte: from, lte: to } },
      }),
      prisma.subscription.findMany({
        where: {
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: { lte: now },
          currentPeriodEnd: { gt: now },
          user: { status: UserStatus.ACTIVE, deletedAt: null },
          tariff: { scope: TariffScope.PERSONAL },
        },
        select: {
          userId: true,
          demoOnly: true,
          priceKopecks: true,
          billingPeriod: true,
          user: { select: { createdAt: true } },
        },
      }),
      prisma.companySubscription.findMany({
        where: {
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: { lte: now },
          currentPeriodEnd: { gt: now },
          company: { status: CompanyStatus.ACTIVE },
        },
        select: {
          companyId: true,
          demoOnly: true,
          priceKopecks: true,
          billingPeriod: true,
        },
      }),
    ]);

    const dau = Number(dauRows[0]?.count ?? 0n);
    const mau = Number(mauRows[0]?.count ?? 0n);
    const personalSubscriptions: RecurringSubscription[] = activePersonal.map((subscription) => ({
      priceKopecks: subscription.priceKopecks,
      billingPeriod: subscription.billingPeriod,
      demoOnly: subscription.demoOnly,
    }));
    const companySubscriptions: RecurringSubscription[] = activeCompanies.flatMap((subscription) =>
      subscription.priceKopecks === null
        ? []
        : [{
          priceKopecks: subscription.priceKopecks,
          billingPeriod: subscription.billingPeriod,
          demoOnly: subscription.demoOnly,
        }],
    );
    const mrr = calculateMonthlyRecurringKopecks([...personalSubscriptions, ...companySubscriptions]);
    const demoMrr = calculateMonthlyRecurringKopecks(
      [...personalSubscriptions, ...companySubscriptions].filter((subscription) => subscription.demoOnly),
    );
    const payingAccounts = new Set([
      ...activePersonal.filter((subscription) => !subscription.demoOnly).map((subscription) => `user:${subscription.userId}`),
      ...activeCompanies.filter((subscription) => !subscription.demoOnly).map((subscription) => `company:${subscription.companyId}`),
    ]).size;
    const arpu = calculateArpuKopecks(mrr, payingAccounts);
    const realSubscribers = new Set(activePersonal
      .filter((item) => !item.demoOnly && item.user.createdAt >= from && item.user.createdAt <= to)
      .map((item) => item.userId)).size;
    const registeredConversion = calculateConversionRate(realSubscribers, registrations);
    const groupCounts = Object.fromEntries(eventGroups.map((group) => [group.eventType, group._count._all]));

    return {
      period: { from, to },
      activeUsers: { dau, mau },
      registrations,
      leads: leadCount,
      eventCounts: groupCounts,
      siteVisitEvents: siteVisits,
      visitorToRegistrationConversion: null,
      registeredToRealSubscriberConversion: registeredConversion,
      monthlyRecurringRevenueKopecks: mrr,
      demoMonthlyRecurringRevenueKopecks: demoMrr,
      arpuKopecks: arpu,
      realPayingAccounts: payingAccounts,
      activeSubscriptions: {
        personal: activePersonal.length,
        personalDemo: activePersonal.filter((subscription) => subscription.demoOnly).length,
        corporate: activeCompanies.length,
        corporateDemo: activeCompanies.filter((subscription) => subscription.demoOnly).length,
      },
      warnings: [
        "Уникальные анонимные посетители не идентифицируются; конверсия посетителей в регистрации не рассчитывается.",
        ...(registeredConversion === null ? ["Нет регистраций в выбранном периоде для расчёта конверсии."] : []),
      ],
    };
  }

  async finance(query: AnalyticsQuery = {}) {
    const now = this.clock();
    const { from, to } = dateRange(query, now);
    const { prisma } = await import("../../db/prisma");
    const [
      personal,
      corporate,
      successfulRealPayments,
      successfulDemoPayments,
    ] = await Promise.all([
      prisma.subscription.findMany({
        where: {
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: { lte: now },
          currentPeriodEnd: { gt: now },
          demoOnly: false,
          user: { status: UserStatus.ACTIVE, deletedAt: null },
          tariff: { scope: TariffScope.PERSONAL },
        },
        select: { userId: true, priceKopecks: true, billingPeriod: true },
      }),
      prisma.companySubscription.findMany({
        where: {
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: { lte: now },
          currentPeriodEnd: { gt: now },
          demoOnly: false,
          company: { status: CompanyStatus.ACTIVE },
        },
        select: { companyId: true, priceKopecks: true, billingPeriod: true },
      }),
      prisma.payment.aggregate({
        where: {
          status: PaymentStatus.SUCCEEDED,
          demoOnly: false,
          completedAt: { gte: from, lte: to },
        },
        _sum: { amountKopecks: true },
        _count: { _all: true },
      }),
      prisma.payment.aggregate({
        where: {
          status: PaymentStatus.SUCCEEDED,
          demoOnly: true,
          completedAt: { gte: from, lte: to },
        },
        _sum: { amountKopecks: true },
        _count: { _all: true },
      }),
    ]);

    const realPersonalMrr = calculateMonthlyRecurringKopecks(personal.map((item) => ({
      priceKopecks: item.priceKopecks,
      billingPeriod: item.billingPeriod,
      demoOnly: false,
    })));
    const realCompanyMrr = calculateMonthlyRecurringKopecks(corporate.flatMap((item) =>
      item.priceKopecks === null
        ? []
        : [{
          priceKopecks: item.priceKopecks,
          billingPeriod: item.billingPeriod,
          demoOnly: false,
        }],
    ));
    const mrr = realPersonalMrr + realCompanyMrr;
    const realPayingAccounts = new Set([
      ...personal.map((item) => `personal:${item.userId}`),
      ...corporate.map((item) => `company:${item.companyId}`),
    ]).size;
    const arpu = calculateArpuKopecks(mrr, realPayingAccounts);
    const rows = await prisma.$queryRaw<RevenueRow[]>(Prisma.sql`
      SELECT
        to_char(date_trunc('day', "completedAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
        "demoOnly" AS "demoOnly",
        COALESCE(SUM("amountKopecks"), 0)::bigint AS amount,
        COUNT(*)::bigint AS count
      FROM "payments"
      WHERE "status" = 'SUCCEEDED'::"PaymentStatus"
        AND "completedAt" >= ${from}
        AND "completedAt" <= ${to}
      GROUP BY 1, 2
      ORDER BY 1 ASC, 2 ASC
    `);

    let forecast: ReturnType<typeof buildRevenueForecast> | null = null;
    if (query.forecastMonths !== undefined && query.monthlyGrowthBasisPoints !== undefined) {
      forecast = buildRevenueForecast(mrr, query.forecastMonths, query.monthlyGrowthBasisPoints);
    }
    return {
      period: { from, to },
      actualRevenueKopecks: successfulRealPayments._sum.amountKopecks ?? 0n,
      actualPaymentCount: successfulRealPayments._count._all,
      demoPaymentAmountKopecks: successfulDemoPayments._sum.amountKopecks ?? 0n,
      demoPaymentCount: successfulDemoPayments._count._all,
      mrrKopecks: mrr,
      personalMrrKopecks: realPersonalMrr,
      corporateMrrKopecks: realCompanyMrr,
      arpuKopecks: arpu,
      cacKopecks: null,
      ltvKopecks: null,
      forecast: forecast?.map((point) => ({ ...point, revenueKopecks: point.revenueKopecks.toString() })) ?? null,
      forecastAssumptions: forecast
        ? { months: query.forecastMonths, monthlyGrowthBasisPoints: query.monthlyGrowthBasisPoints, basis: "MRR; no acquisition or churn assumptions" }
        : null,
      revenueByDay: buildDailySeries(from, to, rows).map((item) => ({
        ...item,
        revenueKopecks: item.revenueKopecks.toString(),
        demoPaymentsKopecks: item.demoPaymentsKopecks.toString(),
      })),
      warnings: [
        "MRR и ARPU исключают demoOnly подписки и платежи.",
        ...(arpu === null ? ["ARPU не рассчитывается без реальных платящих аккаунтов."] : []),
        "CAC не рассчитывается: данные о расходах на привлечение отсутствуют.",
        "LTV не рассчитывается: недостаточно истории реальной выручки по клиентским когортам.",
        ...(!forecast ? ["Прогноз не рассчитан: задайте forecastMonths и monthlyGrowthBasisPoints явно."] : []),
      ],
    };
  }

  async subscriptions(query: AnalyticsQuery = {}) {
    const now = this.clock();
    const { from, to } = dateRange(query, now);
    const { prisma } = await import("../../db/prisma");
    const [
      activePersonal,
      activePersonalDemo,
      activeCorporate,
      activeCorporateDemo,
      startedPersonal,
      startedPersonalDemo,
      startedCorporate,
      startedCorporateDemo,
      cancelledPersonal,
      cancelledPersonalDemo,
      cancelledCorporate,
      cancelledCorporateDemo,
      personalAtStart,
    ] = await Promise.all([
      prisma.subscription.count({
        where: {
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: { lte: now },
          currentPeriodEnd: { gt: now },
          demoOnly: false,
          user: { status: UserStatus.ACTIVE, deletedAt: null },
        },
      }),
      prisma.subscription.count({
        where: {
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: { lte: now },
          currentPeriodEnd: { gt: now },
          demoOnly: true,
          user: { status: UserStatus.ACTIVE, deletedAt: null },
        },
      }),
      prisma.companySubscription.count({
        where: {
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: { lte: now },
          currentPeriodEnd: { gt: now },
          demoOnly: false,
          company: { status: CompanyStatus.ACTIVE },
        },
      }),
      prisma.companySubscription.count({
        where: {
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: { lte: now },
          currentPeriodEnd: { gt: now },
          demoOnly: true,
          company: { status: CompanyStatus.ACTIVE },
        },
      }),
      prisma.subscription.count({ where: { startedAt: { gte: from, lte: to }, demoOnly: false } }),
      prisma.subscription.count({ where: { startedAt: { gte: from, lte: to }, demoOnly: true } }),
      prisma.companySubscription.count({
        where: { startedAt: { gte: from, lte: to }, demoOnly: false },
      }),
      prisma.companySubscription.count({
        where: { startedAt: { gte: from, lte: to }, demoOnly: true },
      }),
      prisma.subscription.count({
        where: {
          status: SubscriptionStatus.CANCELLED,
          cancelledAt: { gte: from, lte: to },
          demoOnly: false,
        },
      }),
      prisma.subscription.count({
        where: {
          status: SubscriptionStatus.CANCELLED,
          cancelledAt: { gte: from, lte: to },
          demoOnly: true,
        },
      }),
      prisma.companySubscription.count({
        where: {
          status: SubscriptionStatus.CANCELLED,
          cancelledAt: { gte: from, lte: to },
        },
      }),
      prisma.companySubscription.count({
        where: {
          status: SubscriptionStatus.CANCELLED,
          cancelledAt: { gte: from, lte: to },
          demoOnly: true,
        },
      }),
      prisma.subscription.count({
        where: {
          currentPeriodStart: { lte: from },
          currentPeriodEnd: { gt: from },
          demoOnly: false,
          user: { status: UserStatus.ACTIVE, deletedAt: null },
          OR: [
            { status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAUSED] } },
            { status: SubscriptionStatus.CANCELLED, cancelledAt: { gt: from } },
          ],
        },
      }),
    ]);
    const churnRate = calculateChurnRate(cancelledPersonal, personalAtStart);
    return {
      period: { from, to },
      active: {
        personal: activePersonal + activePersonalDemo,
        personalReal: activePersonal,
        personalDemo: activePersonalDemo,
        corporate: activeCorporate + activeCorporateDemo,
        corporateReal: activeCorporate,
        corporateDemo: activeCorporateDemo,
      },
      started: {
        personal: startedPersonal + startedPersonalDemo,
        personalReal: startedPersonal,
        personalDemo: startedPersonalDemo,
        corporate: startedCorporate + startedCorporateDemo,
        corporateReal: startedCorporate,
        corporateDemo: startedCorporateDemo,
      },
      cancelled: {
        personal: cancelledPersonal + cancelledPersonalDemo,
        personalReal: cancelledPersonal,
        personalDemo: cancelledPersonalDemo,
        corporate: cancelledCorporate + cancelledCorporateDemo,
        corporateReal: cancelledCorporate,
        corporateDemo: cancelledCorporateDemo,
      },
      churnRate,
      churnFormula: "real personal cancellations during period / real personal subscriptions active at period start",
      warnings: [
        ...(churnRate === null ? ["Churn rate не рассчитывается: в начале периода не было активных реальных личных подписок."] : []),
        "Demo-подписки в churn rate не включаются и возвращаются отдельно.",
      ],
    };
  }

  async companies(query: AnalyticsQuery = {}) {
    const now = this.clock();
    const { from, to } = dateRange(query, now);
    const { prisma } = await import("../../db/prisma");
    const [
      companyCount,
      activeCompanies,
      activeSubscriptions,
      activeDemoSubscriptions,
      activeEmployees,
      shipmentCount,
      shipments,
    ] =
      await Promise.all([
        prisma.company.count({ where: { createdAt: { gte: from, lte: to } } }),
        prisma.company.count({ where: { status: CompanyStatus.ACTIVE } }),
        prisma.companySubscription.count({
          where: {
            status: SubscriptionStatus.ACTIVE,
            currentPeriodStart: { lte: now },
            currentPeriodEnd: { gt: now },
            company: { status: CompanyStatus.ACTIVE },
          },
        }),
        prisma.companySubscription.count({
          where: {
            status: SubscriptionStatus.ACTIVE,
            currentPeriodStart: { lte: now },
            currentPeriodEnd: { gt: now },
            demoOnly: true,
            company: { status: CompanyStatus.ACTIVE },
          },
        }),
        prisma.companyEmployee.count({
          where: {
            status: CompanyEmployeeStatus.ACTIVE,
            company: { status: CompanyStatus.ACTIVE },
            user: { status: UserStatus.ACTIVE, deletedAt: null },
          },
        }),
        prisma.shipment.count({ where: { occurredAt: { gte: from, lte: to } } }),
        prisma.shipment.groupBy({
          by: ["type"],
          where: { occurredAt: { gte: from, lte: to } },
          _sum: { units: true },
          _count: { _all: true },
        }),
      ]);
    return {
      period: { from, to },
      companiesCreated: companyCount,
      activeCompanies,
      activeSubscriptions,
      activeDemoSubscriptions,
      activeRealSubscriptions: activeSubscriptions - activeDemoSubscriptions,
      activeEmployees,
      shipmentRecords: shipmentCount,
      usageByType: shipments.map((item) => ({
        type: item.type,
        records: item._count._all,
        units: item._sum.units ?? 0n,
      })),
      warnings: [
        "Demo-подписки отделены от реальных; денежные показатели приведены отдельно в финансовой аналитике.",
        "Корпоративная usage-аналитика отражает зарегистрированные usage-записи и не подтверждает фактическую доставку отправлений.",
      ],
    };
  }
}

export const adminAnalyticsService = new AdminAnalyticsService();
