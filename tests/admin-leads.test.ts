import assert from "node:assert/strict";
import { test } from "node:test";
import { LeadStatus, UserRole, UserStatus } from "../generated/prisma/client";
import { ProcessLocalRateLimiter } from "../lib/server/auth/rate-limit";
import { createAdminHandlers, type AdminHandlerDependencies } from "../lib/server/modules/admin/handlers";
import { createLeadHandlers } from "../lib/server/modules/leads/handlers";
import { LeadService } from "../lib/server/modules/leads/service";
import type { LeadRepository } from "../lib/server/modules/leads/repository";
import type { AuthContext, AuthOperations, PublicUser } from "../lib/server/modules/users/types";

const now = new Date("2026-11-28T16:00:00.000Z");
const token = "z".repeat(43);
const userId = "11000000-0000-4000-8000-000000000001";

function authWithRole(role: UserRole): AuthOperations {
  const user: PublicUser = {
    id: userId,
    email: "admin@example.invalid",
    fullName: "Demo Admin",
    firstName: "Demo",
    lastName: "Admin",
    role,
    status: UserStatus.ACTIVE,
    createdAt: now,
  };
  const context: AuthContext = { user, sessionId: "test-session" };
  return {
    register: async () => { throw new Error("Unexpected register call."); },
    login: async () => { throw new Error("Unexpected login call."); },
    authenticateToken: async (value) => value === token ? context : null,
    logout: async () => {},
    logoutAll: async () => {},
    changePassword: async () => { throw new Error("Unexpected password change."); },
    updateProfile: async () => { throw new Error("Unexpected profile update."); },
    findCompanyMembership: async () => null,
  };
}

function request(path: string, method: string, body?: unknown, cookie = false): Request {
  return new Request(`http://localhost${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(method === "GET" ? {} : { Origin: "http://localhost" }),
      ...(cookie ? { Cookie: `postcode_session=${token}` } : {}),
      ...(method === "POST" ? { "x-forwarded-for": "192.0.2.10" } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

test("lead submission records explicit consent and returns no contact details", async () => {
  let createdContact = "";
  let usedConsentVersion = "";
  const repository: LeadRepository = {
    create: async (input, consentVersion) => {
      createdContact = input.contact;
      usedConsentVersion = consentVersion;
      return { id: "lead-id", status: "NEW", createdAt: now };
    },
    list: async () => ({ leads: [], total: 0 }),
    updateStatus: async () => null,
  };
  const handlers = createLeadHandlers({
    auth: authWithRole(UserRole.USER),
    service: new LeadService(repository, () => now),
    limiter: new ProcessLocalRateLimiter(),
    getConsentPolicyVersion: () => "lead-v1",
  });

  const response = await handlers.createLead(request("/api/leads", "POST", {
    name: "Test User",
    contact: "PERSON@EXAMPLE.INVALID",
    source: "premium-page",
    consentAccepted: true,
  }));
  const body = await response.json() as { data: { lead: Record<string, unknown> } };
  assert.equal(response.status, 201);
  assert.equal(createdContact, "person@example.invalid");
  assert.equal(usedConsentVersion, "lead-v1");
  assert.equal("contact" in body.data.lead, false);
});

test("lead creation requires explicit consent and configured consent policy", async () => {
  let created = false;
  const repository: LeadRepository = {
    create: async () => {
      created = true;
      return { id: "lead-id", status: "NEW", createdAt: now };
    },
    list: async () => ({ leads: [], total: 0 }),
    updateStatus: async () => null,
  };
  const handlers = createLeadHandlers({
    auth: authWithRole(UserRole.USER),
    service: new LeadService(repository, () => now),
    limiter: new ProcessLocalRateLimiter(),
    getConsentPolicyVersion: () => undefined,
  });

  const base = { name: "Test User", contact: "person@example.invalid", source: "premium-page" };
  const consentRejected = await handlers.createLead(request("/api/leads", "POST", {
    ...base,
    consentAccepted: false,
  }));
  assert.equal(consentRejected.status, 400);
  assert.equal(created, false);

  const missingPolicy = await handlers.createLead(request("/api/leads", "POST", {
    ...base,
    consentAccepted: true,
  }));
  assert.equal(missingPolicy.status, 503);
  assert.equal(created, false);
});

test("lead rate limit rejects repeated requests from the same client", async () => {
  let created = 0;
  const repository: LeadRepository = {
    create: async () => {
      created += 1;
      return { id: `lead-${created}`, status: "NEW", createdAt: now };
    },
    list: async () => ({ leads: [], total: 0 }),
    updateStatus: async () => null,
  };
  const handlers = createLeadHandlers({
    auth: authWithRole(UserRole.USER),
    service: new LeadService(repository, () => now),
    limiter: new ProcessLocalRateLimiter(),
    getConsentPolicyVersion: () => "lead-v1",
  });

  for (let index = 0; index < 5; index += 1) {
    const response = await handlers.createLead(request("/api/leads", "POST", {
      name: "Test User",
      contact: `user${index}@example.invalid`,
      consentAccepted: true,
    }));
    assert.equal(response.status, 201);
  }
  const blocked = await handlers.createLead(request("/api/leads", "POST", {
    name: "Test User",
    contact: "sixth@example.invalid",
    consentAccepted: true,
  }));
  assert.equal(blocked.status, 429);
  assert.equal(created, 5);
});

test("administrators can update lead status and receive the persisted record", async () => {
  const updatedAt = new Date(now.getTime() + 1000);
  const leadId = "61000000-0000-4000-8000-000000000001";
  const repository: LeadRepository = {
    create: async () => ({ id: leadId, status: LeadStatus.NEW, createdAt: now }),
    list: async () => ({ leads: [], total: 0 }),
    updateStatus: async (_id, status) => ({
      id: leadId,
      name: "Test User",
      contact: "person@example.invalid",
      source: "premium-page",
      tariffInterest: null,
      frequency: null,
      status,
      consentVersion: "lead-v1",
      consentedAt: now,
      createdAt: now,
      updatedAt,
    }),
  };
  const handlers = createLeadHandlers({
    auth: authWithRole(UserRole.ADMIN),
    service: new LeadService(repository, () => now),
    limiter: new ProcessLocalRateLimiter(),
    getConsentPolicyVersion: () => "lead-v1",
  });
  const response = await handlers.updateLead(leadId)(
    request(`/api/admin/leads/${leadId}`, "PATCH", { status: LeadStatus.CONTACTED }, true),
  );
  const payload = await response.json() as { data: { lead: { status: string } } };
  assert.equal(response.status, 200);
  assert.equal(payload.data.lead.status, LeadStatus.CONTACTED);
});

test("admin APIs deny ordinary users before querying data", async () => {
  let called = false;
  const service: AdminHandlerDependencies["service"] = {
    listUsers: async () => {
      called = true;
      return { items: [], pagination: { page: 1, pageSize: 25, total: 0, totalPages: 0 } };
    },
    getUser: async () => { throw new Error("Unexpected admin query."); },
    listCompanies: async () => { throw new Error("Unexpected admin query."); },
    getCompany: async () => { throw new Error("Unexpected admin query."); },
    listSubscriptions: async () => { throw new Error("Unexpected admin query."); },
    listPayments: async () => { throw new Error("Unexpected admin query."); },
    listInvoices: async () => { throw new Error("Unexpected admin query."); },
    overview: async () => { throw new Error("Unexpected admin query."); },
    finance: async () => { throw new Error("Unexpected admin query."); },
    subscriptionsAnalytics: async () => { throw new Error("Unexpected admin query."); },
    companiesAnalytics: async () => { throw new Error("Unexpected admin query."); },
    dashboard: async () => { throw new Error("Unexpected admin query."); },
  };
  const handlers = createAdminHandlers({ auth: authWithRole(UserRole.USER), service });
  const response = await handlers.listUsers(request("/api/admin/users", "GET", undefined, true));

  assert.equal(response.status, 403);
  assert.equal(called, false);
});

test("admin list query validates and forwards pagination, filtering and sorting", async () => {
  let received: { page: number; pageSize: number; q?: string; sortBy: string; direction: string } | null = null;
  const empty = async () => { throw new Error("Unexpected admin query."); };
  const service: AdminHandlerDependencies["service"] = {
    listUsers: async (query) => {
      received = query;
      return { items: [], pagination: { page: query.page, pageSize: query.pageSize, total: 0, totalPages: 0 } };
    },
    getUser: empty,
    listCompanies: empty,
    getCompany: empty,
    listSubscriptions: empty,
    listPayments: empty,
    listInvoices: empty,
    overview: empty,
    finance: empty,
    subscriptionsAnalytics: empty,
    companiesAnalytics: empty,
    dashboard: empty,
  };
  const handlers = createAdminHandlers({ auth: authWithRole(UserRole.ADMIN), service });
  const response = await handlers.listUsers(request(
    "/api/admin/users?page=2&pageSize=10&q=alice&sortBy=email&direction=asc",
    "GET",
    undefined,
    true,
  ));
  assert.equal(response.status, 200);
  assert.deepEqual(received, {
    q: "alice",
    page: 2,
    pageSize: 10,
    direction: "asc",
    sortBy: "email",
  });

  const invalid = await handlers.listUsers(request("/api/admin/users?pageSize=500", "GET", undefined, true));
  assert.equal(invalid.status, 400);
});
