import { LeadStatus } from "../../../../generated/prisma/client";
import { z } from "zod";

const contactSchema = z.string().trim().min(5).max(320).refine(
  (value) => z.email().safeParse(value).success || /^\+?[0-9\s().-]{7,24}$/.test(value),
  "Укажите корректный email или номер телефона.",
);

export const createLeadSchema = z.object({
  name: z.string().trim().min(2).max(160),
  contact: contactSchema,
  source: z.enum(["premium-page", "company-page", "unknown"]).default("premium-page"),
  tariffInterest: z.string().trim().max(160).optional(),
  frequency: z.number().int().min(0).max(1_000_000).optional(),
  consentAccepted: z.literal(true),
}).strict();

export const leadStatusSchema = z.object({
  status: z.enum(LeadStatus),
}).strict();

export const leadListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(LeadStatus).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  sortBy: z.enum(["createdAt", "updatedAt", "status"]).default("createdAt"),
  direction: z.enum(["asc", "desc"]).default("desc"),
}).refine((value) => !value.from || !value.to || value.from <= value.to, {
  message: "Дата начала периода должна быть раньше даты окончания.",
  path: ["from"],
});

export type CreateLeadInput = z.infer<typeof createLeadSchema>;
export type LeadListQuery = z.infer<typeof leadListQuerySchema>;
