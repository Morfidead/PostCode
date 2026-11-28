import {
  BillingPeriod,
  CompanyLimitMetric,
  CompanyRole,
  LimitPolicy,
  ShipmentType,
} from "../../../../generated/prisma/client";
import { z } from "zod";

const uuid = z.string().uuid();
const email = z.string().trim().email().max(320).transform((value) => value.toLowerCase());
const optionalContactEmail = email.nullable().optional();
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const money = z.string()
  .regex(/^\d{1,19}$/)
  .refine((value) => BigInt(value) <= 9_223_372_036_854_775_807n, "Сумма превышает допустимое значение.");
const units = z.string()
  .regex(/^\d{1,19}$/)
  .refine((value) => BigInt(value) <= 9_223_372_036_854_775_807n, "Лимит превышает допустимое значение.");
const datetime = z.string().datetime({ offset: true }).transform((value) => new Date(value));

export const createCompanySchema = z.object({
  legalName: z.string().trim().min(2).max(240),
  inn: z.string().regex(/^\d{10}(?:\d{2})?$/).nullable().optional(),
  kpp: z.string().regex(/^\d{9}$/).nullable().optional(),
  legalAddress: optionalText(500),
  contactEmail: optionalContactEmail,
  contactPhone: z.string().trim().min(5).max(32).nullable().optional(),
}).strict();

export const updateCompanySchema = createCompanySchema.partial()
  .refine((value) => Object.keys(value).length > 0, "Укажите поля для изменения.");

export const addEmployeeSchema = z.object({
  email,
  role: z.enum(CompanyRole).default(CompanyRole.COMPANY_EMPLOYEE),
}).strict();

export const inviteEmployeeSchema = z.object({
  email,
  role: z.enum(CompanyRole).default(CompanyRole.COMPANY_EMPLOYEE),
}).strict();

export const updateEmployeeSchema = z.object({
  role: z.enum(CompanyRole),
}).strict();

export const acceptInvitationTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

const tariffLimitSchema = z.object({
  metric: z.enum(CompanyLimitMetric),
  policy: z.enum(LimitPolicy).default(LimitPolicy.HARD),
  maxUnits: units.nullable(),
}).strict();

const tariffFields = {
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(10_000),
  priceKopecks: money.nullable(),
  billingPeriod: z.enum(BillingPeriod),
  active: z.boolean(),
  limits: z.array(tariffLimitSchema)
    .length(Object.values(CompanyLimitMetric).length)
    .refine((items) => new Set(items.map((item) => item.metric)).size === items.length, "Каждый тип лимита должен быть указан один раз."),
};

export const createCompanyTariffSchema = z.object({
  code: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{0,78}[a-z0-9]$|^[a-z0-9]$/).max(80),
  version: z.number().int().positive().max(2_147_483_647),
  ...tariffFields,
}).strict().refine((tariff) => !tariff.active || tariff.priceKopecks !== null, {
  path: ["priceKopecks"],
  message: "Активному тарифу нужна цена в копейках.",
});

export const updateCompanyTariffSchema = z.object({
  name: tariffFields.name.optional(),
  description: tariffFields.description.optional(),
  priceKopecks: tariffFields.priceKopecks.optional(),
  billingPeriod: tariffFields.billingPeriod.optional(),
  active: tariffFields.active.optional(),
  limits: tariffFields.limits.optional(),
}).strict().refine((tariff) => Object.keys(tariff).length > 0, "Укажите поля для изменения.");

export const createCompanySubscriptionSchema = z.object({
  tariffId: uuid,
}).strict();

export const updateCompanySubscriptionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel") }).strict(),
  z.object({ action: z.literal("change"), tariffId: uuid }).strict(),
]);

export const createInvoiceSchema = z.object({
  dueAt: datetime.nullable().optional(),
}).strict();

export const demoInvoicePaymentSchema = z.object({
  idempotencyKey: z.string().trim().min(16).max(160).regex(/^[A-Za-z0-9._:-]+$/),
}).strict();

export const recordUsageSchema = z.object({
  type: z.enum(ShipmentType),
  units,
  idempotencyKey: z.string().trim().min(16).max(160).regex(/^[A-Za-z0-9._:-]+$/),
}).strict();

export const reportQuerySchema = z.object({
  from: datetime.optional(),
  to: datetime.optional(),
}).strict().refine(
  (range) => !range.from || !range.to || range.from < range.to,
  { path: ["to"], message: "Дата окончания должна быть позже даты начала." },
);

export type CreateCompanyInput = z.infer<typeof createCompanySchema>;
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type AddEmployeeInput = z.infer<typeof addEmployeeSchema>;
export type InviteEmployeeInput = z.infer<typeof inviteEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
export type CreateCompanyTariffInput = z.infer<typeof createCompanyTariffSchema>;
export type UpdateCompanyTariffInput = z.infer<typeof updateCompanyTariffSchema>;
export type CreateCompanySubscriptionInput = z.infer<typeof createCompanySubscriptionSchema>;
export type UpdateCompanySubscriptionInput = z.infer<typeof updateCompanySubscriptionSchema>;
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type DemoInvoicePaymentInput = z.infer<typeof demoInvoicePaymentSchema>;
export type RecordUsageInput = z.infer<typeof recordUsageSchema>;
