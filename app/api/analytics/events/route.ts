import { authService } from "@/lib/server/modules/users/auth-service";
import { createAnalyticsEventHandler } from "@/lib/server/modules/analytics/events";
import { processLocalRateLimiter } from "@/lib/server/auth/rate-limit";

export const POST = createAnalyticsEventHandler({
  auth: authService,
  limiter: processLocalRateLimiter,
});
