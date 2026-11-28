ALTER TABLE "leads"
    ADD COLUMN "source" VARCHAR(80) NOT NULL DEFAULT 'web';

ALTER TABLE "subscriptions"
    ADD COLUMN "billingPeriod" "BillingPeriod" NOT NULL DEFAULT 'MONTH';

UPDATE "subscriptions" AS subscription
SET "billingPeriod" = tariff."billingPeriod"
FROM "tariffs" AS tariff
WHERE subscription."tariffId" = tariff."id";

ALTER TABLE "company_subscriptions"
    ADD COLUMN "billingPeriod" "BillingPeriod" NOT NULL DEFAULT 'MONTH';

UPDATE "company_subscriptions" AS subscription
SET "billingPeriod" = tariff."billingPeriod"
FROM "tariffs" AS tariff
WHERE subscription."tariffId" = tariff."id";

CREATE INDEX "payments_status_demoOnly_completedAt_idx"
    ON "payments" ("status", "demoOnly", "completedAt");

CREATE INDEX "analytics_events_occurredAt_userId_idx"
    ON "analytics_events" ("occurredAt", "userId");
