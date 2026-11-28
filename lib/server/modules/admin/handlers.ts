import { z } from "zod";
import type { ZodType } from "zod";
import { requireAdmin } from "../../auth/authorization";
import { ApiError, apiSuccess, withApiErrors } from "../../http/api";
import { serializeBigInts } from "../../serialize";
import { authService } from "../users/auth-service";
import type { AuthOperations } from "../users/types";
import {
  adminCompaniesQuerySchema,
  adminInvoicesQuerySchema,
  adminPaymentsQuerySchema,
  adminSubscriptionsQuerySchema,
  adminUsersQuerySchema,
  analyticsQuerySchema,
} from "./schemas";
import { AdminService, adminService } from "./service";

export interface AdminHandlerDependencies {
  auth: AuthOperations;
  service: Pick<
    AdminService,
    | "listUsers"
    | "getUser"
    | "listCompanies"
    | "getCompany"
    | "listSubscriptions"
    | "listPayments"
    | "listInvoices"
    | "overview"
    | "finance"
    | "subscriptionsAnalytics"
    | "companiesAnalytics"
    | "dashboard"
  >;
}

function query<T>(request: Request, schema: ZodType<T>): T {
  const parsed = schema.safeParse(Object.fromEntries(new URL(request.url).searchParams.entries()));
  if (!parsed.success) {
    throw new ApiError(400, "VALIDATION_ERROR", "Проверьте параметры запроса.", parsed.error.issues);
  }
  return parsed.data;
}

const uuidSchema = z.string().uuid();

export function createAdminHandlers(dependencies: AdminHandlerDependencies) {
  const { auth, service } = dependencies;
  const admin = (handler: (request: Request) => Promise<Response>) => withApiErrors(async (request) => {
    await requireAdmin(request, auth);
    return handler(request);
  });

  const getUser = (id: string) => admin(async () => {
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) throw new ApiError(400, "INVALID_ID", "Некорректный идентификатор.");
    return apiSuccess({ user: serializeBigInts(await service.getUser(parsedId.data)) });
  });

  const getCompany = (id: string) => admin(async () => {
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) throw new ApiError(400, "INVALID_ID", "Некорректный идентификатор.");
    return apiSuccess({ company: serializeBigInts(await service.getCompany(parsedId.data)) });
  });

  const listUsers = admin(async (request) => apiSuccess(serializeBigInts(
    await service.listUsers(query(request, adminUsersQuerySchema)),
  )));
  const listCompanies = admin(async (request) => apiSuccess(serializeBigInts(
    await service.listCompanies(query(request, adminCompaniesQuerySchema)),
  )));
  const listSubscriptions = admin(async (request) => apiSuccess(serializeBigInts(
    await service.listSubscriptions(query(request, adminSubscriptionsQuerySchema)),
  )));
  const listPayments = admin(async (request) => apiSuccess(serializeBigInts(
    await service.listPayments(query(request, adminPaymentsQuerySchema)),
  )));
  const listInvoices = admin(async (request) => apiSuccess(serializeBigInts(
    await service.listInvoices(query(request, adminInvoicesQuerySchema)),
  )));
  const analytics = admin(async (request) => apiSuccess({
    analytics: serializeBigInts(await service.overview(query(request, analyticsQuerySchema))),
  }));
  const finance = admin(async (request) => apiSuccess({
    finance: serializeBigInts(await service.finance(query(request, analyticsQuerySchema))),
  }));
  const subscriptionsAnalytics = admin(async (request) => apiSuccess({
    subscriptions: serializeBigInts(await service.subscriptionsAnalytics(query(request, analyticsQuerySchema))),
  }));
  const companiesAnalytics = admin(async (request) => apiSuccess({
    companies: serializeBigInts(await service.companiesAnalytics(query(request, analyticsQuerySchema))),
  }));
  const dashboard = admin(async (request) => apiSuccess({
    dashboard: serializeBigInts(await service.dashboard(query(request, analyticsQuerySchema))),
  }));
  const publicOverview = admin(async (request) => apiSuccess({
    overview: serializeBigInts(await service.overview(query(request, analyticsQuerySchema))),
  }));

  return {
    listUsers,
    getUser,
    listCompanies,
    getCompany,
    listSubscriptions,
    listPayments,
    listInvoices,
    analytics,
    finance,
    subscriptionsAnalytics,
    companiesAnalytics,
    dashboard,
    publicOverview,
  };
}

export const adminHandlers = createAdminHandlers({ auth: authService, service: adminService });
