import assert from "node:assert/strict";
import { test } from "node:test";
import {
  calculateActivityMetrics,
} from "../lib/server/modules/analytics/metrics";
import {
  buildRevenueForecast,
  calculateArpuKopecks,
  calculateChurnRate,
  calculateConversionRate,
  calculateMonthlyRecurringKopecks,
} from "../lib/finance";
import { ProcessLocalRateLimiter } from "../lib/server/auth/rate-limit";
import { createAnalyticsEventHandler, type AnalyticsEventInput } from "../lib/server/modules/analytics/events";
import type { AuthOperations } from "../lib/server/modules/users/types";

const now = new Date("2026-11-28T16:00:00.000Z");

test("DAU and MAU count distinct authenticated users in UTC windows", () => {
  const result = calculateActivityMetrics([
    { userId: "user-a", occurredAt: new Date("2026-11-28T01:00:00.000Z") },
    { userId: "user-a", occurredAt: new Date("2026-11-28T12:00:00.000Z") },
    { userId: "user-b", occurredAt: new Date("2026-11-01T10:00:00.000Z") },
    { userId: "user-c", occurredAt: new Date("2026-10-29T10:00:00.000Z") },
    { userId: null, occurredAt: new Date("2026-11-28T10:00:00.000Z") },
  ], now);

  assert.equal(result.dau, 1);
  assert.equal(result.mau, 2);
});

test("MRR is normalized to monthly kopecks and excludes demo subscriptions", () => {
  assert.equal(calculateMonthlyRecurringKopecks([
    { priceKopecks: 2900n, billingPeriod: "MONTH", demoOnly: false },
    { priceKopecks: 12_000n, billingPeriod: "YEAR", demoOnly: false },
    { priceKopecks: 50_000n, billingPeriod: "MONTH", demoOnly: true },
  ]), 3900n);
});

test("conversion, ARPU and churn return null when the denominator is unavailable", () => {
  assert.equal(calculateConversionRate(2, 4), 0.5);
  assert.equal(calculateConversionRate(0, 0), null);
  assert.equal(calculateArpuKopecks(3000n, 2), 1500n);
  assert.equal(calculateArpuKopecks(0n, 0), null);
  assert.equal(calculateChurnRate(2, 10), 0.2);
  assert.equal(calculateChurnRate(0, 0), null);
});

test("revenue forecasts require explicit bounded assumptions", () => {
  assert.deepEqual(buildRevenueForecast(10_000n, 2, 1000), [
    { month: 1, revenueKopecks: 11_000n },
    { month: 2, revenueKopecks: 12_100n },
  ]);
  assert.throws(() => buildRevenueForecast(10_000n, 2, 10_001), RangeError);
});

test("public analytics accepts only allowlisted events and rate-limits repeated site visits", async () => {
  const recorded: AnalyticsEventInput[] = [];
  const auth: AuthOperations = {
    register: async () => { throw new Error("Unexpected register call."); },
    login: async () => { throw new Error("Unexpected login call."); },
    authenticateToken: async () => null,
    logout: async () => {},
    logoutAll: async () => {},
    changePassword: async () => { throw new Error("Unexpected password change."); },
    updateProfile: async () => { throw new Error("Unexpected profile update."); },
    findCompanyMembership: async () => null,
  };
  const handler = createAnalyticsEventHandler({
    auth,
    limiter: new ProcessLocalRateLimiter(),
    recordEvent: async (event) => { recorded.push(event); },
  });
  const createRequest = (body: unknown) => new Request("http://localhost/api/analytics/events", {
    method: "POST",
    headers: {
      Origin: "http://localhost",
      "Content-Type": "application/json",
      "x-forwarded-for": "192.0.2.22",
    },
    body: JSON.stringify(body),
  });

  const accepted = await handler(createRequest({
    eventType: "SITE_VISIT",
    properties: { page: "/premium" },
  }));
  const repeated = await handler(createRequest({ eventType: "SITE_VISIT" }));
  const disallowed = await handler(createRequest({ eventType: "LOGIN", properties: { password: "secret" } }));

  assert.equal(accepted.status, 200);
  assert.equal(repeated.status, 429);
  assert.equal(disallowed.status, 400);
  assert.equal(recorded.length, 1);
  assert.deepEqual(recorded[0].properties, { page: "/premium" });
});
