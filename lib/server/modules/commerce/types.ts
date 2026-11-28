import type { Prisma } from "../../../../generated/prisma/client";
import type {
  BonusCategory,
  BonusScope,
  BonusValueType,
  BillingPeriod,
  TariffScope,
} from "../../../../generated/prisma/client";
import type {
  CreateBonusInput,
  CreateTariffInput,
  UpdateBonusInput,
  UpdateTariffInput,
} from "./schemas";

export type TariffRecord = Prisma.TariffGetPayload<Record<string, never>>;
export type SubscriptionRecord = Prisma.SubscriptionGetPayload<{ include: { tariff: true } }>;
export type PaymentRecord = Prisma.PaymentGetPayload<{
  include: { subscription: { include: { tariff: true } } };
}>;
export interface PaymentTransitionResult {
  payment: PaymentRecord;
  transitioned: boolean;
}
export type BonusRecord = Prisma.BonusGetPayload<Record<string, never>>;
export type BonusActivationRecord = Prisma.BonusActivationGetPayload<{
  include: { bonus: true; subscription: true };
}>;

export interface TariffWrite {
  code: string;
  version: number;
  name: string;
  description: string;
  scope: TariffScope;
  priceKopecks: bigint | null;
  currency: "RUB";
  billingPeriod: BillingPeriod;
  active: boolean;
  demoOnly: true;
  startsAt: Date | null;
  endsAt: Date | null;
}

export interface TariffPatch {
  name?: string;
  description?: string;
  priceKopecks?: bigint | null;
  billingPeriod?: BillingPeriod;
  active?: boolean;
  startsAt?: Date | null;
  endsAt?: Date | null;
}

export interface BonusWrite {
  code: string;
  title: string;
  description: string;
  category: BonusCategory;
  scope: BonusScope;
  valueType: BonusValueType;
  valueKopecks: bigint | null;
  valueBasisPoints: number | null;
  terms: string;
  active: boolean;
  demoOnly: true;
  startsAt: Date | null;
  endsAt: Date | null;
}

export interface BonusPatch {
  title?: string;
  description?: string;
  category?: BonusCategory;
  scope?: BonusScope;
  valueType?: BonusValueType;
  valueKopecks?: bigint | null;
  valueBasisPoints?: number | null;
  terms?: string;
  active?: boolean;
  startsAt?: Date | null;
  endsAt?: Date | null;
}

export interface BonusAvailabilityRecord {
  bonus: BonusRecord;
  hasBeenActivated: boolean;
}

export interface PersonalCommerceRepository {
  listPublicTariffs(now: Date): Promise<TariffRecord[]>;
  getPublicTariff(id: string, now: Date): Promise<TariffRecord | null>;
  listAdminTariffs(): Promise<TariffRecord[]>;
  getTariff(id: string): Promise<TariffRecord | null>;
  createTariff(input: TariffWrite): Promise<TariffRecord>;
  updateTariff(id: string, input: TariffPatch): Promise<TariffRecord | null>;
  listPublicBonuses(now: Date): Promise<BonusRecord[]>;
  listAdminBonuses(): Promise<BonusRecord[]>;
  getBonus(id: string): Promise<BonusRecord | null>;
  createBonus(input: BonusWrite): Promise<BonusRecord>;
  updateBonus(id: string, input: BonusPatch): Promise<BonusRecord | null>;
  listAvailableBonuses(userId: string, now: Date): Promise<BonusAvailabilityRecord[]>;
  listBonusHistory(userId: string): Promise<BonusActivationRecord[]>;
  activateBonus(userId: string, bonusId: string, now: Date): Promise<BonusActivationRecord | null>;
  getCurrentSubscription(userId: string, now: Date): Promise<SubscriptionRecord | null>;
  listSubscriptionHistory(userId: string, now: Date): Promise<SubscriptionRecord[]>;
  createSubscription(userId: string, tariffId: string, now: Date): Promise<SubscriptionRecord | null>;
  transitionSubscription(
    userId: string,
    subscriptionId: string | null,
    action: "pause" | "resume" | "cancel",
    now: Date,
  ): Promise<SubscriptionRecord | null>;
  createDemoPayment(
    userId: string,
    subscriptionId: string,
    idempotencyKey: string,
    now: Date,
  ): Promise<PaymentRecord | null>;
  transitionDemoPayment(
    userId: string,
    paymentId: string,
    outcome: "SUCCEEDED" | "FAILED",
    now: Date,
  ): Promise<PaymentTransitionResult | null>;
  listPaymentHistory(userId: string): Promise<PaymentRecord[]>;
}

export type CommerceCreateTariffRequest = CreateTariffInput;
export type CommerceUpdateTariffRequest = UpdateTariffInput;
export type CommerceCreateBonusRequest = CreateBonusInput;
export type CommerceUpdateBonusRequest = UpdateBonusInput;
