import { z } from "zod";
import { requireAdmin } from "../../auth/authorization";
import { enforceRateLimit, getClientAddress, processLocalRateLimiter, type RateLimiter } from "../../auth/rate-limit";
import { ApiError, apiSuccess, parseJsonBody, withApiErrors } from "../../http/api";
import { assertSameOrigin } from "../../http/security";
import { authService } from "../users/auth-service";
import type { AuthOperations } from "../users/types";
import { LeadService, leadService, normalizeLeadContact } from "./service";
import { createLeadSchema, leadListQuerySchema, leadStatusSchema } from "./schemas";

export interface LeadHandlerDependencies {
  auth: AuthOperations;
  service: LeadService;
  limiter: RateLimiter;
  getConsentPolicyVersion: () => string | undefined;
}

function parseQuery(request: Request) {
  const params = new URL(request.url).searchParams;
  const parsed = leadListQuerySchema.safeParse(Object.fromEntries(params.entries()));
  if (!parsed.success) {
    throw new ApiError(400, "VALIDATION_ERROR", "Проверьте параметры фильтрации.", parsed.error.issues);
  }
  return parsed.data;
}

const uuidSchema = z.string().uuid();

export function createLeadHandlers(dependencies: LeadHandlerDependencies) {
  const { auth, service, limiter } = dependencies;

  const createLead = withApiErrors(async (request) => {
    assertSameOrigin(request);
    const address = getClientAddress(request);
    enforceRateLimit(limiter, "lead-ip", address, 5, 60 * 60 * 1000);
    const input = await parseJsonBody(request, createLeadSchema);
    enforceRateLimit(limiter, "lead-contact", normalizeLeadContact(input.contact), 3, 60 * 60 * 1000);
    const lead = await service.create(input, dependencies.getConsentPolicyVersion());
    return apiSuccess({ lead }, 201);
  });

  const listLeads = withApiErrors(async (request) => {
    await requireAdmin(request, auth);
    const query = parseQuery(request);
    const result = await service.list(query);
    return apiSuccess({
      ...result,
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total: result.total,
        totalPages: Math.ceil(result.total / query.pageSize),
      },
    });
  });

  const updateLead = (id: string) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    await requireAdmin(request, auth);
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) throw new ApiError(400, "INVALID_ID", "Некорректный идентификатор.");
    const input = await parseJsonBody(request, leadStatusSchema);
    return apiSuccess({ lead: await service.updateStatus(parsedId.data, input.status) });
  });

  return { createLead, listLeads, updateLead };
}

export const leadHandlers = createLeadHandlers({
  auth: authService,
  service: leadService,
  limiter: processLocalRateLimiter,
  getConsentPolicyVersion: () => process.env.LEAD_CONTACT_CONSENT_VERSION,
});
