SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
-- AlterEnum
ALTER TYPE "ReviewCriterion" ADD VALUE 'OVERALL';
ALTER TYPE "ReviewCriterion" ADD VALUE 'MAINTENANCE_SPEED';
ALTER TYPE "ReviewCriterion" ADD VALUE 'BILLING_CLARITY';

-- CreateEnum
CREATE TYPE "ReviewerType" AS ENUM ('VISITOR', 'RENTER', 'LANDLORD');

-- AlterTable
ALTER TABLE "reviews" ADD COLUMN     "contractPeriod" TEXT,
ADD COLUMN     "reviewerType" "ReviewerType";

UPDATE "reviews" SET "reviewerType" = 'VISITOR' WHERE "sourceType" = 'VISIT';

ALTER TABLE "reviews" ADD CONSTRAINT "reviews_reviewer_type_check" CHECK (
  ("sourceType" = 'VISIT' AND ("reviewerType" IS NULL OR "reviewerType" = 'VISITOR'))
  OR ("sourceType" = 'CONTRACT' AND "reviewerType" IN ('RENTER', 'LANDLORD'))
  OR ("sourceType" = 'MAINTENANCE_TICKET' AND "reviewerType" IS NULL)
),
ADD CONSTRAINT "reviews_contract_period_check" CHECK (
  ("sourceType" = 'CONTRACT') <> ("contractPeriod" IS NULL)
  AND ("contractPeriod" IS NULL OR "contractPeriod" ~ '^(S[1-9][0-9]{0,2}|END)$')
);

-- DropIndex
DROP INDEX "reviews_one_per_contract_author_subject";

-- CreateIndex
CREATE UNIQUE INDEX "reviews_one_per_contract_period_author_subject" ON "reviews"("sourceContractId", "contractPeriod", "authorUserId", "subjectType") WHERE ("sourceContractId" IS NOT NULL);

-- CreateTable
CREATE TABLE "contract_review_notices" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_review_notices_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "contract_review_notices_period_check" CHECK ("period" ~ '^(S[1-9][0-9]{0,2}|END)$')
);

-- CreateIndex
CREATE INDEX "contract_review_notices_tenantId_contractId_idx" ON "contract_review_notices"("tenantId", "contractId");

-- CreateIndex
CREATE INDEX "contract_review_notices_userId_idx" ON "contract_review_notices"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "contract_review_notices_contractId_period_userId_key" ON "contract_review_notices"("contractId", "period", "userId");

-- AddForeignKey
ALTER TABLE "contract_review_notices" ADD CONSTRAINT "contract_review_notices_contractId_tenantId_fkey" FOREIGN KEY ("contractId", "tenantId") REFERENCES "contracts"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_review_notices" ADD CONSTRAINT "contract_review_notices_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
