import { ConsentPurpose, LeadStatus, Prisma } from "../../../../generated/prisma/client";
import type { CreateLeadInput, LeadListQuery } from "./schemas";

export interface LeadRecord {
  id: string;
  name: string;
  contact: string;
  source: string;
  tariffInterest: string | null;
  frequency: number | null;
  status: LeadStatus;
  consentVersion: string;
  consentedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface LeadRepository {
  create(input: CreateLeadInput, consentVersion: string, now: Date): Promise<Pick<LeadRecord, "id" | "status" | "createdAt">>;
  list(query: LeadListQuery): Promise<{ leads: LeadRecord[]; total: number }>;
  updateStatus(id: string, status: LeadStatus): Promise<LeadRecord | null>;
}

export class PrismaLeadRepository implements LeadRepository {
  private async database() {
    return (await import("../../db/prisma")).prisma;
  }

  async create(
    input: CreateLeadInput,
    consentVersion: string,
    now: Date,
  ): Promise<Pick<LeadRecord, "id" | "status" | "createdAt">> {
    const prisma = await this.database();
    return prisma.$transaction(async (transaction) => {
      const lead = await transaction.lead.create({
        data: {
          name: input.name,
          contact: input.contact,
          source: input.source,
          tariffInterest: input.tariffInterest || null,
          frequency: input.frequency ?? null,
          consentVersion,
          consentedAt: now,
        },
        select: { id: true, status: true, createdAt: true },
      });

      await transaction.consent.create({
        data: {
          leadId: lead.id,
          purpose: ConsentPurpose.LEAD_CONTACT,
          policyVersion: consentVersion,
          acceptedAt: now,
          source: input.source,
        },
      });
      await transaction.analyticsEvent.create({
        data: {
          eventType: "LEAD_CREATED",
          properties: { source: input.source },
          occurredAt: now,
        },
      });
      return lead;
    });
  }

  async list(query: LeadListQuery): Promise<{ leads: LeadRecord[]; total: number }> {
    const prisma = await this.database();
    const where: Prisma.LeadWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.from || query.to ? {
        createdAt: {
          ...(query.from ? { gte: query.from } : {}),
          ...(query.to ? { lte: query.to } : {}),
        },
      } : {}),
      ...(query.q ? {
        OR: [
          { name: { contains: query.q, mode: "insensitive" } },
          { contact: { contains: query.q, mode: "insensitive" } },
          { tariffInterest: { contains: query.q, mode: "insensitive" } },
        ],
      } : {}),
    };
    const [leads, total] = await prisma.$transaction([
      prisma.lead.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { [query.sortBy]: query.direction },
      }),
      prisma.lead.count({ where }),
    ]);
    return { leads, total };
  }

  async updateStatus(id: string, status: LeadStatus): Promise<LeadRecord | null> {
    const prisma = await this.database();
    const existing = await prisma.lead.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return null;
    return prisma.lead.update({ where: { id }, data: { status } });
  }
}

export const leadRepository = new PrismaLeadRepository();
