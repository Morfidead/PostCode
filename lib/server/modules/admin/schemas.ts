import {
  CompanyStatus,
  InvoiceStatus,
  PaymentStatus,
  SubscriptionStatus,
  UserRole,
  UserStatus,
} from "../../../../generated/prisma/client";
import { z } from "zod";

export const adminListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  direction: z.enum(["asc", "desc"]).default("desc"),
});

export const adminUsersQuerySchema = adminListQuerySchema.extend({
  status: z.enum(UserStatus).optional(),
  role: z.enum(UserRole).optional(),
  sortBy: z.enum(["createdAt", "email", "fullName"]).default("createdAt"),
});

export const adminCompaniesQuerySchema = adminListQuerySchema.extend({
  status: z.enum(CompanyStatus).optional(),
  sortBy: z.enum(["createdAt", "legalName"]).default("createdAt"),
});

export const adminSubscriptionsQuerySchema = adminListQuerySchema.extend({
  scope: z.enum(["personal", "company"]).default("personal"),
  status: z.enum(SubscriptionStatus).optional(),
  sortBy: z.enum(["createdAt", "currentPeriodEnd"]).default("createdAt"),
});

export const adminPaymentsQuerySchema = adminListQuerySchema.extend({
  status: z.enum(PaymentStatus).optional(),
  demoOnly: z.enum(["true", "false"]).optional(),
  sortBy: z.enum(["createdAt", "completedAt", "amountKopecks"]).default("createdAt"),
});

export const adminInvoicesQuerySchema = adminListQuerySchema.extend({
  status: z.enum(InvoiceStatus).optional(),
  sortBy: z.enum(["createdAt", "dueAt", "amountKopecks"]).default("createdAt"),
});

export const analyticsQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  forecastMonths: z.coerce.number().int().min(1).max(36).optional(),
  monthlyGrowthBasisPoints: z.coerce.number().int().min(-10_000).max(10_000).optional(),
}).refine((value) => !value.from || !value.to || value.from <= value.to, {
  message: "Дата начала периода должна быть раньше даты окончания.",
  path: ["from"],
}).refine(
  (value) => value.forecastMonths === undefined || value.monthlyGrowthBasisPoints !== undefined,
  { message: "Для прогноза укажите месячный темп изменения в базисных пунктах.", path: ["monthlyGrowthBasisPoints"] },
);

export type AdminListQuery = z.infer<typeof adminListQuerySchema>;
export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;
export type AdminCompaniesQuery = z.infer<typeof adminCompaniesQuerySchema>;
export type AdminSubscriptionsQuery = z.infer<typeof adminSubscriptionsQuerySchema>;
export type AdminPaymentsQuery = z.infer<typeof adminPaymentsQuerySchema>;
export type AdminInvoicesQuery = z.infer<typeof adminInvoicesQuerySchema>;
export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
