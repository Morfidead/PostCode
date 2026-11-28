import type {
  CompanyEmployeeStatus,
  CompanyRole,
  UserRole,
  UserStatus,
} from "../../../../generated/prisma/client";
import type {
  ChangePasswordInput,
  LoginInput,
  ProfilePatchInput,
  RegisterInput,
} from "./schemas";

export interface UserRecord {
  id: string;
  email: string;
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  createdAt: Date;
  deletedAt: Date | null;
}

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  role: UserRole;
  status: UserStatus;
  createdAt: Date;
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  user: UserRecord;
}

export interface CompanyMembershipRecord {
  companyId: string;
  userId: string | null;
  role: CompanyRole;
  status: CompanyEmployeeStatus;
}

export interface RegistrationRecordInput {
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  passwordHash: string;
  session: { tokenHash: string; expiresAt: Date };
  consent: { policyVersion: string; acceptedAt: Date; source: string };
}

export interface AuthRepository {
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  createUserWithConsentAndSession(input: RegistrationRecordInput): Promise<UserRecord>;
  createSession(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
  revokeSessionByTokenHash(tokenHash: string, revokedAt: Date): Promise<void>;
  revokeAllSessions(userId: string, revokedAt: Date): Promise<void>;
  updatePasswordAndRotateSession(
    userId: string,
    passwordHash: string,
    session: { tokenHash: string; expiresAt: Date },
    now: Date,
  ): Promise<UserRecord>;
  updateProfile(userId: string, profile: {
    firstName: string;
    lastName: string;
    fullName: string;
  }): Promise<UserRecord>;
  findCompanyMembership(userId: string, companyId: string): Promise<CompanyMembershipRecord | null>;
}

export interface AuthResult {
  user: PublicUser;
  token: string;
  expiresAt: Date;
}

export interface AuthContext {
  user: PublicUser;
  sessionId: string;
}

export interface AuthOperations {
  register(input: RegisterInput, consentPolicyVersion: string | undefined): Promise<AuthResult>;
  login(input: LoginInput): Promise<AuthResult>;
  authenticateToken(token: string): Promise<AuthContext | null>;
  logout(token: string | null): Promise<void>;
  logoutAll(userId: string): Promise<void>;
  changePassword(userId: string, input: ChangePasswordInput): Promise<AuthResult>;
  updateProfile(userId: string, input: ProfilePatchInput): Promise<PublicUser>;
  findCompanyMembership(userId: string, companyId: string): Promise<CompanyMembershipRecord | null>;
}
