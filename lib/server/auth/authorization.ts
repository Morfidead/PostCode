import { cookies } from "next/headers";
import { CompanyRole, UserRole } from "../../../generated/prisma/client";
import { ApiError } from "../http/api";
import { authService } from "../modules/users/auth-service";
import type { AuthContext, AuthOperations } from "../modules/users/types";
import { readSessionToken, SESSION_COOKIE_NAME } from "./session-cookie";

export async function getCurrentUser(
  request?: Request,
  authenticator: AuthOperations = authService,
): Promise<AuthContext | null> {
  let token: string | null;
  if (request) {
    token = readSessionToken(request);
  } else {
    const cookieStore = await cookies();
    token = cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
  }
  if (!token) return null;
  return authenticator.authenticateToken(token);
}

export async function requireAuth(
  request?: Request,
  authenticator: AuthOperations = authService,
): Promise<AuthContext> {
  const currentUser = await getCurrentUser(request, authenticator);
  if (!currentUser) {
    throw new ApiError(401, "AUTHENTICATION_REQUIRED", "Требуется авторизация.");
  }
  return currentUser;
}

export async function requireRole(
  role: UserRole,
  request?: Request,
  authenticator: AuthOperations = authService,
): Promise<AuthContext> {
  const currentUser = await requireAuth(request, authenticator);
  if (currentUser.user.role !== role) {
    throw new ApiError(403, "FORBIDDEN", "Недостаточно прав.");
  }
  return currentUser;
}

export function requireAdmin(
  request?: Request,
  authenticator: AuthOperations = authService,
): Promise<AuthContext> {
  return requireRole(UserRole.ADMIN, request, authenticator);
}

export async function requireCompanyRole(
  companyId: string,
  roles: CompanyRole[],
  request?: Request,
  authenticator: AuthOperations = authService,
): Promise<AuthContext> {
  const currentUser = await requireAuth(request, authenticator);
  const membership = await authenticator.findCompanyMembership(currentUser.user.id, companyId);
  if (!membership || !roles.includes(membership.role)) {
    throw new ApiError(403, "FORBIDDEN", "Недостаточно прав в этой компании.");
  }
  return currentUser;
}
