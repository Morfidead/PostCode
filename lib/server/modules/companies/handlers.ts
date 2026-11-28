import { CompanyRole } from "../../../../generated/prisma/client";
import { requireAdmin, requireAuth, requireCompanyRole } from "../../auth/authorization";
import { assertSameOrigin } from "../../http/security";
import {
  apiSuccess,
  ApiError,
  parseJsonBody,
  withApiErrors,
} from "../../http/api";
import { serializeBigInts } from "../../serialize";
import { authService } from "../users/auth-service";
import type { AuthOperations } from "../users/types";
import { CompanyService } from "./service";
import {
  recordAnalyticsEventSafely,
  type AnalyticsEventInput,
} from "../analytics/events";
import {
  acceptInvitationTokenSchema,
  addEmployeeSchema,
  createCompanySchema,
  createCompanySubscriptionSchema,
  createCompanyTariffSchema,
  createInvoiceSchema,
  demoInvoicePaymentSchema,
  inviteEmployeeSchema,
  recordUsageSchema,
  reportQuerySchema,
  updateCompanySchema,
  updateCompanySubscriptionSchema,
  updateCompanyTariffSchema,
  updateEmployeeSchema,
} from "./schemas";
import { companyService } from "./service-singleton";

export interface CompanyHandlerDependencies {
  service: CompanyService;
  auth: AuthOperations;
  recordEvent?: (input: AnalyticsEventInput) => Promise<void>;
}

const uuidSchema = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const companyReaders = [CompanyRole.COMPANY_ADMIN, CompanyRole.COMPANY_EMPLOYEE];

function validateId(id: string): string {
  if (!uuidSchema.test(id)) {
    throw new ApiError(400, "INVALID_ID", "Некорректный идентификатор.");
  }
  return id;
}

function queryRange(request: Request) {
  const search = new URL(request.url).searchParams;
  const parsed = reportQuerySchema.safeParse({
    ...(search.has("from") ? { from: search.get("from") } : {}),
    ...(search.has("to") ? { to: search.get("to") } : {}),
  });
  if (!parsed.success) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "Проверьте диапазон дат.",
      parsed.error.issues.map((issue) => ({
        field: issue.path.map(String).join("."),
        message: issue.message,
      })),
    );
  }
  return parsed.data;
}

export function createCompanyHandlers(dependencies: CompanyHandlerDependencies) {
  const { service, auth } = dependencies;
  const recordEvent = dependencies.recordEvent ?? recordAnalyticsEventSafely;

  const listCompanies = withApiErrors(async (request) => {
    const current = await requireAuth(request, auth);
    return apiSuccess({ companies: serializeBigInts(await service.listCompanies(current.user.id)) });
  });

  const createCompany = withApiErrors(async (request) => {
    assertSameOrigin(request);
    const current = await requireAuth(request, auth);
    const input = await parseJsonBody(request, createCompanySchema);
    const company = await service.createCompany(current.user.id, input);
    await recordEvent({
      eventType: "COMPANY_FEATURE_USED",
      userId: current.user.id,
      companyId: company.id,
      properties: { operation: "COMPANY_CREATED" },
    });
    return apiSuccess({ company: serializeBigInts(company) }, 201);
  });

  const getCompany = (id: string) => withApiErrors(async (request) => {
    const companyId = validateId(id);
    await requireCompanyRole(companyId, companyReaders, request, auth);
    return apiSuccess({ company: serializeBigInts(await service.getCompany(companyId)) });
  });

  const updateCompany = (id: string) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    const companyId = validateId(id);
    await requireCompanyRole(companyId, [CompanyRole.COMPANY_ADMIN], request, auth);
    const input = await parseJsonBody(request, updateCompanySchema);
    return apiSuccess({ company: serializeBigInts(await service.updateCompany(companyId, input)) });
  });

  const listEmployees = (id: string) => withApiErrors(async (request) => {
    const companyId = validateId(id);
    await requireCompanyRole(companyId, companyReaders, request, auth);
    return apiSuccess({ employees: serializeBigInts(await service.listEmployees(companyId)) });
  });

  const addEmployee = (id: string) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    const companyId = validateId(id);
    await requireCompanyRole(companyId, [CompanyRole.COMPANY_ADMIN], request, auth);
    const input = await parseJsonBody(request, addEmployeeSchema);
    return apiSuccess({ employee: serializeBigInts(await service.addEmployee(companyId, input)) }, 201);
  });

  const updateEmployee = (id: string, employeeId: string) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    const companyId = validateId(id);
    await requireCompanyRole(companyId, [CompanyRole.COMPANY_ADMIN], request, auth);
    const input = await parseJsonBody(request, updateEmployeeSchema);
    const employee = await service.updateEmployee(companyId, validateId(employeeId), input);
    return apiSuccess({ employee: serializeBigInts(employee) });
  });

  const removeEmployee = (id: string, employeeId: string) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    const companyId = validateId(id);
    await requireCompanyRole(companyId, [CompanyRole.COMPANY_ADMIN], request, auth);
    const employee = await service.removeEmployee(companyId, validateId(employeeId));
    return apiSuccess({ employee: serializeBigInts(employee) });
  });

  const createInvitation = (id: string) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    const companyId = validateId(id);
    const current = await requireCompanyRole(companyId, [CompanyRole.COMPANY_ADMIN], request, auth);
    const input = await parseJsonBody(request, inviteEmployeeSchema);
    const invitation = await service.createInvitation(companyId, current.user.id, input);
    return apiSuccess({
      employee: serializeBigInts(invitation.employee),
      invitation: {
        token: invitation.token,
        acceptEndpoint: `/api/invitations/${invitation.token}/accept`,
        expiresInSeconds: invitation.expiresInSeconds,
        emailDelivery: false,
      },
    }, 201);
  });

  const acceptInvitation = (token: string) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    const current = await requireAuth(request, auth);
    const parsedToken = acceptInvitationTokenSchema.safeParse(token);
    if (!parsedToken.success) {
      throw new ApiError(400, "INVALID_INVITATION_TOKEN", "Некорректный токен приглашения.");
    }
    const validToken = parsedToken.data;
    const employee = await service.acceptInvitation(current.user.id, current.user.email, validToken);
    return apiSuccess({ employee: serializeBigInts(employee) });
  });

  const listCompanyTariffs = withApiErrors(async (request) => {
    await requireAuth(request, auth);
    return apiSuccess({ tariffs: serializeBigInts(await service.listCompanyTariffs()) });
  });

  const listAdminCompanyTariffs = withApiErrors(async (request) => {
    await requireAdmin(request, auth);
    return apiSuccess({ tariffs: serializeBigInts(await service.listAdminCompanyTariffs()) });
  });

  const createCompanyTariff = withApiErrors(async (request) => {
    assertSameOrigin(request);
    await requireAdmin(request, auth);
    const input = await parseJsonBody(request, createCompanyTariffSchema);
    return apiSuccess({ tariff: serializeBigInts(await service.createCompanyTariff(input)) }, 201);
  });

  const updateCompanyTariff = (id: string) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    await requireAdmin(request, auth);
    const input = await parseJsonBody(request, updateCompanyTariffSchema);
    const tariff = await service.updateCompanyTariff(validateId(id), input);
    return apiSuccess({ tariff: serializeBigInts(tariff) });
  });

  const getSubscription = (id: string) => withApiErrors(async (request) => {
    const companyId = validateId(id);
    await requireCompanyRole(companyId, companyReaders, request, auth);
    const [subscription, history] = await Promise.all([
      service.getSubscription(companyId),
      service.getSubscriptionHistory(companyId),
    ]);
    return apiSuccess({
      subscription: serializeBigInts(subscription),
      history: serializeBigInts(history),
    });
  });

  const createSubscription = (id: string) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    const companyId = validateId(id);
    const current = await requireCompanyRole(companyId, [CompanyRole.COMPANY_ADMIN], request, auth);
    const input = await parseJsonBody(request, createCompanySubscriptionSchema);
    const subscription = await service.createSubscription(companyId, input);
    await recordEvent({
      eventType: "COMPANY_FEATURE_USED",
      userId: current.user.id,
      companyId,
      properties: { operation: "SUBSCRIPTION_CREATED" },
    });
    return apiSuccess({ subscription: serializeBigInts(subscription), demoOnly: true }, 201);
  });

  const updateSubscription = (id: string) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    const companyId = validateId(id);
    await requireCompanyRole(companyId, [CompanyRole.COMPANY_ADMIN], request, auth);
    const input = await parseJsonBody(request, updateCompanySubscriptionSchema);
    const subscription = await service.updateSubscription(companyId, input);
    return apiSuccess({ subscription: serializeBigInts(subscription), demoOnly: true });
  });

  const getLimits = (id: string) => withApiErrors(async (request) => {
    const companyId = validateId(id);
    await requireCompanyRole(companyId, companyReaders, request, auth);
    return apiSuccess({ limits: serializeBigInts(await service.getLimits(companyId)) });
  });

  const getUsage = (id: string) => withApiErrors(async (request) => {
    const companyId = validateId(id);
    await requireCompanyRole(companyId, companyReaders, request, auth);
    const range = queryRange(request);
    return apiSuccess({
      usage: serializeBigInts(await service.getUsage(companyId, range.from, range.to)),
    });
  });

  const recordUsage = (id: string) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    const companyId = validateId(id);
    const current = await requireCompanyRole(companyId, companyReaders, request, auth);
    const input = await parseJsonBody(request, recordUsageSchema);
    const shipment = await service.recordUsage(companyId, current.user.id, input);
    await recordEvent({
      eventType: "COMPANY_FEATURE_USED",
      userId: current.user.id,
      companyId,
      properties: { operation: "USAGE_RECORDED", usageType: input.type },
    });
    return apiSuccess({ shipment: serializeBigInts(shipment) }, 201);
  });

  const listInvoices = (id: string) => withApiErrors(async (request) => {
    const companyId = validateId(id);
    await requireCompanyRole(companyId, [CompanyRole.COMPANY_ADMIN], request, auth);
    return apiSuccess({ invoices: serializeBigInts(await service.listInvoices(companyId)) });
  });

  const createInvoice = (id: string) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    const companyId = validateId(id);
    const current = await requireCompanyRole(companyId, [CompanyRole.COMPANY_ADMIN], request, auth);
    const input = await parseJsonBody(request, createInvoiceSchema);
    const invoice = await service.createInvoice(companyId, input);
    await recordEvent({
      eventType: "COMPANY_FEATURE_USED",
      userId: current.user.id,
      companyId,
      properties: { operation: "INVOICE_CREATED" },
    });
    return apiSuccess({ invoice: serializeBigInts(invoice) }, 201);
  });

  const getInvoice = (id: string, invoiceId: string) => withApiErrors(async (request) => {
    const companyId = validateId(id);
    await requireCompanyRole(companyId, [CompanyRole.COMPANY_ADMIN], request, auth);
    const invoice = await service.getInvoice(companyId, validateId(invoiceId));
    return apiSuccess({ invoice: serializeBigInts(invoice) });
  });

  const payInvoice = (id: string, invoiceId: string) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    const companyId = validateId(id);
    const current = await requireCompanyRole(companyId, [CompanyRole.COMPANY_ADMIN], request, auth);
    const input = await parseJsonBody(request, demoInvoicePaymentSchema);
    const result = await service.payInvoice(companyId, validateId(invoiceId), current.user.id, input);
    return apiSuccess({
      invoice: serializeBigInts(result.invoice),
      payment: serializeBigInts(result.payment),
      demoOnly: true,
      realPaymentProcessed: false,
    });
  });

  const getReport = (id: string) => withApiErrors(async (request) => {
    const companyId = validateId(id);
    await requireCompanyRole(companyId, [CompanyRole.COMPANY_ADMIN], request, auth);
    const range = queryRange(request);
    return apiSuccess({ report: serializeBigInts(await service.getReport(companyId, range.from, range.to)) });
  });

  return {
    listCompanies,
    createCompany,
    getCompany,
    updateCompany,
    listEmployees,
    addEmployee,
    updateEmployee,
    removeEmployee,
    createInvitation,
    acceptInvitation,
    listCompanyTariffs,
    listAdminCompanyTariffs,
    createCompanyTariff,
    updateCompanyTariff,
    getSubscription,
    createSubscription,
    updateSubscription,
    getLimits,
    getUsage,
    recordUsage,
    listInvoices,
    createInvoice,
    getInvoice,
    payInvoice,
    getReport,
  };
}

export const companyHandlers = createCompanyHandlers({
  service: companyService,
  auth: authService,
});
