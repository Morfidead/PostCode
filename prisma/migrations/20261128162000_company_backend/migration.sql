ALTER TABLE "companies"
    ADD COLUMN "contactEmail" VARCHAR(320),
    ADD COLUMN "contactPhone" VARCHAR(32);

ALTER TABLE "company_employees"
    ALTER COLUMN "role" SET DEFAULT 'COMPANY_EMPLOYEE',
    ADD COLUMN "invitationTokenHash" VARCHAR(64),
    ADD COLUMN "invitationExpiresAt" TIMESTAMPTZ(6),
    ADD COLUMN "invitedByUserId" UUID;

CREATE UNIQUE INDEX "company_employees_invitationTokenHash_key"
    ON "company_employees"("invitationTokenHash");
CREATE INDEX "company_employees_invitationExpiresAt_idx"
    ON "company_employees"("invitationExpiresAt");

ALTER TABLE "company_employees"
    ADD CONSTRAINT "company_employees_invitedByUserId_fkey"
    FOREIGN KEY ("invitedByUserId") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "tariff_limits" (
    "id" UUID NOT NULL,
    "tariffId" UUID NOT NULL,
    "metric" "CompanyLimitMetric" NOT NULL,
    "policy" "LimitPolicy" NOT NULL DEFAULT 'HARD',
    "maxUnits" BIGINT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "tariff_limits_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "tariff_limits_maxUnits_check" CHECK ("maxUnits" IS NULL OR "maxUnits" >= 0)
);

CREATE UNIQUE INDEX "tariff_limits_tariffId_metric_key"
    ON "tariff_limits"("tariffId", "metric");
CREATE INDEX "tariff_limits_tariffId_idx"
    ON "tariff_limits"("tariffId");

ALTER TABLE "tariff_limits"
    ADD CONSTRAINT "tariff_limits_tariffId_fkey"
    FOREIGN KEY ("tariffId") REFERENCES "tariffs"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "invoice_lines" (
    "id" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "quantity" BIGINT NOT NULL DEFAULT 1,
    "unitPriceKopecks" BIGINT NOT NULL,
    "amountKopecks" BIGINT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "invoice_lines_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "invoice_lines_values_check"
        CHECK ("quantity" > 0 AND "unitPriceKopecks" >= 0 AND "amountKopecks" >= 0),
    CONSTRAINT "invoice_lines_amount_check"
        CHECK ("amountKopecks" = "quantity" * "unitPriceKopecks")
);

CREATE INDEX "invoice_lines_invoiceId_idx"
    ON "invoice_lines"("invoiceId");

ALTER TABLE "invoice_lines"
    ADD CONSTRAINT "invoice_lines_invoiceId_fkey"
    FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "invoices"
    DROP CONSTRAINT "invoices_issued_amount_required_check";
ALTER TABLE "invoices"
    ADD CONSTRAINT "invoices_issued_amount_required_check"
    CHECK ("status" NOT IN ('ISSUED', 'PAID', 'OVERDUE', 'PAID_DEMO') OR "amountKopecks" IS NOT NULL);

CREATE UNIQUE INDEX "invoices_companySubscriptionId_periodStart_key"
    ON "invoices"("companySubscriptionId", "periodStart");

ALTER TABLE "payments"
    DROP CONSTRAINT "payments_single_target_check";
ALTER TABLE "payments"
    ADD CONSTRAINT "payments_single_target_check"
    CHECK (
        num_nonnulls("subscriptionId", "companySubscriptionId") = 1
        AND ("invoiceId" IS NULL OR "companySubscriptionId" IS NOT NULL)
    );

CREATE UNIQUE INDEX "payments_invoiceId_key"
    ON "payments"("invoiceId")
    WHERE "invoiceId" IS NOT NULL;
