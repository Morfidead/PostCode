import { LeadStatus } from "../../../../generated/prisma/client";
import { ApiError } from "../../http/api";
import type { CreateLeadInput, LeadListQuery } from "./schemas";
import type { LeadRepository } from "./repository";
import { leadRepository } from "./repository";

export class LeadService {
  constructor(
    private readonly repository: LeadRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async create(input: CreateLeadInput, consentVersion: string | undefined) {
    if (!consentVersion?.trim()) {
      throw new ApiError(
        503,
        "LEAD_CONSENT_POLICY_UNAVAILABLE",
        "Заявка временно недоступна: версия текста согласия не настроена.",
      );
    }

    const contact = normalizeLeadContact(input.contact);
    const lead = await this.repository.create(
      { ...input, contact },
      consentVersion.trim(),
      this.clock(),
    );
    return lead;
  }

  list(query: LeadListQuery) {
    return this.repository.list(query);
  }

  async updateStatus(id: string, status: LeadStatus) {
    const lead = await this.repository.updateStatus(id, status);
    if (!lead) throw new ApiError(404, "LEAD_NOT_FOUND", "Заявка не найдена.");
    return lead;
  }
}

export function normalizeLeadContact(value: string): string {
  const trimmed = value.trim();
  return zIsEmail(trimmed) ? trimmed.toLowerCase() : trimmed.replace(/[().\s-]/g, "");
}

function zIsEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export const leadService = new LeadService(leadRepository);
