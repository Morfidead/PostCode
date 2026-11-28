import assert from "node:assert/strict";
import { test } from "node:test";
import { CompanyEmployeeStatus, CompanyRole, UserRole, UserStatus } from "../generated/prisma/client";
import { requireAdmin, requireCompanyRole } from "../lib/server/auth/authorization";
import { ApiError } from "../lib/server/http/api";
import { AuthService } from "../lib/server/modules/users/auth-service";
import { createAuthHandlers } from "../lib/server/modules/users/auth-handlers";
import {
  profilePatchSchema,
  registerSchema,
  strongPasswordSchema,
} from "../lib/server/modules/users/schemas";
import { UserEmailConflictError } from "../lib/server/modules/users/repository";
import type {
  AuthRepository,
  CompanyMembershipRecord,
  RegistrationRecordInput,
  SessionRecord,
  UserRecord,
} from "../lib/server/modules/users/types";

class MemoryAuthRepository implements AuthRepository {
  readonly users = new Map<string, UserRecord>();
  readonly sessions = new Map<string, SessionRecord>();
  readonly memberships = new Map<string, CompanyMembershipRecord>();
  readonly consents: Array<{
    userId: string;
    policyVersion: string;
    acceptedAt: Date;
    source: string;
  }> = [];
  private nextId = 0;

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    return [...this.users.values()].find((user) => user.email === email) ?? null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async createUserWithConsentAndSession(input: RegistrationRecordInput): Promise<UserRecord> {
    if (await this.findUserByEmail(input.email)) throw new UserEmailConflictError();
    const user: UserRecord = {
      id: `user-${++this.nextId}`,
      email: input.email,
      fullName: input.fullName,
      firstName: input.firstName,
      lastName: input.lastName,
      passwordHash: input.passwordHash,
      role: UserRole.USER,
      status: UserStatus.ACTIVE,
      createdAt: input.consent.acceptedAt,
      deletedAt: null,
    };
    this.users.set(user.id, user);
    this.consents.push({ userId: user.id, ...input.consent });
    this.addSession(user, input.session.tokenHash, input.session.expiresAt);
    return user;
  }

  async createSession(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    const user = this.users.get(userId);
    if (!user) throw new Error("Missing test user.");
    this.addSession(user, tokenHash, expiresAt);
  }

  async findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    return this.sessions.get(tokenHash) ?? null;
  }

  async revokeSessionByTokenHash(tokenHash: string, revokedAt: Date): Promise<void> {
    const session = this.sessions.get(tokenHash);
    if (session) session.revokedAt = revokedAt;
  }

  async revokeAllSessions(userId: string, revokedAt: Date): Promise<void> {
    for (const session of this.sessions.values()) {
      if (session.userId === userId && session.revokedAt === null) session.revokedAt = revokedAt;
    }
  }

  async updatePasswordAndRotateSession(
    userId: string,
    passwordHash: string,
    session: { tokenHash: string; expiresAt: Date },
    now: Date,
  ): Promise<UserRecord> {
    const user = this.users.get(userId);
    if (!user) throw new Error("Missing test user.");
    user.passwordHash = passwordHash;
    await this.revokeAllSessions(userId, now);
    this.addSession(user, session.tokenHash, session.expiresAt);
    return user;
  }

  async updateProfile(
    userId: string,
    profile: { firstName: string; lastName: string; fullName: string },
  ): Promise<UserRecord> {
    const user = this.users.get(userId);
    if (!user) throw new Error("Missing test user.");
    Object.assign(user, profile);
    return user;
  }

  async findCompanyMembership(
    userId: string,
    companyId: string,
  ): Promise<CompanyMembershipRecord | null> {
    return this.memberships.get(`${companyId}:${userId}`) ?? null;
  }

  addMembership(membership: CompanyMembershipRecord): void {
    if (membership.userId) {
      this.memberships.set(`${membership.companyId}:${membership.userId}`, membership);
    }
  }

  private addSession(user: UserRecord, tokenHash: string, expiresAt: Date): void {
    this.sessions.set(tokenHash, {
      id: `session-${this.sessions.size + 1}`,
      userId: user.id,
      tokenHash,
      expiresAt,
      revokedAt: null,
      user,
    });
  }
}

const fakePasswords = {
  hash: async (password: string) => `test-hash:${password}`,
  verify: async (passwordHash: string, password: string) => passwordHash === `test-hash:${password}`,
};

function createTestAuth() {
  const repository = new MemoryAuthRepository();
  let now = new Date();
  let tokenNumber = 0;
  const service = new AuthService(
    repository,
    fakePasswords,
    () => new Date(now),
    () => String(++tokenNumber).padStart(43, "a"),
  );
  return {
    repository,
    service,
    setNow(value: Date) {
      now = value;
    },
  };
}

function registrationInput(email = "person@example.invalid") {
  return registerSchema.parse({
    email,
    password: "StrongPassword123!",
    firstName: "Demo",
    lastName: "User",
    consentAccepted: true,
  });
}

function requestWithOrigin(path: string, body: unknown): Request {
  const origin = process.env.APP_ORIGIN?.trim() || "http://localhost";
  return new Request(new URL(path, origin), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
    },
    body: JSON.stringify(body),
  });
}

const allowRateLimit = {
  consume: () => ({ allowed: true, retryAfterSeconds: 0 }),
};

test("password policy rejects weak passwords", () => {
  assert.equal(strongPasswordSchema.safeParse("weak").success, false);
  assert.equal(strongPasswordSchema.safeParse("StrongPassword123!").success, true);
});

test("registration saves a user, an explicit consent, and a session as USER", async () => {
  const { repository, service } = createTestAuth();
  const result = await service.register(registrationInput(), "policy-v1");

  assert.equal(result.user.role, UserRole.USER);
  assert.equal(result.user.email, "person@example.invalid");
  assert.equal(repository.users.get(result.user.id)?.passwordHash, "test-hash:StrongPassword123!");
  assert.deepEqual(repository.consents.map(({ policyVersion, source }) => ({ policyVersion, source })), [
    { policyVersion: "policy-v1", source: "web-register" },
  ]);
  assert.equal(repository.sessions.size, 1);
});

test("registration rejects duplicate email and missing consent policy configuration", async () => {
  const { repository, service } = createTestAuth();
  await service.register(registrationInput(), "policy-v1");
  await assert.rejects(
    service.register(registrationInput(), "policy-v1"),
    (error: unknown) => error instanceof ApiError && error.status === 409,
  );
  await assert.rejects(
    service.register(registrationInput("other@example.invalid"), undefined),
    (error: unknown) => error instanceof ApiError && error.status === 503,
  );
  assert.equal(repository.users.size, 1);
});

test("login uses the same error for an unknown account and an incorrect password", async () => {
  const { service } = createTestAuth();
  await service.register(registrationInput(), "policy-v1");
  const successfulLogin = await service.login({
    email: "PERSON@example.invalid",
    password: "StrongPassword123!",
  });
  assert.equal(successfulLogin.user.email, "person@example.invalid");

  const failure = async (email: string, password: string) => {
    try {
      await service.login({ email, password });
      assert.fail("Expected login to fail.");
    } catch (error) {
      assert.ok(error instanceof ApiError);
      return { status: error.status, message: error.message };
    }
  };
  assert.deepEqual(
    await failure("person@example.invalid", "WrongPassword123!"),
    await failure("missing@example.invalid", "WrongPassword123!"),
  );
});

test("expired sessions are rejected and logout revokes the current session", async () => {
  const { service, setNow } = createTestAuth();
  const registered = await service.register(registrationInput(), "policy-v1");
  setNow(registered.expiresAt);
  assert.equal(await service.authenticateToken(registered.token), null);

  const freshAuth = createTestAuth();
  const active = await freshAuth.service.register(registrationInput(), "policy-v1");
  await freshAuth.service.logout(active.token);
  assert.equal(await freshAuth.service.authenticateToken(active.token), null);
});

test("logout-all revokes every active session for the user", async () => {
  const { service } = createTestAuth();
  const registered = await service.register(registrationInput(), "policy-v1");
  const secondSession = await service.login({
    email: "person@example.invalid",
    password: "StrongPassword123!",
  });
  await service.logoutAll(registered.user.id);
  assert.equal(await service.authenticateToken(registered.token), null);
  assert.equal(await service.authenticateToken(secondSession.token), null);
});

test("changing a password rotates the current session and revokes older sessions", async () => {
  const { service } = createTestAuth();
  const registered = await service.register(registrationInput(), "policy-v1");
  const otherSession = await service.login({
    email: "person@example.invalid",
    password: "StrongPassword123!",
  });
  const changed = await service.changePassword(registered.user.id, {
    currentPassword: "StrongPassword123!",
    newPassword: "AnotherStrong123!",
  });
  assert.equal(await service.authenticateToken(registered.token), null);
  assert.equal(await service.authenticateToken(otherSession.token), null);
  assert.equal((await service.authenticateToken(changed.token))?.user.id, registered.user.id);
});

test("auth endpoints require authentication and do not serialize credentials", async () => {
  const { service } = createTestAuth();
  const handlers = createAuthHandlers({
    service,
    limiter: allowRateLimit,
    getConsentPolicyVersion: () => "policy-v1",
    recordEvent: async () => {},
  });
  const unauthenticated = await handlers.getProfile(new Request("http://localhost/api/users/profile"));
  assert.equal(unauthenticated.status, 401);

  const response = await handlers.register(
    requestWithOrigin("/api/auth/register", registrationInput()),
  );
  assert.equal(response.status, 201);
  const serializedBody = await response.text();
  assert.equal(serializedBody.includes("StrongPassword123!"), false);
  assert.equal(serializedBody.includes("test-hash:"), false);
  assert.equal(serializedBody.includes("token"), false);
  assert.equal(response.headers.get("set-cookie")?.includes("HttpOnly"), true);

  const loginResponse = await handlers.login(
    requestWithOrigin("/api/auth/login", {
      email: "person@example.invalid",
      password: "StrongPassword123!",
    }),
  );
  const loginBody = await loginResponse.text();
  assert.equal(loginResponse.status, 200);
  assert.equal(loginBody.includes("StrongPassword123!"), false);
  assert.equal(loginBody.includes("test-hash:"), false);
  assert.equal(loginBody.includes("token"), false);

  const sessionCookie = response.headers.get("set-cookie")?.split(";")[0];
  assert.ok(sessionCookie);
  const origin = process.env.APP_ORIGIN?.trim() || "http://localhost";
  const logoutResponse = await handlers.logout(new Request(new URL("/api/auth/logout", origin), {
    method: "POST",
    headers: { Origin: origin, Cookie: sessionCookie },
  }));
  assert.equal(logoutResponse.status, 200);
  const sessionToken = sessionCookie.slice("postcode_session=".length);
  assert.equal(await service.authenticateToken(sessionToken), null);
});

test("regular users cannot access admin functions or submit privileged roles", async () => {
  const { service } = createTestAuth();
  const registered = await service.register(registrationInput(), "policy-v1");
  const request = new Request("http://localhost/api/admin", {
    headers: { Cookie: `postcode_session=${registered.token}` },
  });
  await assert.rejects(
    requireAdmin(request, service),
    (error: unknown) => error instanceof ApiError && error.status === 403,
  );

  const privilegedInput = { ...registrationInput(), role: "ADMIN" };
  assert.equal(registerSchema.safeParse(privilegedInput).success, false);
  assert.equal(profilePatchSchema.safeParse({ firstName: "Demo", role: "ADMIN" }).success, false);
});

test("registration rejects unaccepted consent and malformed origins", async () => {
  const { service } = createTestAuth();
  const handlers = createAuthHandlers({
    service,
    limiter: allowRateLimit,
    getConsentPolicyVersion: () => "policy-v1",
    recordEvent: async () => {},
  });
  const consentResponse = await handlers.register(
    requestWithOrigin("/api/auth/register", {
      ...registrationInput(),
      consentAccepted: false,
    }),
  );
  assert.equal(consentResponse.status, 400);

  const badOrigin = new Request("http://localhost/api/auth/register", {
    method: "POST",
    headers: { Origin: "null", "Content-Type": "application/json" },
    body: JSON.stringify(registrationInput()),
  });
  assert.equal((await handlers.register(badOrigin)).status, 403);
});

test("company access is membership-scoped rather than a global user role", async () => {
  const { repository, service } = createTestAuth();
  const registered = await service.register(registrationInput(), "policy-v1");
  const membership: CompanyMembershipRecord = {
    companyId: "company-1",
    userId: registered.user.id,
    role: CompanyRole.COMPANY_ADMIN,
    status: CompanyEmployeeStatus.ACTIVE,
  };
  repository.addMembership(membership);
  const request = new Request("http://localhost/api/companies/company-1", {
    headers: { Cookie: `postcode_session=${registered.token}` },
  });
  assert.equal(
    (await requireCompanyRole("company-1", [CompanyRole.COMPANY_ADMIN], request, service)).user.id,
    registered.user.id,
  );
  await assert.rejects(
    requireCompanyRole("company-2", [CompanyRole.COMPANY_ADMIN], request, service),
    (error: unknown) => error instanceof ApiError && error.status === 403,
  );
  assert.notEqual(registered.user.role, UserRole.ADMIN);
});
