import {
  BillingPeriod,
  BonusScope,
  BonusValueType,
  SubscriptionStatus,
  TariffScope,
} from "../../../../generated/prisma/client";
import { ApiError } from "../../http/api";
import { CommerceConflictError } from "./service-errors";
import type {
  BonusPatch,
  BonusWrite,
  PersonalCommerceRepository,
  TariffPatch,
  TariffWrite,
} from "./types";
import type {
  CreateBonusInput,
  CreateTariffInput,
  DemoPaymentInput,
  PaymentTransitionInput,
  UpdateBonusInput,
  UpdateTariffInput,
} from "./schemas";
import { personalCommerceRepository } from "./repository";

const DEFAULT_BILLING_PERIOD = BillingPeriod.MONTH;

export class PersonalCommerceService {
  constructor(
    private readonly repository: PersonalCommerceRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  listTariffs() {
    return this.repository.listPublicTariffs(this.clock());
  }

  async getTariff(id: string) {
    const tariff = await this.repository.getPublicTariff(id, this.clock());
    if (!tariff) throw new ApiError(404, "TARIFF_NOT_FOUND", "Тариф недоступен.");
    return tariff;
  }

  listAdminTariffs() {
    return this.repository.listAdminTariffs();
  }

  async createTariff(input: CreateTariffInput) {
    const priceKopecks = parsePrice(input.priceKopecks);
    const active = input.active ?? false;
    if (active && priceKopecks === null) {
      throw new ApiError(400, "TARIFF_PRICE_REQUIRED", "Активному тарифу нужна цена в копейках.");
    }

    const data: TariffWrite = {
      code: input.code,
      version: input.version,
      name: input.name,
      description: input.description,
      scope: TariffScope.PERSONAL,
      priceKopecks,
      currency: "RUB",
      billingPeriod: input.billingPeriod ?? DEFAULT_BILLING_PERIOD,
      active,
      demoOnly: true,
      startsAt: input.startsAt ?? null,
      endsAt: input.endsAt ?? null,
    };
    validateDateRange(data.startsAt, data.endsAt, "TARIFF_DATE_RANGE_INVALID");
    try {
      return await this.repository.createTariff(data);
    } catch (error) {
      if (isUniqueConflict(error)) {
        throw new ApiError(409, "TARIFF_VERSION_EXISTS", "Такая версия тарифа уже существует.");
      }
      throw error;
    }
  }

  async updateTariff(id: string, input: UpdateTariffInput) {
    const current = await this.repository.getTariff(id);
    if (!current) throw new ApiError(404, "TARIFF_NOT_FOUND", "Тариф не найден.");

    const priceKopecks = input.priceKopecks === undefined
      ? current.priceKopecks
      : parsePrice(input.priceKopecks);
    const active = input.active ?? current.active;
    const startsAt = input.startsAt === undefined ? current.startsAt : input.startsAt;
    const endsAt = input.endsAt === undefined ? current.endsAt : input.endsAt;
    if (active && priceKopecks === null) {
      throw new ApiError(400, "TARIFF_PRICE_REQUIRED", "Активному тарифу нужна цена в копейках.");
    }
    validateDateRange(startsAt, endsAt, "TARIFF_DATE_RANGE_INVALID");

    const patch: TariffPatch = {
      ...(input.name === undefined ? {} : { name: input.name }),
      ...(input.description === undefined ? {} : { description: input.description }),
      ...(input.priceKopecks === undefined ? {} : { priceKopecks }),
      ...(input.billingPeriod === undefined ? {} : { billingPeriod: input.billingPeriod }),
      ...(input.active === undefined ? {} : { active }),
      ...(input.startsAt === undefined ? {} : { startsAt }),
      ...(input.endsAt === undefined ? {} : { endsAt }),
    };
    const updated = await this.repository.updateTariff(id, patch);
    if (!updated) throw new ApiError(404, "TARIFF_NOT_FOUND", "Тариф не найден.");
    return updated;
  }

  listBonuses() {
    return this.repository.listPublicBonuses(this.clock());
  }

  listAdminBonuses() {
    return this.repository.listAdminBonuses();
  }

  async createBonus(input: CreateBonusInput) {
    const data: BonusWrite = {
      code: input.code,
      title: input.title,
      description: input.description,
      category: input.category,
      scope: input.scope,
      valueType: input.valueType,
      valueKopecks: parsePrice(input.valueKopecks),
      valueBasisPoints: input.valueBasisPoints ?? null,
      terms: input.terms,
      active: input.active ?? false,
      demoOnly: true,
      startsAt: input.startsAt ?? null,
      endsAt: input.endsAt ?? null,
    };
    validateBonusConfiguration(data);
    try {
      return await this.repository.createBonus(data);
    } catch (error) {
      if (isUniqueConflict(error)) {
        throw new ApiError(409, "BONUS_CODE_EXISTS", "Код бонуса уже используется.");
      }
      throw error;
    }
  }

  async updateBonus(id: string, input: UpdateBonusInput) {
    const current = await this.repository.getBonus(id);
    if (!current) throw new ApiError(404, "BONUS_NOT_FOUND", "Бонус не найден.");

    const valueType = input.valueType ?? current.valueType;
    const valueKopecks = input.valueKopecks === undefined
      ? current.valueKopecks
      : parsePrice(input.valueKopecks);
    const valueBasisPoints = input.valueBasisPoints === undefined
      ? current.valueBasisPoints
      : input.valueBasisPoints;
    const startsAt = input.startsAt === undefined ? current.startsAt : input.startsAt;
    const endsAt = input.endsAt === undefined ? current.endsAt : input.endsAt;

    const effective: BonusWrite = {
      code: current.code,
      title: input.title ?? current.title,
      description: input.description ?? current.description,
      category: input.category ?? current.category,
      scope: input.scope ?? current.scope,
      valueType,
      valueKopecks,
      valueBasisPoints,
      terms: input.terms ?? current.terms,
      active: input.active ?? current.active,
      demoOnly: true,
      startsAt,
      endsAt,
    };
    validateBonusConfiguration(effective);

    const patch: BonusPatch = {
      ...(input.title === undefined ? {} : { title: input.title }),
      ...(input.description === undefined ? {} : { description: input.description }),
      ...(input.category === undefined ? {} : { category: input.category }),
      ...(input.scope === undefined ? {} : { scope: input.scope }),
      ...(input.valueType === undefined ? {} : { valueType }),
      ...(input.valueKopecks === undefined ? {} : { valueKopecks }),
      ...(input.valueBasisPoints === undefined ? {} : { valueBasisPoints }),
      ...(input.terms === undefined ? {} : { terms: input.terms }),
      ...(input.active === undefined ? {} : { active: input.active }),
      ...(input.startsAt === undefined ? {} : { startsAt }),
      ...(input.endsAt === undefined ? {} : { endsAt }),
    };
    const updated = await this.repository.updateBonus(id, patch);
    if (!updated) throw new ApiError(404, "BONUS_NOT_FOUND", "Бонус не найден.");
    return updated;
  }

  async listAvailableBonuses(userId: string) {
    const records = await this.repository.listAvailableBonuses(userId, this.clock());
    return records
      .filter((record) => !record.hasBeenActivated)
      .map((record) => record.bonus);
  }

  listBonusHistory(userId: string) {
    return this.repository.listBonusHistory(userId);
  }

  async activateBonus(userId: string, bonusId: string) {
    const bonus = await this.repository.getBonus(bonusId);
    if (!bonus) throw new ApiError(404, "BONUS_NOT_FOUND", "Бонус не найден.");
    const now = this.clock();
    if (
      !bonus.active ||
      bonus.scope === BonusScope.COMPANY ||
      (bonus.startsAt !== null && bonus.startsAt > now) ||
      (bonus.endsAt !== null && bonus.endsAt <= now)
    ) {
      throw new ApiError(409, "BONUS_NOT_AVAILABLE", "Бонус сейчас недоступен.");
    }

    try {
      const activation = await this.repository.activateBonus(userId, bonusId, now);
      if (!activation) {
        throw new ApiError(
          409,
          "ACTIVE_SUBSCRIPTION_REQUIRED",
          "Для активации нужен действующий личный тариф и доступный бонус.",
        );
      }
      return activation;
    } catch (error) {
      if (error instanceof CommerceConflictError) {
        throw new ApiError(409, error.code, error.message);
      }
      throw error;
    }
  }

  getCurrentSubscription(userId: string) {
    return this.repository.getCurrentSubscription(userId, this.clock());
  }

  listSubscriptionHistory(userId: string) {
    return this.repository.listSubscriptionHistory(userId, this.clock());
  }

  async createSubscription(userId: string, tariffId: string) {
    try {
      const subscription = await this.repository.createSubscription(userId, tariffId, this.clock());
      if (!subscription) {
        throw new ApiError(404, "TARIFF_NOT_AVAILABLE", "Выбранный тариф недоступен.");
      }
      return subscription;
    } catch (error) {
      if (error instanceof CommerceConflictError) {
        throw new ApiError(409, error.code, error.message);
      }
      throw error;
    }
  }

  async transitionSubscription(
    userId: string,
    subscriptionId: string | null,
    action: "pause" | "resume" | "cancel",
  ) {
    try {
      const subscription = await this.repository.transitionSubscription(
        userId,
        subscriptionId,
        action,
        this.clock(),
      );
      if (!subscription) {
        throw new ApiError(404, "SUBSCRIPTION_NOT_FOUND", "Текущая подписка не найдена.");
      }
      if (action === "resume" && subscription.status === SubscriptionStatus.EXPIRED) {
        throw new ApiError(409, "SUBSCRIPTION_EXPIRED", "Период подписки завершён; подключите её заново.");
      }
      return subscription;
    } catch (error) {
      if (error instanceof CommerceConflictError) {
        throw new ApiError(409, error.code, error.message);
      }
      throw error;
    }
  }

  async createDemoPayment(userId: string, input: DemoPaymentInput) {
    try {
      const payment = await this.repository.createDemoPayment(
        userId,
        input.subscriptionId,
        input.idempotencyKey,
        this.clock(),
      );
      if (!payment) {
        throw new ApiError(404, "SUBSCRIPTION_NOT_FOUND", "Подписка не найдена.");
      }
      return payment;
    } catch (error) {
      if (error instanceof CommerceConflictError) {
        throw new ApiError(409, error.code, error.message);
      }
      throw error;
    }
  }

  async transitionDemoPayment(
    userId: string,
    input: PaymentTransitionInput,
    outcome: "SUCCEEDED" | "FAILED",
  ) {
    try {
      const payment = await this.repository.transitionDemoPayment(
        userId,
        input.paymentId,
        outcome,
        this.clock(),
      );
      if (!payment) throw new ApiError(404, "PAYMENT_NOT_FOUND", "Платёж не найден.");
      return payment;
    } catch (error) {
      if (error instanceof CommerceConflictError) {
        throw new ApiError(409, error.code, error.message);
      }
      throw error;
    }
  }

  listPaymentHistory(userId: string) {
    return this.repository.listPaymentHistory(userId);
  }
}

function parsePrice(value: string | null | undefined): bigint | null {
  return value == null ? null : BigInt(value);
}

function validateDateRange(
  startsAt: Date | null,
  endsAt: Date | null,
  code: string,
): void {
  if (startsAt && endsAt && endsAt <= startsAt) {
    throw new ApiError(400, code, "Дата окончания должна быть позже даты начала.");
  }
}

function validateBonusConfiguration(bonus: BonusWrite): void {
  validateDateRange(bonus.startsAt, bonus.endsAt, "BONUS_DATE_RANGE_INVALID");
  if (bonus.valueType === BonusValueType.AMOUNT_KOPECKS && bonus.valueKopecks === null) {
    throw new ApiError(400, "BONUS_VALUE_INVALID", "Укажите денежное значение бонуса в копейках.");
  }
  if (bonus.valueType === BonusValueType.PERCENTAGE_BPS && bonus.valueBasisPoints === null) {
    throw new ApiError(400, "BONUS_VALUE_INVALID", "Укажите значение бонуса в базисных пунктах.");
  }
  if (
    bonus.valueType === BonusValueType.NONE &&
    (bonus.valueKopecks !== null || bonus.valueBasisPoints !== null)
  ) {
    throw new ApiError(400, "BONUS_VALUE_INVALID", "Для бонуса без денежного значения ставки не задаются.");
  }
}

function isUniqueConflict(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "P2002";
}

export const personalCommerceService = new PersonalCommerceService(personalCommerceRepository);
