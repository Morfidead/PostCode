ALTER TYPE "BonusCategory" ADD VALUE 'ADDITIONAL_STORAGE';

ALTER TABLE "payments"
ALTER COLUMN "demoScenario" DROP NOT NULL;

CREATE UNIQUE INDEX "payments_one_pending_per_personal_subscription_idx"
ON "payments"("subscriptionId")
WHERE "subscriptionId" IS NOT NULL AND "status" = 'PENDING';
