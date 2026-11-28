import { enforceRateLimit, getClientAddress, type RateLimiter } from "../../auth/rate-limit";
import { getCurrentUser } from "../../auth/authorization";
import type { AuthOperations } from "../users/types";
import { ApiError, apiSuccess, parseJsonBody, withApiErrors } from "../../http/api";
import { assertSameOrigin } from "../../http/security";
import { analyticsEventSchema } from "./schemas";

export type AnalyticsEventType =
  | "SITE_VISIT"
  | "REGISTRATION"
  | "LOGIN"
  | "TARIFF_VIEW"
  | "SUBSCRIPTION_CHECKOUT_STARTED"
  | "SUBSCRIPTION_ACTIVATED"
  | "BONUS_ACTIVATED"
  | "COMPANY_FEATURE_USED"
  | "LEAD_CREATED";

export interface AnalyticsEventInput {
  eventType: AnalyticsEventType;
  userId?: string | null;
  companyId?: string | null;
  sessionId?: string | null;
  properties?: Record<string, string | number | boolean>;
  occurredAt?: Date;
}

export class AnalyticsEventService {
  async record(input: AnalyticsEventInput): Promise<void> {
    const { prisma } = await import("../../db/prisma");
    const occurredAt = input.occurredAt ?? new Date();
    const dedupeSince = new Date(occurredAt.getTime() - 15 * 60 * 1000);

    if (input.userId && input.sessionId) {
      const recentEvent = await prisma.analyticsEvent.findFirst({
        where: {
          eventType: input.eventType,
          userId: input.userId,
          sessionId: input.sessionId,
          occurredAt: { gte: dedupeSince, lte: occurredAt },
        },
        select: { id: true },
      });
      if (recentEvent) return;
    }

    await prisma.analyticsEvent.create({
      data: {
        eventType: input.eventType,
        userId: input.userId ?? null,
        companyId: input.companyId ?? null,
        sessionId: input.sessionId ?? null,
        properties: input.properties ?? {},
        occurredAt,
      },
    });
  }
}

export const analyticsEventService = new AnalyticsEventService();

export async function recordAnalyticsEventSafely(
  input: AnalyticsEventInput,
  service: AnalyticsEventService = analyticsEventService,
): Promise<void> {
  try {
    await service.record(input);
  } catch (error) {
    console.error(
      "Analytics event recording failed",
      input.eventType,
      error instanceof Error ? error.name : "UnknownError",
    );
  }
}

export interface AnalyticsEventHandlerDependencies {
  auth: AuthOperations;
  limiter: RateLimiter;
  recordEvent?: (input: AnalyticsEventInput) => Promise<void>;
}

export function createAnalyticsEventHandler(dependencies: AnalyticsEventHandlerDependencies) {
  return withApiErrors(async (request) => {
    assertSameOrigin(request);
    const input = await parseJsonBody(request, analyticsEventSchema);
    const address = getClientAddress(request);
    const windowMs = input.eventType === "SITE_VISIT" ? 15 * 60 * 1000 : 60 * 1000;
    const limit = input.eventType === "SITE_VISIT" ? 1 : 5;
    enforceRateLimit(dependencies.limiter, `analytics-${input.eventType}`, address, limit, windowMs);

    const current = await getCurrentUser(request, dependencies.auth);
    const serviceInput: AnalyticsEventInput = {
      eventType: input.eventType,
      ...(current ? {
        userId: current.user.id,
        sessionId: current.sessionId,
      } : {}),
      ...(input.properties ? { properties: input.properties } : {}),
    };

    try {
      await (dependencies.recordEvent ?? ((event) => analyticsEventService.record(event)))(serviceInput);
    } catch (error) {
      console.error(
        "Analytics event recording failed",
        input.eventType,
        error instanceof Error ? error.name : "UnknownError",
      );
      throw new ApiError(503, "ANALYTICS_UNAVAILABLE", "Аналитика временно недоступна.");
    }
    return apiSuccess({ recorded: true });
  });
}
