-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "TariffScope" AS ENUM ('PERSONAL', 'COMPANY');

-- CreateEnum
CREATE TYPE "BillingPeriod" AS ENUM ('MONTH', 'YEAR');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('PENDING', 'ACTIVE', 'PAUSED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "DemoPaymentScenario" AS ENUM ('SUCCESS', 'FAILURE');

-- CreateEnum
CREATE TYPE "BonusCategory" AS ENUM ('SHIPMENT_DISCOUNT', 'SERVICE_DISCOUNT', 'PRIORITY_SERVICE', 'ADDITIONAL_SERVICE', 'PARTNER_OFFER', 'SUBSCRIBER_FEATURE');

-- CreateEnum
CREATE TYPE "BonusValueType" AS ENUM ('NONE', 'AMOUNT_KOPECKS', 'PERCENTAGE_BPS');

-- CreateEnum
CREATE TYPE "BonusScope" AS ENUM ('PERSONAL', 'COMPANY', 'BOTH');

-- CreateEnum
CREATE TYPE "BonusActivationStatus" AS ENUM ('ACTIVE', 'REDEEMED', 'EXPIRED', 'REVOKED');

-- CreateEnum
CREATE TYPE "CompanyStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CompanyRole" AS ENUM ('COMPANY_ADMIN', 'EMPLOYEE');

-- CreateEnum
CREATE TYPE "CompanyEmployeeStatus" AS ENUM ('INVITED', 'ACTIVE', 'SUSPENDED', 'REMOVED');

-- CreateEnum
CREATE TYPE "CompanyLimitMetric" AS ENUM ('SHIPMENTS', 'PARCELS', 'ADDITIONAL_SERVICES', 'EMPLOYEES');

-- CreateEnum
CREATE TYPE "LimitPolicy" AS ENUM ('HARD', 'WARN');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'PAID_DEMO', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ShipmentType" AS ENUM ('SHIPMENT', 'PARCEL', 'ADDITIONAL_SERVICE');

-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('NEW', 'IN_PROGRESS', 'CONTACTED', 'CLOSED');

-- CreateEnum
CREATE TYPE "ConsentPurpose" AS ENUM ('ACCOUNT', 'LEAD_CONTACT', 'ANALYTICS');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "fullName" VARCHAR(160) NOT NULL,
    "phone" VARCHAR(32),
    "passwordHash" VARCHAR(255) NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "deletedAt" TIMESTAMPTZ(6),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" VARCHAR(128) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "revokedAt" TIMESTAMPTZ(6),
    "userAgent" VARCHAR(512),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tariffs" (
    "id" UUID NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT NOT NULL,
    "scope" "TariffScope" NOT NULL,
    "priceKopecks" BIGINT,
    "currency" CHAR(3) NOT NULL DEFAULT 'RUB',
    "billingPeriod" "BillingPeriod" NOT NULL DEFAULT 'MONTH',
    "active" BOOLEAN NOT NULL DEFAULT false,
    "demoOnly" BOOLEAN NOT NULL DEFAULT true,
    "startsAt" TIMESTAMPTZ(6),
    "endsAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tariffs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tariffId" UUID NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'PENDING',
    "priceKopecks" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'RUB',
    "startedAt" TIMESTAMPTZ(6),
    "currentPeriodStart" TIMESTAMPTZ(6),
    "currentPeriodEnd" TIMESTAMPTZ(6),
    "cancelledAt" TIMESTAMPTZ(6),
    "demoOnly" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "userId" UUID,
    "companyId" UUID,
    "subscriptionId" UUID,
    "companySubscriptionId" UUID,
    "invoiceId" UUID,
    "amountKopecks" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'RUB',
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "demoScenario" "DemoPaymentScenario" NOT NULL,
    "demoOnly" BOOLEAN NOT NULL DEFAULT true,
    "idempotencyKey" VARCHAR(160) NOT NULL,
    "completedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bonuses" (
    "id" UUID NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT NOT NULL,
    "category" "BonusCategory" NOT NULL,
    "scope" "BonusScope" NOT NULL DEFAULT 'BOTH',
    "valueType" "BonusValueType" NOT NULL DEFAULT 'NONE',
    "valueKopecks" BIGINT,
    "valueBasisPoints" INTEGER,
    "terms" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "demoOnly" BOOLEAN NOT NULL DEFAULT true,
    "startsAt" TIMESTAMPTZ(6),
    "endsAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "bonuses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bonus_activations" (
    "id" UUID NOT NULL,
    "bonusId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "companyId" UUID,
    "companyEmployeeId" UUID,
    "subscriptionId" UUID,
    "status" "BonusActivationStatus" NOT NULL DEFAULT 'ACTIVE',
    "activatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "bonus_activations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "companies" (
    "id" UUID NOT NULL,
    "legalName" VARCHAR(240) NOT NULL,
    "inn" VARCHAR(12),
    "kpp" VARCHAR(9),
    "legalAddress" VARCHAR(500),
    "status" "CompanyStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdByUserId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_employees" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "userId" UUID,
    "email" VARCHAR(320) NOT NULL,
    "role" "CompanyRole" NOT NULL DEFAULT 'EMPLOYEE',
    "status" "CompanyEmployeeStatus" NOT NULL DEFAULT 'INVITED',
    "joinedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "company_employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_subscriptions" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "tariffId" UUID NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'PENDING',
    "priceKopecks" BIGINT,
    "currency" CHAR(3) NOT NULL DEFAULT 'RUB',
    "seatCount" INTEGER,
    "startedAt" TIMESTAMPTZ(6),
    "currentPeriodStart" TIMESTAMPTZ(6),
    "currentPeriodEnd" TIMESTAMPTZ(6),
    "cancelledAt" TIMESTAMPTZ(6),
    "demoOnly" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "company_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_limits" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "companySubscriptionId" UUID NOT NULL,
    "metric" "CompanyLimitMetric" NOT NULL,
    "policy" "LimitPolicy" NOT NULL DEFAULT 'HARD',
    "maxUnits" BIGINT,
    "usedUnits" BIGINT NOT NULL DEFAULT 0,
    "periodStart" TIMESTAMPTZ(6) NOT NULL,
    "periodEnd" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "company_limits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL,
    "number" VARCHAR(80) NOT NULL,
    "companyId" UUID NOT NULL,
    "companySubscriptionId" UUID NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "amountKopecks" BIGINT,
    "currency" CHAR(3) NOT NULL DEFAULT 'RUB',
    "description" TEXT NOT NULL,
    "periodStart" TIMESTAMPTZ(6) NOT NULL,
    "periodEnd" TIMESTAMPTZ(6) NOT NULL,
    "issuedAt" TIMESTAMPTZ(6),
    "dueAt" TIMESTAMPTZ(6),
    "demoOnly" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipments" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "companySubscriptionId" UUID NOT NULL,
    "companyEmployeeId" UUID NOT NULL,
    "type" "ShipmentType" NOT NULL,
    "units" BIGINT NOT NULL DEFAULT 1,
    "idempotencyKey" VARCHAR(160) NOT NULL,
    "occurredAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "shipments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leads" (
    "id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "contact" VARCHAR(320) NOT NULL,
    "tariffInterest" VARCHAR(160),
    "frequency" INTEGER,
    "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
    "consentVersion" VARCHAR(80) NOT NULL,
    "consentedAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analytics_events" (
    "id" UUID NOT NULL,
    "eventType" VARCHAR(100) NOT NULL,
    "userId" UUID,
    "companyId" UUID,
    "sessionId" UUID,
    "properties" JSONB NOT NULL DEFAULT '{}',
    "occurredAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "analytics_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consents" (
    "id" UUID NOT NULL,
    "userId" UUID,
    "leadId" UUID,
    "purpose" "ConsentPurpose" NOT NULL,
    "policyVersion" VARCHAR(80) NOT NULL,
    "policyHash" VARCHAR(128),
    "acceptedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" TIMESTAMPTZ(6),
    "source" VARCHAR(80) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "consents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_status_createdAt_idx" ON "users"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_tokenHash_key" ON "sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "sessions_userId_expiresAt_idx" ON "sessions"("userId", "expiresAt");

-- CreateIndex
CREATE INDEX "sessions_expiresAt_revokedAt_idx" ON "sessions"("expiresAt", "revokedAt");

-- CreateIndex
CREATE INDEX "tariffs_scope_active_startsAt_endsAt_idx" ON "tariffs"("scope", "active", "startsAt", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "tariffs_code_version_key" ON "tariffs"("code", "version");

-- CreateIndex
CREATE INDEX "subscriptions_userId_status_idx" ON "subscriptions"("userId", "status");

-- CreateIndex
CREATE INDEX "subscriptions_status_currentPeriodEnd_idx" ON "subscriptions"("status", "currentPeriodEnd");

-- CreateIndex
CREATE UNIQUE INDEX "payments_idempotencyKey_key" ON "payments"("idempotencyKey");

-- CreateIndex
CREATE INDEX "payments_userId_createdAt_idx" ON "payments"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "payments_companyId_createdAt_idx" ON "payments"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "payments_status_createdAt_idx" ON "payments"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "bonuses_code_key" ON "bonuses"("code");

-- CreateIndex
CREATE INDEX "bonuses_category_active_startsAt_endsAt_idx" ON "bonuses"("category", "active", "startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "bonus_activations_userId_status_expiresAt_idx" ON "bonus_activations"("userId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "bonus_activations_companyId_status_expiresAt_idx" ON "bonus_activations"("companyId", "status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "companies_inn_key" ON "companies"("inn");

-- CreateIndex
CREATE INDEX "companies_status_legalName_idx" ON "companies"("status", "legalName");

-- CreateIndex
CREATE INDEX "company_employees_companyId_status_role_idx" ON "company_employees"("companyId", "status", "role");

-- CreateIndex
CREATE INDEX "company_employees_userId_status_idx" ON "company_employees"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "company_employees_companyId_email_key" ON "company_employees"("companyId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "company_employees_companyId_userId_key" ON "company_employees"("companyId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "company_employees_id_companyId_key" ON "company_employees"("id", "companyId");

-- CreateIndex
CREATE INDEX "company_subscriptions_companyId_status_idx" ON "company_subscriptions"("companyId", "status");

-- CreateIndex
CREATE INDEX "company_subscriptions_status_currentPeriodEnd_idx" ON "company_subscriptions"("status", "currentPeriodEnd");

-- CreateIndex
CREATE UNIQUE INDEX "company_subscriptions_id_companyId_key" ON "company_subscriptions"("id", "companyId");

-- CreateIndex
CREATE INDEX "company_limits_companyId_periodStart_periodEnd_idx" ON "company_limits"("companyId", "periodStart", "periodEnd");

-- CreateIndex
CREATE UNIQUE INDEX "company_limits_companySubscriptionId_metric_periodStart_key" ON "company_limits"("companySubscriptionId", "metric", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_number_key" ON "invoices"("number");

-- CreateIndex
CREATE INDEX "invoices_companyId_periodStart_idx" ON "invoices"("companyId", "periodStart");

-- CreateIndex
CREATE INDEX "invoices_companyId_status_createdAt_idx" ON "invoices"("companyId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "shipments_companyId_occurredAt_idx" ON "shipments"("companyId", "occurredAt");

-- CreateIndex
CREATE INDEX "shipments_companySubscriptionId_type_occurredAt_idx" ON "shipments"("companySubscriptionId", "type", "occurredAt");

-- CreateIndex
CREATE INDEX "shipments_companyEmployeeId_occurredAt_idx" ON "shipments"("companyEmployeeId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "shipments_companyId_idempotencyKey_key" ON "shipments"("companyId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "leads_status_createdAt_idx" ON "leads"("status", "createdAt");

-- CreateIndex
CREATE INDEX "analytics_events_eventType_occurredAt_idx" ON "analytics_events"("eventType", "occurredAt");

-- CreateIndex
CREATE INDEX "analytics_events_userId_occurredAt_idx" ON "analytics_events"("userId", "occurredAt");

-- CreateIndex
CREATE INDEX "analytics_events_companyId_occurredAt_idx" ON "analytics_events"("companyId", "occurredAt");

-- CreateIndex
CREATE INDEX "consents_userId_purpose_acceptedAt_idx" ON "consents"("userId", "purpose", "acceptedAt");

-- CreateIndex
CREATE INDEX "consents_leadId_purpose_acceptedAt_idx" ON "consents"("leadId", "purpose", "acceptedAt");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_tariffId_fkey" FOREIGN KEY ("tariffId") REFERENCES "tariffs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_companySubscriptionId_companyId_fkey" FOREIGN KEY ("companySubscriptionId", "companyId") REFERENCES "company_subscriptions"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bonus_activations" ADD CONSTRAINT "bonus_activations_bonusId_fkey" FOREIGN KEY ("bonusId") REFERENCES "bonuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bonus_activations" ADD CONSTRAINT "bonus_activations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bonus_activations" ADD CONSTRAINT "bonus_activations_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bonus_activations" ADD CONSTRAINT "bonus_activations_companyEmployeeId_companyId_fkey" FOREIGN KEY ("companyEmployeeId", "companyId") REFERENCES "company_employees"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bonus_activations" ADD CONSTRAINT "bonus_activations_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "companies" ADD CONSTRAINT "companies_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_employees" ADD CONSTRAINT "company_employees_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_employees" ADD CONSTRAINT "company_employees_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_subscriptions" ADD CONSTRAINT "company_subscriptions_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_subscriptions" ADD CONSTRAINT "company_subscriptions_tariffId_fkey" FOREIGN KEY ("tariffId") REFERENCES "tariffs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_limits" ADD CONSTRAINT "company_limits_companySubscriptionId_companyId_fkey" FOREIGN KEY ("companySubscriptionId", "companyId") REFERENCES "company_subscriptions"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_companySubscriptionId_companyId_fkey" FOREIGN KEY ("companySubscriptionId", "companyId") REFERENCES "company_subscriptions"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_companySubscriptionId_companyId_fkey" FOREIGN KEY ("companySubscriptionId", "companyId") REFERENCES "company_subscriptions"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_companyEmployeeId_companyId_fkey" FOREIGN KEY ("companyEmployeeId", "companyId") REFERENCES "company_employees"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analytics_events" ADD CONSTRAINT "analytics_events_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analytics_events" ADD CONSTRAINT "analytics_events_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analytics_events" ADD CONSTRAINT "analytics_events_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consents" ADD CONSTRAINT "consents_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consents" ADD CONSTRAINT "consents_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- PostgreSQL constraints that Prisma Schema cannot currently express.
CREATE UNIQUE INDEX "subscriptions_one_open_per_user_idx"
    ON "subscriptions"("userId")
    WHERE "status" IN ('PENDING', 'ACTIVE', 'PAUSED');

CREATE UNIQUE INDEX "company_subscriptions_one_open_per_company_idx"
    ON "company_subscriptions"("companyId")
    WHERE "status" IN ('PENDING', 'ACTIVE', 'PAUSED');

CREATE UNIQUE INDEX "bonus_activations_personal_once_idx"
    ON "bonus_activations"("bonusId", "userId")
    WHERE "companyId" IS NULL;

CREATE UNIQUE INDEX "bonus_activations_company_once_idx"
    ON "bonus_activations"("bonusId", "userId", "companyId")
    WHERE "companyId" IS NOT NULL;

CREATE UNIQUE INDEX "company_employees_id_companyId_userId_key"
    ON "company_employees"("id", "companyId", "userId");

ALTER TABLE "bonus_activations"
    ADD CONSTRAINT "bonus_activations_employee_user_membership_fkey"
    FOREIGN KEY ("companyEmployeeId", "companyId", "userId")
    REFERENCES "company_employees"("id", "companyId", "userId")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "users"
    ADD CONSTRAINT "users_email_normalized_check"
    CHECK ("email" = lower("email"));

ALTER TABLE "company_employees"
    ADD CONSTRAINT "company_employees_email_normalized_check"
    CHECK ("email" = lower("email"));

ALTER TABLE "tariffs"
    ADD CONSTRAINT "tariffs_price_nonnegative_check"
        CHECK ("priceKopecks" IS NULL OR "priceKopecks" >= 0),
    ADD CONSTRAINT "tariffs_version_positive_check"
        CHECK ("version" > 0),
    ADD CONSTRAINT "tariffs_active_priced_check"
        CHECK (NOT "active" OR "priceKopecks" IS NOT NULL),
    ADD CONSTRAINT "tariffs_valid_dates_check"
        CHECK ("startsAt" IS NULL OR "endsAt" IS NULL OR "endsAt" > "startsAt");

ALTER TABLE "subscriptions"
    ADD CONSTRAINT "subscriptions_price_nonnegative_check"
        CHECK ("priceKopecks" >= 0),
    ADD CONSTRAINT "subscriptions_valid_period_check"
        CHECK ("currentPeriodStart" IS NULL OR "currentPeriodEnd" IS NULL OR "currentPeriodEnd" > "currentPeriodStart");

ALTER TABLE "payments"
    ADD CONSTRAINT "payments_amount_nonnegative_check"
        CHECK ("amountKopecks" >= 0),
    ADD CONSTRAINT "payments_single_target_check"
        CHECK (num_nonnulls("subscriptionId", "companySubscriptionId", "invoiceId") = 1),
    ADD CONSTRAINT "payments_demo_only_check"
        CHECK ("demoOnly");

ALTER TABLE "bonuses"
    ADD CONSTRAINT "bonuses_value_nonnegative_check"
        CHECK ("valueKopecks" IS NULL OR "valueKopecks" >= 0),
    ADD CONSTRAINT "bonuses_value_basis_points_check"
        CHECK ("valueBasisPoints" IS NULL OR "valueBasisPoints" BETWEEN 1 AND 10000),
    ADD CONSTRAINT "bonuses_value_type_check"
        CHECK (
            ("valueType" = 'NONE' AND "valueKopecks" IS NULL AND "valueBasisPoints" IS NULL)
            OR ("valueType" = 'AMOUNT_KOPECKS' AND "valueKopecks" IS NOT NULL AND "valueBasisPoints" IS NULL)
            OR ("valueType" = 'PERCENTAGE_BPS' AND "valueBasisPoints" IS NOT NULL AND "valueKopecks" IS NULL)
        ),
    ADD CONSTRAINT "bonuses_valid_dates_check"
        CHECK ("startsAt" IS NULL OR "endsAt" IS NULL OR "endsAt" > "startsAt");

ALTER TABLE "bonus_activations"
    ADD CONSTRAINT "bonus_activations_company_membership_pair_check"
        CHECK (("companyId" IS NULL) = ("companyEmployeeId" IS NULL));

ALTER TABLE "company_subscriptions"
    ADD CONSTRAINT "company_subscriptions_price_nonnegative_check"
        CHECK ("priceKopecks" IS NULL OR "priceKopecks" >= 0),
    ADD CONSTRAINT "company_subscriptions_seat_count_check"
        CHECK ("seatCount" IS NULL OR "seatCount" > 0),
    ADD CONSTRAINT "company_subscriptions_valid_period_check"
        CHECK ("currentPeriodStart" IS NULL OR "currentPeriodEnd" IS NULL OR "currentPeriodEnd" > "currentPeriodStart");

ALTER TABLE "company_limits"
    ADD CONSTRAINT "company_limits_nonnegative_check"
        CHECK (("maxUnits" IS NULL OR "maxUnits" >= 0) AND "usedUnits" >= 0),
    ADD CONSTRAINT "company_limits_valid_period_check"
        CHECK ("periodEnd" > "periodStart");

ALTER TABLE "invoices"
    ADD CONSTRAINT "invoices_amount_nonnegative_check"
        CHECK ("amountKopecks" IS NULL OR "amountKopecks" >= 0),
    ADD CONSTRAINT "invoices_valid_period_check"
        CHECK ("periodEnd" > "periodStart"),
    ADD CONSTRAINT "invoices_issued_amount_required_check"
        CHECK ("status" NOT IN ('ISSUED', 'PAID_DEMO') OR "amountKopecks" IS NOT NULL);

ALTER TABLE "shipments"
    ADD CONSTRAINT "shipments_units_positive_check"
        CHECK ("units" > 0);

ALTER TABLE "leads"
    ADD CONSTRAINT "leads_frequency_nonnegative_check"
        CHECK ("frequency" IS NULL OR "frequency" >= 0);

ALTER TABLE "consents"
    ADD CONSTRAINT "consents_single_subject_check"
        CHECK (num_nonnulls("userId", "leadId") = 1),
    ADD CONSTRAINT "consents_purpose_subject_check"
        CHECK (
            ("purpose" = 'LEAD_CONTACT' AND "leadId" IS NOT NULL)
            OR ("purpose" <> 'LEAD_CONTACT' AND "userId" IS NOT NULL)
        );
