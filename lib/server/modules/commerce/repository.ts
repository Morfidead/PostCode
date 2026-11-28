import {
  BillingPeriod,
  BonusActivationStatus,
  BonusScope,
  DemoPaymentScenario,
  PaymentStatus,
  Prisma,
  SubscriptionStatus,
  TariffScope,
} from "../../../../generated/prisma/client";
import { CommerceConflictError } from "./service-errors";
import type {
  BonusActivationRecord,
  BonusAvailabilityRecord,
  BonusPatch,
  BonusRecord,
  BonusWrite,
  PaymentRecord,
  PaymentTransitionResult,
  PersonalCommerceRepository,
  SubscriptionRecord,
  TariffPatch,
  TariffRecord,
  TariffWrite,
} from "./types";

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function activeTariffWhere(now: Date): Prisma.TariffWhereInput {
  return {
    scope: TariffScope.PERSONAL,
    active: true,
    AND: [
      { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
      { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    ],
  };
}

export class PrismaPersonalCommerceRepository implements PersonalCommerceRepository {
  private async database() {
    return (await import("../../db/prisma")).prisma;
  }

  async listPublicTariffs(now: Date): Promise<TariffRecord[]> {
    const prisma = await this.database();
    return prisma.tariff.findMany({
      where: activeTariffWhere(now),
      orderBy: [{ priceKopecks: "asc" }, { name: "asc" }],
    });
  }

  async getPublicTariff(id: string, now: Date): Promise<TariffRecord | null> {
    const prisma = await this.database();
    return prisma.tariff.findFirst({
      where: { id, ...activeTariffWhere(now) },
    });
  }

  async listAdminTariffs(): Promise<TariffRecord[]> {
    const prisma = await this.database();
    return prisma.tariff.findMany({
      where: { scope: TariffScope.PERSONAL },
      orderBy: [{ code: "asc" }, { version: "desc" }],
    });
  }

  async getTariff(id: string): Promise<TariffRecord | null> {
    const prisma = await this.database();
    return prisma.tariff.findFirst({ where: { id, scope: TariffScope.PERSONAL } });
  }

  async createTariff(input: TariffWrite): Promise<TariffRecord> {
    const prisma = await this.database();
    return prisma.tariff.create({ data: input });
  }

  async updateTariff(id: string, input: TariffPatch): Promise<TariffRecord | null> {
    const prisma = await this.database();
    const current = await prisma.tariff.findFirst({
      where: { id, scope: TariffScope.PERSONAL },
      select: { id: true },
    });
    if (!current) return null;
    return prisma.tariff.update({ where: { id }, data: input });
  }

  async listPublicBonuses(now: Date): Promise<BonusRecord[]> {
    const prisma = await this.database();
    return prisma.bonus.findMany({
      where: {
        active: true,
        scope: { in: [BonusScope.PERSONAL, BonusScope.BOTH] },
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
      },
      orderBy: [{ category: "asc" }, { title: "asc" }],
    });
  }

  async listAdminBonuses(): Promise<BonusRecord[]> {
    const prisma = await this.database();
    return prisma.bonus.findMany({ orderBy: [{ category: "asc" }, { title: "asc" }] });
  }

  async getBonus(id: string): Promise<BonusRecord | null> {
    const prisma = await this.database();
    return prisma.bonus.findUnique({ where: { id } });
  }

  async createBonus(input: BonusWrite): Promise<BonusRecord> {
    const prisma = await this.database();
    return prisma.bonus.create({ data: input });
  }

  async updateBonus(id: string, input: BonusPatch): Promise<BonusRecord | null> {
    const prisma = await this.database();
    const current = await prisma.bonus.findUnique({ where: { id }, select: { id: true } });
    if (!current) return null;
    return prisma.bonus.update({ where: { id }, data: input });
  }

  async listAvailableBonuses(userId: string, now: Date): Promise<BonusAvailabilityRecord[]> {
    const prisma = await this.database();
    const activeSubscription = await prisma.subscription.findFirst({
      where: {
        userId,
        status: SubscriptionStatus.ACTIVE,
        currentPeriodStart: { lte: now },
        currentPeriodEnd: { gt: now },
        tariff: { scope: TariffScope.PERSONAL },
      },
      select: { id: true },
    });
    if (!activeSubscription) return [];

    const bonuses = await prisma.bonus.findMany({
      where: {
        active: true,
        scope: { in: [BonusScope.PERSONAL, BonusScope.BOTH] },
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
      },
      include: { activations: { where: { userId }, select: { id: true } } },
      orderBy: [{ category: "asc" }, { title: "asc" }],
    });
    return bonuses.map(({ activations, ...bonus }) => ({
      bonus,
      hasBeenActivated: activations.length > 0,
    }));
  }

  async listBonusHistory(userId: string): Promise<BonusActivationRecord[]> {
    const prisma = await this.database();
    return prisma.bonusActivation.findMany({
      where: { userId, companyId: null },
      include: { bonus: true, subscription: true },
      orderBy: { activatedAt: "desc" },
    });
  }

  async activateBonus(
    userId: string,
    bonusId: string,
    now: Date,
  ): Promise<BonusActivationRecord | null> {
    const prisma = await this.database();
    try {
      return await prisma.$transaction(async (transaction) => {
        const [bonus, subscription] = await Promise.all([
          transaction.bonus.findFirst({
            where: {
              id: bonusId,
              active: true,
              scope: { in: [BonusScope.PERSONAL, BonusScope.BOTH] },
              AND: [
                { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
                { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
              ],
            },
          }),
          transaction.subscription.findFirst({
            where: {
              userId,
              status: SubscriptionStatus.ACTIVE,
              currentPeriodStart: { lte: now },
              currentPeriodEnd: { gt: now },
              tariff: { scope: TariffScope.PERSONAL },
            },
            orderBy: { currentPeriodEnd: "desc" },
          }),
        ]);
        if (!bonus || !subscription || !subscription.currentPeriodEnd) return null;

        const alreadyActivated = await transaction.bonusActivation.findFirst({
          where: { userId, bonusId, companyId: null },
          select: { id: true },
        });
        if (alreadyActivated) {
          throw new CommerceConflictError("BONUS_ALREADY_ACTIVATED", "Бонус уже активирован.");
        }

        const expiresAt = bonus.endsAt && bonus.endsAt < subscription.currentPeriodEnd
          ? bonus.endsAt
          : subscription.currentPeriodEnd;
        return transaction.bonusActivation.create({
          data: {
            userId,
            bonusId,
            subscriptionId: subscription.id,
            status: BonusActivationStatus.ACTIVE,
            activatedAt: now,
            expiresAt,
          },
          include: { bonus: true, subscription: true },
        });
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new CommerceConflictError("BONUS_ALREADY_ACTIVATED", "Бонус уже активирован.");
      }
      throw error;
    }
  }

  async getCurrentSubscription(userId: string, now: Date): Promise<SubscriptionRecord | null> {
    const prisma = await this.database();
    return prisma.$transaction(async (transaction) => {
      await this.expireDueRecords(transaction, userId, now);
      return transaction.subscription.findFirst({
        where: {
          userId,
          status: { in: [SubscriptionStatus.PENDING, SubscriptionStatus.ACTIVE, SubscriptionStatus.PAUSED] },
        },
        include: { tariff: true },
        orderBy: { createdAt: "desc" },
      });
    });
  }

  async listSubscriptionHistory(userId: string, now: Date): Promise<SubscriptionRecord[]> {
    const prisma = await this.database();
    return prisma.$transaction(async (transaction) => {
      await this.expireDueRecords(transaction, userId, now);
      return transaction.subscription.findMany({
        where: { userId },
        include: { tariff: true },
        orderBy: { createdAt: "desc" },
      });
    });
  }

  async createSubscription(
    userId: string,
    tariffId: string,
    now: Date,
  ): Promise<SubscriptionRecord | null> {
    const prisma = await this.database();
    try {
      return await prisma.$transaction(async (transaction) => {
        await this.expireDueRecords(transaction, userId, now);
        const tariff = await transaction.tariff.findFirst({
          where: { id: tariffId, ...activeTariffWhere(now) },
        });
        if (!tariff || tariff.priceKopecks === null) return null;

        const existing = await transaction.subscription.findFirst({
          where: {
            userId,
            status: { in: [SubscriptionStatus.PENDING, SubscriptionStatus.ACTIVE, SubscriptionStatus.PAUSED] },
          },
          select: { id: true },
        });
        if (existing) {
          throw new CommerceConflictError("OPEN_SUBSCRIPTION_EXISTS", "У пользователя уже есть незавершённая подписка.");
        }

        return transaction.subscription.create({
          data: {
            userId,
            tariffId: tariff.id,
            status: SubscriptionStatus.PENDING,
            billingPeriod: tariff.billingPeriod,
            priceKopecks: tariff.priceKopecks,
            currency: tariff.currency,
            demoOnly: true,
          },
          include: { tariff: true },
        });
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new CommerceConflictError("OPEN_SUBSCRIPTION_EXISTS", "У пользователя уже есть незавершённая подписка.");
      }
      throw error;
    }
  }

  async transitionSubscription(
    userId: string,
    subscriptionId: string | null,
    action: "pause" | "resume" | "cancel",
    now: Date,
  ): Promise<SubscriptionRecord | null> {
    const prisma = await this.database();
    return prisma.$transaction(async (transaction) => {
      await this.expireDueRecords(transaction, userId, now);
      const current = await transaction.subscription.findFirst({
        where: {
          userId,
          ...(subscriptionId ? { id: subscriptionId } : {}),
          status: { in: [SubscriptionStatus.PENDING, SubscriptionStatus.ACTIVE, SubscriptionStatus.PAUSED] },
        },
        include: { tariff: true },
        orderBy: { createdAt: "desc" },
      });
      if (!current) return null;

      if (action === "pause" && current.status !== SubscriptionStatus.ACTIVE) {
        throw new CommerceConflictError("INVALID_SUBSCRIPTION_STATE", "Приостановить можно только активную подписку.");
      }
      if (action === "resume" && current.status !== SubscriptionStatus.PAUSED) {
        throw new CommerceConflictError("INVALID_SUBSCRIPTION_STATE", "Возобновить можно только приостановленную подписку.");
      }
      if (action === "resume" && (!current.currentPeriodEnd || current.currentPeriodEnd <= now)) {
        await transaction.subscription.update({
          where: { id: current.id },
          data: { status: SubscriptionStatus.EXPIRED },
        });
        return transaction.subscription.findUniqueOrThrow({
          where: { id: current.id },
          include: { tariff: true },
        });
      }

      const status = action === "pause"
        ? SubscriptionStatus.PAUSED
        : action === "resume"
          ? SubscriptionStatus.ACTIVE
          : SubscriptionStatus.CANCELLED;
      return transaction.subscription.update({
        where: { id: current.id },
        data: {
          status,
          ...(action === "cancel" ? { cancelledAt: now } : {}),
        },
        include: { tariff: true },
      });
    });
  }

  async createDemoPayment(
    userId: string,
    subscriptionId: string,
    idempotencyKey: string,
    now: Date,
  ): Promise<PaymentRecord | null> {
    const prisma = await this.database();
    try {
      return await prisma.$transaction(async (transaction) => {
        await this.expireDueRecords(transaction, userId, now);
        const existingByKey = await transaction.payment.findUnique({
          where: { idempotencyKey },
          include: { subscription: { include: { tariff: true } } },
        });
        if (existingByKey) {
          if (existingByKey.userId !== userId || existingByKey.subscriptionId !== subscriptionId) {
            throw new CommerceConflictError("IDEMPOTENCY_KEY_REUSED", "Ключ идемпотентности уже использован.");
          }
          return existingByKey;
        }

        const subscription = await transaction.subscription.findFirst({
          where: {
            id: subscriptionId,
            userId,
            status: { in: [
              SubscriptionStatus.PENDING,
              SubscriptionStatus.ACTIVE,
              SubscriptionStatus.PAUSED,
              SubscriptionStatus.EXPIRED,
            ] },
          },
          include: { tariff: true },
        });
        if (!subscription || !subscription.demoOnly) return null;
        if (
          subscription.status !== SubscriptionStatus.PENDING &&
          !subscription.currentPeriodEnd
        ) {
          throw new CommerceConflictError(
            "INVALID_SUBSCRIPTION_PERIOD",
            "У подписки отсутствует окончание периода.",
          );
        }

        const pending = await transaction.payment.findFirst({
          where: { subscriptionId, userId, status: PaymentStatus.PENDING },
          include: { subscription: { include: { tariff: true } } },
        });
        if (pending) {
          throw new CommerceConflictError("PENDING_PAYMENT_EXISTS", "Для подписки уже ожидается demo-платёж.");
        }

        return transaction.payment.create({
          data: {
            userId,
            subscriptionId,
            amountKopecks: subscription.priceKopecks,
            currency: subscription.currency,
            status: PaymentStatus.PENDING,
            demoScenario: null,
            demoOnly: true,
            idempotencyKey,
          },
          include: { subscription: { include: { tariff: true } } },
        });
      });
    } catch (error) {
      if (error instanceof CommerceConflictError) throw error;
      if (isUniqueConstraintError(error)) {
        const existing = await prisma.payment.findUnique({
          where: { idempotencyKey },
          include: { subscription: { include: { tariff: true } } },
        });
        if (existing) {
          if (existing.userId === userId && existing.subscriptionId === subscriptionId) return existing;
          throw new CommerceConflictError("IDEMPOTENCY_KEY_REUSED", "Ключ идемпотентности уже использован.");
        }
        throw new CommerceConflictError("PENDING_PAYMENT_EXISTS", "Для подписки уже ожидается demo-платёж.");
      }
      throw error;
    }
  }

  async transitionDemoPayment(
    userId: string,
    paymentId: string,
    outcome: "SUCCEEDED" | "FAILED",
    now: Date,
  ): Promise<PaymentTransitionResult | null> {
    const prisma = await this.database();
    return prisma.$transaction(async (transaction) => {
      const current = await transaction.payment.findFirst({
        where: { id: paymentId, userId },
        include: { subscription: { include: { tariff: true } } },
      });
      if (!current) return null;
      if (current.status === outcome) return { payment: current, transitioned: false };
      if (current.status !== PaymentStatus.PENDING) {
        throw new CommerceConflictError("PAYMENT_ALREADY_PROCESSED", "Платёж уже обработан.");
      }
      if (!current.demoOnly || !current.subscriptionId || !current.subscription) {
        throw new CommerceConflictError("NOT_A_PERSONAL_DEMO_PAYMENT", "Операция не является личным demo-платежом.");
      }

      const changedPayment = await transaction.payment.updateMany({
        where: {
          id: paymentId,
          userId,
          status: PaymentStatus.PENDING,
          demoOnly: true,
        },
        data: {
          status: outcome,
          demoScenario: outcome === PaymentStatus.SUCCEEDED
            ? DemoPaymentScenario.SUCCESS
            : DemoPaymentScenario.FAILURE,
          completedAt: now,
        },
      });
      if (changedPayment.count !== 1) {
        const fresh = await transaction.payment.findFirst({
          where: { id: paymentId, userId },
          include: { subscription: { include: { tariff: true } } },
        });
        if (fresh?.status === outcome) return { payment: fresh, transitioned: false };
        throw new CommerceConflictError("PAYMENT_ALREADY_PROCESSED", "Платёж уже обработан.");
      }

      if (outcome === PaymentStatus.SUCCEEDED) {
        const subscription = current.subscription;
        if (
          subscription.status !== SubscriptionStatus.PENDING &&
          subscription.status !== SubscriptionStatus.ACTIVE &&
          subscription.status !== SubscriptionStatus.PAUSED &&
          subscription.status !== SubscriptionStatus.EXPIRED
        ) {
          throw new CommerceConflictError("INVALID_SUBSCRIPTION_STATE", "Подписку нельзя активировать или продлить.");
        }
        if (
          subscription.status !== SubscriptionStatus.PENDING &&
          !subscription.currentPeriodEnd
        ) {
          throw new CommerceConflictError("INVALID_SUBSCRIPTION_PERIOD", "У подписки отсутствует окончание периода.");
        }

        const isInitialPeriod = subscription.status === SubscriptionStatus.PENDING;
        const periodStart = isInitialPeriod
          ? now
          : subscription.currentPeriodEnd && subscription.currentPeriodEnd > now
            ? subscription.currentPeriodEnd
            : now;
        const periodEnd = addBillingPeriod(periodStart, subscription.billingPeriod);
        const nextStatus =
          subscription.status === SubscriptionStatus.PAUSED &&
          subscription.currentPeriodEnd !== null &&
          subscription.currentPeriodEnd > now
            ? SubscriptionStatus.PAUSED
            : SubscriptionStatus.ACTIVE;
        const changedSubscription = await transaction.subscription.updateMany({
          where: {
            id: subscription.id,
            userId,
            status: subscription.status,
            currentPeriodEnd: subscription.currentPeriodEnd,
          },
          data: {
            status: nextStatus,
            startedAt: subscription.startedAt ?? now,
            currentPeriodStart: periodStart,
            currentPeriodEnd: periodEnd,
          },
        });
        if (changedSubscription.count !== 1) {
          throw new CommerceConflictError("SUBSCRIPTION_ALREADY_CHANGED", "Подписка уже была изменена.");
        }
      }

      return {
        payment: await transaction.payment.findUniqueOrThrow({
          where: { id: paymentId },
          include: { subscription: { include: { tariff: true } } },
        }),
        transitioned: true,
      };
    });
  }

  async listPaymentHistory(userId: string): Promise<PaymentRecord[]> {
    const prisma = await this.database();
    return prisma.payment.findMany({
      where: { userId, subscriptionId: { not: null }, demoOnly: true },
      include: { subscription: { include: { tariff: true } } },
      orderBy: { createdAt: "desc" },
    });
  }

  private async expireDueRecords(
    transaction: Prisma.TransactionClient,
    userId: string,
    now: Date,
  ): Promise<void> {
    await transaction.subscription.updateMany({
      where: {
        userId,
        status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAUSED] },
        currentPeriodEnd: { lte: now },
      },
      data: { status: SubscriptionStatus.EXPIRED },
    });
    await transaction.bonusActivation.updateMany({
      where: {
        userId,
        status: BonusActivationStatus.ACTIVE,
        OR: [
          { expiresAt: { lte: now } },
          {
            expiresAt: null,
            subscription: { currentPeriodEnd: { lte: now } },
          },
        ],
      },
      data: { status: BonusActivationStatus.EXPIRED },
    });
  }
}

export function addBillingPeriod(start: Date, period: BillingPeriod): Date {
  const result = new Date(start);
  const originalDay = result.getUTCDate();
  result.setUTCDate(1);
  if (period === BillingPeriod.MONTH) {
    result.setUTCMonth(result.getUTCMonth() + 1);
  } else {
    result.setUTCFullYear(result.getUTCFullYear() + 1);
  }
  const daysInTargetMonth = new Date(Date.UTC(
    result.getUTCFullYear(),
    result.getUTCMonth() + 1,
    0,
  )).getUTCDate();
  result.setUTCDate(Math.min(originalDay, daysInTargetMonth));
  return result;
}

export const personalCommerceRepository = new PrismaPersonalCommerceRepository();
