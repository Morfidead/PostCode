import {
  CompanyEmployeeStatus,
  CompanyStatus,
  ConsentPurpose,
  Prisma,
  UserRole,
  UserStatus,
} from "../../../../generated/prisma/client";
import type {
  AuthRepository,
  CompanyMembershipRecord,
  RegistrationRecordInput,
  SessionRecord,
  UserRecord,
} from "./types";

export class UserEmailConflictError extends Error {
  constructor() {
    super("A user with this email already exists.");
    this.name = "UserEmailConflictError";
  }
}

export class PrismaAuthRepository implements AuthRepository {
  private async database() {
    return (await import("../../db/prisma")).prisma;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const prisma = await this.database();
    return prisma.user.findUnique({ where: { email } });
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const prisma = await this.database();
    return prisma.user.findUnique({ where: { id } });
  }

  async createUserWithConsentAndSession(input: RegistrationRecordInput): Promise<UserRecord> {
    try {
      const prisma = await this.database();
      return await prisma.$transaction(async (transaction) => {
        const user = await transaction.user.create({
          data: {
            email: input.email,
            fullName: input.fullName,
            firstName: input.firstName,
            lastName: input.lastName,
            passwordHash: input.passwordHash,
            role: UserRole.USER,
            status: UserStatus.ACTIVE,
          },
        });
        await transaction.consent.create({
          data: {
            userId: user.id,
            purpose: ConsentPurpose.ACCOUNT,
            policyVersion: input.consent.policyVersion,
            acceptedAt: input.consent.acceptedAt,
            source: input.consent.source,
          },
        });
        await transaction.session.create({
          data: {
            userId: user.id,
            tokenHash: input.session.tokenHash,
            expiresAt: input.session.expiresAt,
          },
        });
        return user;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002" &&
        String(error.meta?.target).toLowerCase().includes("email")
      ) {
        throw new UserEmailConflictError();
      }
      throw error;
    }
  }

  async createSession(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    const prisma = await this.database();
    await prisma.session.create({ data: { userId, tokenHash, expiresAt } });
  }

  async findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    const prisma = await this.database();
    return prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
  }

  async revokeSessionByTokenHash(tokenHash: string, revokedAt: Date): Promise<void> {
    const prisma = await this.database();
    await prisma.session.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt },
    });
  }

  async revokeAllSessions(userId: string, revokedAt: Date): Promise<void> {
    const prisma = await this.database();
    await prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt },
    });
  }

  async updatePasswordAndRotateSession(
    userId: string,
    passwordHash: string,
    session: { tokenHash: string; expiresAt: Date },
    now: Date,
  ): Promise<UserRecord> {
    const prisma = await this.database();
    return prisma.$transaction(async (transaction) => {
      const user = await transaction.user.update({
        where: { id: userId },
        data: { passwordHash },
      });
      await transaction.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await transaction.session.create({
        data: {
          userId,
          tokenHash: session.tokenHash,
          expiresAt: session.expiresAt,
        },
      });
      return user;
    });
  }

  async updateProfile(
    userId: string,
    profile: { firstName: string; lastName: string; fullName: string },
  ): Promise<UserRecord> {
    const prisma = await this.database();
    return prisma.user.update({
      where: { id: userId },
      data: profile,
    });
  }

  async findCompanyMembership(userId: string, companyId: string): Promise<CompanyMembershipRecord | null> {
    const prisma = await this.database();
    const membership = await prisma.companyEmployee.findFirst({
      where: {
        userId,
        companyId,
        status: CompanyEmployeeStatus.ACTIVE,
        company: { status: CompanyStatus.ACTIVE },
      },
      select: { companyId: true, userId: true, role: true, status: true },
    });
    return membership;
  }
}

export const userRepository = new PrismaAuthRepository();
