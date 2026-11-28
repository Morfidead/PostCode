import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BillingPeriod,
  BonusActivationStatus,
  BonusCategory,
  BonusScope,
  BonusValueType,
  DemoPaymentScenario,
  PaymentStatus,
  SubscriptionStatus,
  TariffScope,
  UserRole,
  UserStatus,
} from "../generated/prisma/client";
import { ApiError } from "../lib/server/http/api";
import { createCommerceHandlers } from "../lib/server/modules/commerce/handlers";
import { CommerceConflictError } from "../lib/server/modules/commerce/service-errors";
import { PersonalCommerceService } from "../lib/server/modules/commerce/service";
import { addBillingPeriod } from "../lib/server/modules/commerce/repository";
import type {
  BonusActivationRecord,
  BonusAvailabilityRecord,
  BonusPatch,
  BonusRecord,
  BonusWrite,
  PaymentRecord,
  PersonalCommerceRepository,
  SubscriptionRecord,
  TariffPatch,
  TariffRecord,
  TariffWrite,
} from "../lib/server/modules/commerce/types";
import type { AuthOperations, AuthContext, PublicUser } from "../lib/server/modules/users/types";

const userId = "10000000-0000-4000-8000-000000000001";
const otherUserId = "10000000-0000-4000-8000-000000000002";
const tariffId = "20000000-0000-4000-8000-000000000001";
const bonusId = "30000000-0000-4000-8000-000000000001";
const sessionToken = "a".repeat(43);
const now = new Date("2026-03-15T12:00:00.000Z");

function makeTariff(overrides: Partial<TariffRecord> = {}): TariffRecord {
  return {
    id: tariffId,
    code: "personal-monthly",
    version: 1,
    name: "Почта Премиум",
    description: "Демонстрационный тариф.",
    scope: TariffScope.PERSONAL,
    priceKopecks: 2900n,
    currency: "RUB",
    billingPeriod: BillingPeriod.MONTH,
    active: true,
    demoOnly: true,
    startsAt: null,
    endsAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeSubscription(
  tariff: TariffRecord,
  overrides: Partial<SubscriptionRecord> = {},
): SubscriptionRecord {
  return {
    id: "40000000-0000-4000-8000-000000000001",
    userId,
    tariffId: tariff.id,
    status: SubscriptionStatus.PENDING,
    billingPeriod: tariff.billingPeriod,
    priceKopecks: tariff.priceKopecks ?? 0n,
    currency: tariff.currency,
    startedAt: null,
    currentPeriodStart: null,
    currentPeriodEnd: null,
    cancelledAt: null,
    demoOnly: true,
    createdAt: now,
    updatedAt: now,
    tariff,
    ...overrides,
  };
}

function makeBonus(overrides: Partial<BonusRecord> = {}): BonusRecord {
  return {
    id: bonusId,
    code: "demo-service-offer",
    title: "Демонстрационное предложение",
    description: "Предложение для проверки интерфейса.",
    category: BonusCategory.SERVICE_DISCOUNT,
    scope: BonusScope.PERSONAL,
    valueType: BonusValueType.NONE,
    valueKopecks: null,
    valueBasisPoints: null,
    terms: "Демонстрационные условия.",
    active: true,
    demoOnly: true,
    startsAt: null,
    endsAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makePayment(
  subscription: SubscriptionRecord,
  overrides: Partial<PaymentRecord> = {},
): PaymentRecord {
  return {
    id: "50000000-0000-4000-8000-000000000001",
    userId,
    companyId: null,
    subscriptionId: subscription.id,
    companySubscriptionId: null,
    invoiceId: null,
    amountKopecks: subscription.priceKopecks,
    currency: subscription.currency,
    status: PaymentStatus.PENDING,
    demoScenario: null,
    demoOnly: true,
    idempotencyKey: "test-idempotency-key-001",
    completedAt: null,
    createdAt: now,
    updatedAt: now,
    subscription,
    ...overrides,
  };
}

class MemoryCommerceRepository implements PersonalCommerceRepository {
  readonly tariffs = [makeTariff()];
  readonly bonuses = [makeBonus()];
  readonly subscriptions: SubscriptionRecord[] = [];
  readonly payments: PaymentRecord[] = [];
  readonly activations: BonusActivationRecord[] = [];
  private nextId = 1;

  async listPublicTariffs(at: Date): Promise<TariffRecord[]> {
    return this.tariffs.filter((tariff) => tariff.active && tariffInPeriod(tariff, at));
  }

  async getPublicTariff(id: string, at: Date): Promise<TariffRecord | null> {
    return (await this.listPublicTariffs(at)).find((tariff) => tariff.id === id) ?? null;
  }

  async listAdminTariffs(): Promise<TariffRecord[]> { return this.tariffs; }
  async getTariff(id: string): Promise<TariffRecord | null> {
    return this.tariffs.find((tariff) => tariff.id === id) ?? null;
  }
  async createTariff(input: TariffWrite): Promise<TariffRecord> {
    const record = makeTariff({ ...input, id: `tariff-${this.nextId++}` });
    this.tariffs.push(record);
    return record;
  }
  async updateTariff(id: string, patch: TariffPatch): Promise<TariffRecord | null> {
    const record = this.tariffs.find((tariff) => tariff.id === id);
    if (!record) return null;
    Object.assign(record, patch);
    return record;
  }

  async listPublicBonuses(at: Date): Promise<BonusRecord[]> {
    return this.bonuses.filter((bonus) => bonus.active && bonusInPeriod(bonus, at));
  }
  async listAdminBonuses(): Promise<BonusRecord[]> { return this.bonuses; }
  async getBonus(id: string): Promise<BonusRecord | null> {
    return this.bonuses.find((bonus) => bonus.id === id) ?? null;
  }
  async createBonus(input: BonusWrite): Promise<BonusRecord> {
    const record = makeBonus({ ...input, id: `bonus-${this.nextId++}` });
    this.bonuses.push(record);
    return record;
  }
  async updateBonus(id: string, patch: BonusPatch): Promise<BonusRecord | null> {
    const record = this.bonuses.find((bonus) => bonus.id === id);
    if (!record) return null;
    Object.assign(record, patch);
    return record;
  }
  async listAvailableBonuses(user: string, at: Date): Promise<BonusAvailabilityRecord[]> {
    if (!this.hasActiveSubscription(user, at)) return [];
    return (await this.listPublicBonuses(at))
      .filter((bonus) => bonus.scope !== BonusScope.COMPANY)
      .map((bonus) => ({
        bonus,
        hasBeenActivated: this.activations.some((item) => item.userId === user && item.bonusId === bonus.id),
      }));
  }
  async listBonusHistory(user: string): Promise<BonusActivationRecord[]> {
    return this.activations.filter((activation) => activation.userId === user);
  }
  async activateBonus(user: string, id: string, at: Date): Promise<BonusActivationRecord | null> {
    const bonus = await this.getBonus(id);
    const subscription = this.subscriptions.find((item) =>
      item.userId === user &&
      item.status === SubscriptionStatus.ACTIVE &&
      item.currentPeriodStart !== null &&
      item.currentPeriodStart <= at &&
      item.currentPeriodEnd !== null &&
      item.currentPeriodEnd > at,
    );
    if (!bonus || !bonus.active || !bonusInPeriod(bonus, at) || !subscription) return null;
    if (this.activations.some((item) => item.userId === user && item.bonusId === id)) {
      throw new CommerceConflictError("BONUS_ALREADY_ACTIVATED", "Бонус уже активирован.");
    }
    const activation: BonusActivationRecord = {
      id: `activation-${this.nextId++}`,
      bonusId: id,
      userId: user,
      companyId: null,
      companyEmployeeId: null,
      subscriptionId: subscription.id,
      status: BonusActivationStatus.ACTIVE,
      activatedAt: at,
      expiresAt: subscription.currentPeriodEnd,
      createdAt: at,
      updatedAt: at,
      bonus,
      subscription,
    };
    this.activations.push(activation);
    return activation;
  }

  async getCurrentSubscription(user: string, at: Date): Promise<SubscriptionRecord | null> {
    this.expireSubscriptions(user, at);
    return this.subscriptions.find((item) =>
      item.userId === user &&
      (item.status === SubscriptionStatus.PENDING ||
        item.status === SubscriptionStatus.ACTIVE ||
        item.status === SubscriptionStatus.PAUSED),
    ) ?? null;
  }
  async listSubscriptionHistory(user: string, at: Date): Promise<SubscriptionRecord[]> {
    this.expireSubscriptions(user, at);
    return this.subscriptions.filter((item) => item.userId === user);
  }
  async createSubscription(user: string, id: string, at: Date): Promise<SubscriptionRecord | null> {
    this.expireSubscriptions(user, at);
    const tariff = await this.getPublicTariff(id, at);
    if (!tariff || tariff.priceKopecks === null) return null;
    if (await this.getCurrentSubscription(user, at)) {
      throw new CommerceConflictError("OPEN_SUBSCRIPTION_EXISTS", "У пользователя уже есть незавершённая подписка.");
    }
    const subscription = makeSubscription(tariff, {
      id: `subscription-${this.nextId++}`,
      userId: user,
      status: SubscriptionStatus.PENDING,
      priceKopecks: tariff.priceKopecks,
    });
    this.subscriptions.push(subscription);
    return subscription;
  }
  async transitionSubscription(
    user: string,
    id: string | null,
    action: "pause" | "resume" | "cancel",
    at: Date,
  ): Promise<SubscriptionRecord | null> {
    await this.getCurrentSubscription(user, at);
    const subscription = this.subscriptions.find((item) =>
      item.userId === user &&
      (id === null || item.id === id) &&
      (item.status === SubscriptionStatus.PENDING ||
        item.status === SubscriptionStatus.ACTIVE ||
        item.status === SubscriptionStatus.PAUSED),
    );
    if (!subscription) return null;
    if (action === "pause" && subscription.status !== SubscriptionStatus.ACTIVE) {
      throw new CommerceConflictError("INVALID_SUBSCRIPTION_STATE", "Приостановить можно только активную подписку.");
    }
    if (action === "resume" && subscription.status !== SubscriptionStatus.PAUSED) {
      throw new CommerceConflictError("INVALID_SUBSCRIPTION_STATE", "Возобновить можно только приостановленную подписку.");
    }
    subscription.status = action === "pause"
      ? SubscriptionStatus.PAUSED
      : action === "resume"
        ? SubscriptionStatus.ACTIVE
        : SubscriptionStatus.CANCELLED;
    if (action === "cancel") subscription.cancelledAt = at;
    return subscription;
  }
  async createDemoPayment(
    user: string,
    subscriptionId: string,
    key: string,
    at: Date,
  ): Promise<PaymentRecord | null> {
    const existing = this.payments.find((payment) => payment.idempotencyKey === key);
    if (existing) {
      if (existing.userId !== user || existing.subscriptionId !== subscriptionId) {
        throw new CommerceConflictError("IDEMPOTENCY_KEY_REUSED", "Ключ идемпотентности уже использован.");
      }
      return existing;
    }
    const subscription = this.subscriptions.find((item) =>
      item.id === subscriptionId &&
      item.userId === user &&
      (item.status === SubscriptionStatus.PENDING ||
        item.status === SubscriptionStatus.ACTIVE ||
        item.status === SubscriptionStatus.PAUSED ||
        item.status === SubscriptionStatus.EXPIRED),
    );
    if (!subscription) return null;
    if (this.payments.some((payment) => payment.subscriptionId === subscriptionId && payment.status === PaymentStatus.PENDING)) {
      throw new CommerceConflictError("PENDING_PAYMENT_EXISTS", "Для подписки уже ожидается demo-платёж.");
    }
    const payment = makePayment(subscription, {
      id: `payment-${this.nextId++}`,
      userId: user,
      idempotencyKey: key,
      createdAt: at,
      updatedAt: at,
    });
    this.payments.push(payment);
    return payment;
  }
  async transitionDemoPayment(
    user: string,
    id: string,
    outcome: "SUCCEEDED" | "FAILED",
    at: Date,
  ): Promise<{ payment: PaymentRecord; transitioned: boolean } | null> {
    const payment = this.payments.find((item) => item.id === id && item.userId === user);
    if (!payment) return null;
    if (payment.status === outcome) return { payment, transitioned: false };
    if (payment.status !== PaymentStatus.PENDING) {
      throw new CommerceConflictError("PAYMENT_ALREADY_PROCESSED", "Платёж уже обработан.");
    }
    const subscription = this.subscriptions.find((item) => item.id === payment.subscriptionId && item.userId === user);
    if (!subscription) return null;
    payment.status = outcome;
    payment.demoScenario = outcome === PaymentStatus.SUCCEEDED
      ? DemoPaymentScenario.SUCCESS
      : DemoPaymentScenario.FAILURE;
    payment.completedAt = at;
    if (outcome === PaymentStatus.SUCCEEDED) {
      const periodStart = subscription.status === SubscriptionStatus.PENDING
        ? at
        : subscription.currentPeriodEnd && subscription.currentPeriodEnd > at
          ? subscription.currentPeriodEnd
          : at;
      subscription.currentPeriodStart = periodStart;
      subscription.currentPeriodEnd = addBillingPeriod(periodStart, subscription.tariff.billingPeriod);
      subscription.startedAt ??= at;
      subscription.status = SubscriptionStatus.ACTIVE;
    }
    payment.subscription = subscription;
    return { payment, transitioned: true };
  }
  async listPaymentHistory(user: string): Promise<PaymentRecord[]> {
    return this.payments.filter((payment) => payment.userId === user);
  }

  private hasActiveSubscription(user: string, at: Date): boolean {
    return this.subscriptions.some((item) =>
      item.userId === user &&
      item.status === SubscriptionStatus.ACTIVE &&
      item.currentPeriodStart !== null &&
      item.currentPeriodStart <= at &&
      item.currentPeriodEnd !== null &&
      item.currentPeriodEnd > at,
    );
  }

  private expireSubscriptions(user: string, at: Date): void {
    for (const subscription of this.subscriptions) {
      if (
        subscription.userId === user &&
        (subscription.status === SubscriptionStatus.ACTIVE ||
          subscription.status === SubscriptionStatus.PAUSED) &&
        subscription.currentPeriodEnd !== null &&
        subscription.currentPeriodEnd <= at
      ) {
        subscription.status = SubscriptionStatus.EXPIRED;
      }
    }
  }
}

function tariffInPeriod(tariff: TariffRecord, at: Date): boolean {
  return (!tariff.startsAt || tariff.startsAt <= at) && (!tariff.endsAt || tariff.endsAt > at);
}

function bonusInPeriod(bonus: BonusRecord, at: Date): boolean {
  return (!bonus.startsAt || bonus.startsAt <= at) && (!bonus.endsAt || bonus.endsAt > at);
}

const publicUser: PublicUser = {
  id: userId,
  email: "person@example.invalid",
  fullName: "Demo User",
  firstName: "Demo",
  lastName: "User",
  role: UserRole.USER,
  status: UserStatus.ACTIVE,
  createdAt: now,
};

const authContext: AuthContext = { user: publicUser, sessionId: "test-session" };
const auth: AuthOperations = {
  register: async () => { throw new Error("Not implemented in test."); },
  login: async () => { throw new Error("Not implemented in test."); },
  authenticateToken: async (token) => token === sessionToken ? authContext : null,
  logout: async () => undefined,
  logoutAll: async () => undefined,
  changePassword: async () => { throw new Error("Not implemented in test."); },
  updateProfile: async () => publicUser,
  findCompanyMembership: async () => null,
};

function makeService(repository: MemoryCommerceRepository): PersonalCommerceService {
  return new PersonalCommerceService(repository, () => new Date(now));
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

test("subscription snapshots the active tariff price and rejects a second open subscription", async () => {
  const repository = new MemoryCommerceRepository();
  const service = makeService(repository);
  const created = await service.createSubscription(userId, tariffId);
  assert.equal(created.priceKopecks, 2900n);
  assert.equal(created.status, SubscriptionStatus.PENDING);

  await assert.rejects(
    service.createSubscription(userId, tariffId),
    (error: unknown) => error instanceof ApiError && error.status === 409,
  );
});

test("demo payment is idempotent, uses the server-side subscription price, and extends the period", async () => {
  const repository = new MemoryCommerceRepository();
  const service = makeService(repository);
  const subscription = await service.createSubscription(userId, tariffId);
  const input = { subscriptionId: subscription.id, idempotencyKey: "demo-payment-request-001" };
  const firstPayment = await service.createDemoPayment(userId, input);
  const repeatedPayment = await service.createDemoPayment(userId, input);

  assert.equal(firstPayment.id, repeatedPayment.id);
  assert.equal(firstPayment.amountKopecks, 2900n);
  assert.equal(firstPayment.demoOnly, true);

  const confirmed = await service.transitionDemoPayment(userId, { paymentId: firstPayment.id }, "SUCCEEDED");
  assert.equal(confirmed.payment.status, PaymentStatus.SUCCEEDED);
  assert.equal(confirmed.payment.demoScenario, DemoPaymentScenario.SUCCESS);
  assert.equal(confirmed.payment.subscription?.status, SubscriptionStatus.ACTIVE);
  assert.equal(confirmed.payment.subscription?.currentPeriodEnd?.toISOString(), "2026-04-15T12:00:00.000Z");
  assert.equal(confirmed.transitioned, true);
  const firstPeriodEnd = confirmed.payment.subscription?.currentPeriodEnd?.toISOString();
  const repeatedConfirmation = await service.transitionDemoPayment(
    userId,
    { paymentId: firstPayment.id },
    "SUCCEEDED",
  );
  assert.equal(
    repeatedConfirmation.payment.subscription?.currentPeriodEnd?.toISOString(),
    firstPeriodEnd,
  );
  assert.equal(repeatedConfirmation.transitioned, false);

  const renewal = await service.createDemoPayment(userId, {
    subscriptionId: subscription.id,
    idempotencyKey: "demo-payment-request-002",
  });
  const failed = await service.transitionDemoPayment(userId, { paymentId: renewal.id }, "FAILED");
  assert.equal(failed.payment.status, PaymentStatus.FAILED);
  assert.equal(failed.payment.demoScenario, DemoPaymentScenario.FAILURE);
  assert.equal(failed.payment.subscription?.status, SubscriptionStatus.ACTIVE);
});

test("subscription cancellation and payment history are scoped to the requesting user", async () => {
  const repository = new MemoryCommerceRepository();
  const service = makeService(repository);
  const subscription = await service.createSubscription(otherUserId, tariffId);

  await assert.rejects(
    service.transitionSubscription(userId, subscription.id, "cancel"),
    (error: unknown) => error instanceof ApiError && error.status === 404,
  );
  assert.deepEqual(await service.listPaymentHistory(userId), []);
});

test("expired subscriptions become EXPIRED and monthly periods are calendar-safe", async () => {
  const repository = new MemoryCommerceRepository();
  const service = makeService(repository);
  const expired = makeSubscription(repository.tariffs[0], {
    userId,
    status: SubscriptionStatus.ACTIVE,
    currentPeriodStart: new Date("2026-01-31T12:00:00.000Z"),
    currentPeriodEnd: new Date("2026-02-28T12:00:00.000Z"),
  });
  repository.subscriptions.push(expired);

  assert.equal(await service.getCurrentSubscription(userId), null);
  assert.equal((await service.listSubscriptionHistory(userId))[0].status, SubscriptionStatus.EXPIRED);
  assert.equal(
    addBillingPeriod(new Date("2026-01-31T12:00:00.000Z"), BillingPeriod.MONTH).toISOString(),
    "2026-02-28T12:00:00.000Z",
  );
});

test("bonus activation requires an active subscription and prevents repeat activation", async () => {
  const repository = new MemoryCommerceRepository();
  const service = makeService(repository);
  await assert.rejects(
    service.activateBonus(userId, bonusId),
    (error: unknown) => error instanceof ApiError && error.status === 409,
  );

  const subscription = makeSubscription(repository.tariffs[0], {
    userId,
    status: SubscriptionStatus.ACTIVE,
    currentPeriodStart: now,
    currentPeriodEnd: new Date("2026-04-15T12:00:00.000Z"),
  });
  repository.subscriptions.push(subscription);
  const activation = await service.activateBonus(userId, bonusId);
  assert.equal(activation.subscriptionId, subscription.id);

  await assert.rejects(
    service.activateBonus(userId, bonusId),
    (error: unknown) => error instanceof ApiError && error.status === 409,
  );
});

test("commerce API serializes money as strings and denies admin tariff changes to regular users", async () => {
  const repository = new MemoryCommerceRepository();
  const handlers = createCommerceHandlers({
    service: makeService(repository),
    auth,
    recordEvent: async () => {},
  });

  const createdSubscription = await handlers.createSubscription(postRequest(
    "/api/subscriptions",
    { tariffId },
  ));
  assert.equal(createdSubscription.status, 201);

  const subscriptionBody = await createdSubscription.json() as {
    data: { subscription: { priceKopecks: string } };
  };
  assert.equal(subscriptionBody.data.subscription.priceKopecks, "2900");

  const deniedAdminRequest = await handlers.createTariff(postRequest("/api/admin/tariffs", {
    code: "admin-only",
    version: 1,
    name: "Admin only",
    description: "Test",
    priceKopecks: "2900",
  }));
  assert.equal(deniedAdminRequest.status, 403);

  const tamperedPriceRequest = await handlers.createSubscription(postRequest(
    "/api/subscriptions",
    { tariffId, priceKopecks: "1" },
  ));
  assert.equal(tamperedPriceRequest.status, 400);
});
