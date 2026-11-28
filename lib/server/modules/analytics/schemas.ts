import { z } from "zod";

export const analyticsEventSchema = z.object({
  eventType: z.enum(["SITE_VISIT", "TARIFF_VIEW", "SUBSCRIPTION_CHECKOUT_STARTED"]),
  properties: z.object({
    page: z.enum(["/", "/premium"]).optional(),
    tariffId: z.string().uuid().optional(),
  }).strict().optional(),
}).strict();

export const analyticsRangeSchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
}).refine((value) => !value.from || !value.to || value.from <= value.to, {
  message: "Дата начала периода должна быть раньше даты окончания.",
  path: ["from"],
});
