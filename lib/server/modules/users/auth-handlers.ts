import { authService } from "./auth-service";
import type { AuthOperations } from "./types";
import {
  changePasswordSchema,
  loginSchema,
  profilePatchSchema,
  registerSchema,
} from "./schemas";
import {
  apiSuccess,
  parseJsonBody,
  withApiErrors,
} from "../../http/api";
import { assertSameOrigin } from "../../http/security";
import {
  enforceRateLimit,
  getClientAddress,
  processLocalRateLimiter,
  type RateLimiter,
} from "../../auth/rate-limit";
import {
  clearSessionCookie,
  readSessionToken,
  setSessionCookie,
} from "../../auth/session-cookie";
import { requireAuth } from "../../auth/authorization";
import {
  recordAnalyticsEventSafely,
  type AnalyticsEventInput,
} from "../analytics/events";

export interface AuthHandlerDependencies {
  service: AuthOperations;
  limiter: RateLimiter;
  getConsentPolicyVersion: () => string | undefined;
  recordEvent?: (input: AnalyticsEventInput) => Promise<void>;
}

export function createAuthHandlers(dependencies: AuthHandlerDependencies) {
  const { service, limiter } = dependencies;
  const recordEvent = dependencies.recordEvent ?? recordAnalyticsEventSafely;
  const register = withApiErrors(async (request) => {
    assertSameOrigin(request);
    const address = getClientAddress(request);
    enforceRateLimit(limiter, "register-ip", address, 20, 15 * 60 * 1000);
    const input = await parseJsonBody(request, registerSchema);
    enforceRateLimit(limiter, "register-email", input.email, 5, 60 * 60 * 1000);

    const result = await service.register(input, dependencies.getConsentPolicyVersion());
    await recordEvent({ eventType: "REGISTRATION", userId: result.user.id });
    const response = apiSuccess({ user: result.user }, 201);
    setSessionCookie(response, result.token, result.expiresAt);
    return response;
  });

  const login = withApiErrors(async (request) => {
    assertSameOrigin(request);
    const address = getClientAddress(request);
    enforceRateLimit(limiter, "login-ip", address, 30, 15 * 60 * 1000);
    const input = await parseJsonBody(request, loginSchema);
    enforceRateLimit(limiter, "login-email", input.email, 10, 15 * 60 * 1000);

    const result = await service.login(input);
    await recordEvent({ eventType: "LOGIN", userId: result.user.id });
    const response = apiSuccess({ user: result.user });
    setSessionCookie(response, result.token, result.expiresAt);
    return response;
  });

  const logout = withApiErrors(async (request) => {
    assertSameOrigin(request);
    await service.logout(readSessionToken(request));
    const response = apiSuccess({ success: true });
    clearSessionCookie(response);
    return response;
  });

  const logoutAll = withApiErrors(async (request) => {
    assertSameOrigin(request);
    const currentUser = await requireAuth(request, service);
    await service.logoutAll(currentUser.user.id);
    const response = apiSuccess({ success: true });
    clearSessionCookie(response);
    return response;
  });

  const me = withApiErrors(async (request) => {
    const currentUser = await requireAuth(request, service);
    return apiSuccess({ user: currentUser.user });
  });

  const getProfile = withApiErrors(async (request) => {
    const currentUser = await requireAuth(request, service);
    return apiSuccess({ user: currentUser.user });
  });

  const patchProfile = withApiErrors(async (request) => {
    assertSameOrigin(request);
    const currentUser = await requireAuth(request, service);
    const input = await parseJsonBody(request, profilePatchSchema);
    const user = await service.updateProfile(currentUser.user.id, input);
    return apiSuccess({ user });
  });

  const changePassword = withApiErrors(async (request) => {
    assertSameOrigin(request);
    const currentUser = await requireAuth(request, service);
    const address = getClientAddress(request);
    enforceRateLimit(limiter, "change-password-ip", address, 20, 60 * 60 * 1000);
    enforceRateLimit(limiter, "change-password-user", currentUser.user.id, 10, 15 * 60 * 1000);
    const input = await parseJsonBody(request, changePasswordSchema);
    const result = await service.changePassword(currentUser.user.id, input);
    const response = apiSuccess({ user: result.user });
    setSessionCookie(response, result.token, result.expiresAt);
    return response;
  });

  return {
    register,
    login,
    logout,
    logoutAll,
    me,
    getProfile,
    patchProfile,
    changePassword,
  };
}

export const authHandlers = createAuthHandlers({
  service: authService,
  limiter: processLocalRateLimiter,
  getConsentPolicyVersion: () => process.env.PERSONAL_DATA_CONSENT_VERSION,
});

