import {
  BillingPeriod,
  BonusCategory,
  BonusScope,
  BonusValueType,
} from "../../../../generated/prisma/client";
import { z } from "zod";

const bigintMaximum = 9_223_372_036_854_775_807n;
const priceKopecksSchema = z.string()
  .regex(/^\d{1,19}$/, "Укажите целое число копеек.")
  .refine((value) => BigInt(value) <= bigintMaximum, "Сумма превышает допустимое значение.");
const optionalDateSchema = z.string()
  .datetime({ offset: true })
  .nullable()
  .optional()
  .transform((value) => value === undefined || value === null ? value : new Date(value));

const tariffFields = {
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(10_000),
  priceKopecks: priceKopecksSchema.nullable().optional(),
  billingPeriod: z.enum(BillingPeriod).optional(),
  active: z.boolean().optional(),
  startsAt: optionalDateSchema,
  endsAt: optionalDateSchema,
};

function validateTariffDates(
  tariff: { priceKopecks?: string | null; active?: boolean; startsAt?: Date | null; endsAt?: Date | null },
  context: z.RefinementCtx,
): void {
  if (tariff.active === true && tariff.priceKopecks == null) {
    context.addIssue({ code: "custom", path: ["priceKopecks"], message: "Активному тарифу нужна цена." });
  }
  if (tariff.startsAt && tariff.endsAt && tariff.endsAt <= tariff.startsAt) {
    context.addIssue({ code: "custom", path: ["endsAt"], message: "Дата окончания должна быть позже начала." });
  }
}

export const createTariffSchema = z.object({
  code: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{0,78}[a-z0-9]$|^[a-z0-9]$/).max(80),
  version: z.number().int().positive().max(2_147_483_647),
  ...tariffFields,
}).strict().superRefine(validateTariffDates);

export const updateTariffSchema = z.object(tariffFields).strict()
  .refine((tariff) => Object.keys(tariff).length > 0, "Укажите поля для изменения.")
  .superRefine(validateTariffDates);

const bonusFields = {
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(10_000),
  category: z.enum(BonusCategory),
  scope: z.enum(BonusScope),
  valueType: z.enum(BonusValueType),
  valueKopecks: priceKopecksSchema.nullable().optional(),
  valueBasisPoints: z.number().int().min(1).max(10_000).nullable().optional(),
  terms: z.string().trim().min(1).max(20_000),
  active: z.boolean().optional(),
  startsAt: optionalDateSchema,
  endsAt: optionalDateSchema,
};

export const createBonusSchema = z.object({
  code: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{0,78}[a-z0-9]$|^[a-z0-9]$/).max(80),
  ...bonusFields,
}).strict().superRefine(validateBonusFields);

export const updateBonusSchema = z.object(bonusFields).strict()
  .refine((bonus) => Object.keys(bonus).length > 0, "Укажите поля для изменения.")
  .superRefine(validateBonusFields);

function validateBonusFields(
  bonus: {
    valueType?: BonusValueType;
    valueKopecks?: string | null;
    valueBasisPoints?: number | null;
    startsAt?: Date | null;
    endsAt?: Date | null;
  },
  context: z.RefinementCtx,
): void {
  if (bonus.valueType === BonusValueType.AMOUNT_KOPECKS && bonus.valueKopecks == null) {
    context.addIssue({ code: "custom", path: ["valueKopecks"], message: "Укажите сумму бонуса в копейках." });
  }
  if (bonus.valueType === BonusValueType.AMOUNT_KOPECKS && bonus.valueBasisPoints != null) {
    context.addIssue({ code: "custom", path: ["valueBasisPoints"], message: "Для денежного бонуса процент не задаётся." });
  }
  if (bonus.valueType === BonusValueType.PERCENTAGE_BPS && bonus.valueBasisPoints == null) {
    context.addIssue({ code: "custom", path: ["valueBasisPoints"], message: "Укажите процент бонуса в базисных пунктах." });
  }
  if (bonus.valueType === BonusValueType.PERCENTAGE_BPS && bonus.valueKopecks != null) {
    context.addIssue({ code: "custom", path: ["valueKopecks"], message: "Для процентного бонуса сумма не задаётся." });
  }
  if (bonus.valueType === BonusValueType.NONE && (bonus.valueKopecks != null || bonus.valueBasisPoints != null)) {
    context.addIssue({ code: "custom", path: ["valueType"], message: "У бонуса без денежного значения не должно быть ставки." });
  }
  if (bonus.startsAt && bonus.endsAt && bonus.endsAt <= bonus.startsAt) {
    context.addIssue({ code: "custom", path: ["endsAt"], message: "Дата окончания должна быть позже начала." });
  }
}

export const createSubscriptionSchema = z.object({
  tariffId: z.string().uuid(),
}).strict();

export const demoPaymentSchema = z.object({
  subscriptionId: z.string().uuid(),
  idempotencyKey: z.string().trim().min(16).max(160).regex(/^[A-Za-z0-9._:-]+$/),
}).strict();

export const paymentTransitionSchema = z.object({
  paymentId: z.string().uuid(),
}).strict();

export const subscriptionTransitionSchema = z.object({
  subscriptionId: z.string().uuid().optional(),
}).strict();

export const billingPeriodSchema = z.enum(BillingPeriod);

export type CreateTariffInput = z.infer<typeof createTariffSchema>;
export type UpdateTariffInput = z.infer<typeof updateTariffSchema>;
export type CreateBonusInput = z.infer<typeof createBonusSchema>;
export type UpdateBonusInput = z.infer<typeof updateBonusSchema>;
export type CreateSubscriptionInput = z.infer<typeof createSubscriptionSchema>;
export type DemoPaymentInput = z.infer<typeof demoPaymentSchema>;
export type PaymentTransitionInput = z.infer<typeof paymentTransitionSchema>;
