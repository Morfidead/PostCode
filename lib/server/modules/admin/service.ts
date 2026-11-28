import { ApiError } from "../../http/api";
import type {
  AdminCompaniesQuery,
  AdminInvoicesQuery,
  AdminPaymentsQuery,
  AdminSubscriptionsQuery,
  AdminUsersQuery,
  AnalyticsQuery,
} from "./schemas";
import { AdminRepository, adminRepository } from "./repository";
import { AdminAnalyticsService, adminAnalyticsService } from "./analytics";

export class AdminService {
  constructor(
    private readonly repository: AdminRepository,
    private readonly analytics: AdminAnalyticsService,
  ) {}

  listUsers(query: AdminUsersQuery) {
    return this.repository.listUsers(query);
  }

  async getUser(id: string) {
    const user = await this.repository.getUser(id);
    if (!user) throw new ApiError(404, "USER_NOT_FOUND", "Пользователь не найден.");
    return user;
  }

  listCompanies(query: AdminCompaniesQuery) {
    return this.repository.listCompanies(query);
  }

  async getCompany(id: string) {
    const company = await this.repository.getCompany(id);
    if (!company) throw new ApiError(404, "COMPANY_NOT_FOUND", "Компания не найдена.");
    return company;
  }

  listSubscriptions(query: AdminSubscriptionsQuery) {
    return this.repository.listSubscriptions(query);
  }

  listPayments(query: AdminPaymentsQuery) {
    return this.repository.listPayments(query);
  }

  listInvoices(query: AdminInvoicesQuery) {
    return this.repository.listInvoices(query);
  }

  overview(query?: AnalyticsQuery) {
    return this.analytics.overview(query);
  }

  finance(query?: AnalyticsQuery) {
    return this.analytics.finance(query);
  }

  subscriptionsAnalytics(query?: AnalyticsQuery) {
    return this.analytics.subscriptions(query);
  }

  companiesAnalytics(query?: AnalyticsQuery) {
    return this.analytics.companies(query);
  }

  async dashboard(query?: AnalyticsQuery) {
    const [analytics, finance, subscriptions, companies] = await Promise.all([
      this.analytics.overview(query),
      this.analytics.finance(query),
      this.analytics.subscriptions(query),
      this.analytics.companies(query),
    ]);
    return { analytics, finance, subscriptions, companies };
  }
}

export const adminService = new AdminService(adminRepository, adminAnalyticsService);
