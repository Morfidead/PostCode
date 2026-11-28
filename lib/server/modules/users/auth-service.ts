import { UserStatus } from "../../../../generated/prisma/client";
import { ApiError } from "../../http/api";
import { argon2idPasswordHasher, type PasswordHasher } from "../../auth/password";
import {
  generateSessionToken,
  hashSessionToken,
  SESSION_TTL_SECONDS,
} from "../../auth/session-cookie";
import { UserEmailConflictError, userRepository } from "./repository";
import type {
  AuthContext,
  AuthOperations,
  AuthRepository,
  AuthResult,
  PublicUser,
  UserRecord,
} from "./types";
import type {
  ChangePasswordInput,
  LoginInput,
  ProfilePatchInput,
  RegisterInput,
} from "./schemas";

export class AuthService implements AuthOperations {
  constructor(
    private readonly repository: AuthRepository,
    private readonly passwords: PasswordHasher = argon2idPasswordHasher,
    private readonly clock: () => Date = () => new Date(),
    private readonly createToken: () => string = generateSessionToken,
  ) {}

  async register(input: RegisterInput, consentPolicyVersion: string | undefined): Promise<AuthResult> {
    if (!input.consentAccepted) {
      throw new ApiError(400, "CONSENT_REQUIRED", "Для регистрации необходимо принять согласие.");
    }
    if (!consentPolicyVersion?.trim()) {
      throw new ApiError(
        503,
        "CONSENT_POLICY_UNAVAILABLE",
        "Регистрация временно недоступна: версия текста согласия не настроена.",
      );
    }

    const email = input.email.trim().toLowerCase();
    if (await this.repository.findUserByEmail(email)) {
      throw new ApiError(409, "EMAIL_ALREADY_REGISTERED", "Аккаунт с таким email уже существует.");
    }

    const now = this.clock();
    const token = this.createToken();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
    const passwordHash = await this.passwords.hash(input.password);

    try {
      const user = await this.repository.createUserWithConsentAndSession({
        email,
        firstName: input.firstName,
        lastName: input.lastName,
        fullName: `${input.firstName} ${input.lastName}`,
        passwordHash,
        session: { tokenHash: hashSessionToken(token), expiresAt },
        consent: {
          policyVersion: consentPolicyVersion.trim(),
          acceptedAt: now,
          source: "web-register",
        },
      });
      return { user: toPublicUser(user), token, expiresAt };
    } catch (error) {
      if (error instanceof UserEmailConflictError) {
        throw new ApiError(409, "EMAIL_ALREADY_REGISTERED", "Аккаунт с таким email уже существует.");
      }
      throw error;
    }
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const email = input.email.trim().toLowerCase();
    const user = await this.repository.findUserByEmail(email);
    const passwordIsValid = user
      ? await this.passwords.verify(user.passwordHash, input.password)
      : await this.performDummyPasswordWork(input.password);

    if (!user || !passwordIsValid || user.status !== UserStatus.ACTIVE || user.deletedAt !== null) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Неверный email или пароль.");
    }

    const now = this.clock();
    const token = this.createToken();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
    await this.repository.createSession(user.id, hashSessionToken(token), expiresAt);
    return { user: toPublicUser(user), token, expiresAt };
  }

  async authenticateToken(token: string): Promise<AuthContext | null> {
    const session = await this.repository.findSessionByTokenHash(hashSessionToken(token));
    const now = this.clock();
    if (
      !session ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= now.getTime() ||
      session.user.status !== UserStatus.ACTIVE ||
      session.user.deletedAt !== null
    ) {
      return null;
    }
    return { user: toPublicUser(session.user), sessionId: session.id };
  }

  async logout(token: string | null): Promise<void> {
    if (!token) return;
    await this.repository.revokeSessionByTokenHash(hashSessionToken(token), this.clock());
  }

  async logoutAll(userId: string): Promise<void> {
    await this.repository.revokeAllSessions(userId, this.clock());
  }

  async changePassword(userId: string, input: ChangePasswordInput): Promise<AuthResult> {
    const user = await this.repository.findUserById(userId);
    if (!user || user.status !== UserStatus.ACTIVE || user.deletedAt !== null) {
      throw new ApiError(401, "AUTHENTICATION_REQUIRED", "Требуется авторизация.");
    }
    if (!(await this.passwords.verify(user.passwordHash, input.currentPassword))) {
      throw new ApiError(400, "CURRENT_PASSWORD_INVALID", "Текущий пароль указан неверно.");
    }

    const now = this.clock();
    const token = this.createToken();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
    const passwordHash = await this.passwords.hash(input.newPassword);
    const updatedUser = await this.repository.updatePasswordAndRotateSession(
      userId,
      passwordHash,
      { tokenHash: hashSessionToken(token), expiresAt },
      now,
    );
    return { user: toPublicUser(updatedUser), token, expiresAt };
  }

  async updateProfile(userId: string, input: ProfilePatchInput): Promise<PublicUser> {
    const existing = await this.repository.findUserById(userId);
    if (!existing || existing.status !== UserStatus.ACTIVE || existing.deletedAt !== null) {
      throw new ApiError(401, "AUTHENTICATION_REQUIRED", "Требуется авторизация.");
    }

    const firstName = input.firstName ?? existing.firstName ?? existing.fullName;
    const lastName = input.lastName ?? existing.lastName ?? "";
    const fullName = `${firstName} ${lastName}`.trim();
    if (fullName.length > 160) {
      throw new ApiError(400, "PROFILE_NAME_TOO_LONG", "Имя и фамилия вместе слишком длинные.");
    }

    const user = await this.repository.updateProfile(userId, { firstName, lastName, fullName });
    return toPublicUser(user);
  }

  findCompanyMembership(userId: string, companyId: string) {
    return this.repository.findCompanyMembership(userId, companyId);
  }

  private async performDummyPasswordWork(password: string): Promise<boolean> {
    await this.passwords.hash(password);
    return false;
  }
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
  };
}

export const authService = new AuthService(userRepository);
