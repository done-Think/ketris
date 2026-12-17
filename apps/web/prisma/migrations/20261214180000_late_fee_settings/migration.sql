-- AlterTable
ALTER TABLE "contracts" ADD COLUMN     "lateFeeRate" DECIMAL(5,2),
ADD COLUMN     "monthlyInterestRate" DECIMAL(5,2),
ADD CONSTRAINT "contracts_late_fee_rate_check" CHECK ("lateFeeRate" IS NULL OR ("lateFeeRate" >= 0 AND "lateFeeRate" <= 20)),
ADD CONSTRAINT "contracts_monthly_interest_rate_check" CHECK ("monthlyInterestRate" IS NULL OR ("monthlyInterestRate" >= 0 AND "monthlyInterestRate" <= 10));

-- CreateTable
CREATE TABLE "agency_late_fee_settings" (
    "tenantId" TEXT NOT NULL,
    "lateFeeRate" DECIMAL(5,2) NOT NULL,
    "monthlyInterestRate" DECIMAL(5,2) NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agency_late_fee_settings_pkey" PRIMARY KEY ("tenantId"),
    CONSTRAINT "agency_late_fee_settings_late_fee_rate_check" CHECK ("lateFeeRate" >= 0 AND "lateFeeRate" <= 20),
    CONSTRAINT "agency_late_fee_settings_monthly_interest_rate_check" CHECK ("monthlyInterestRate" >= 0 AND "monthlyInterestRate" <= 10)
);

-- CreateIndex
CREATE INDEX "agency_late_fee_settings_updatedById_idx" ON "agency_late_fee_settings"("updatedById");

-- AddForeignKey
ALTER TABLE "agency_late_fee_settings" ADD CONSTRAINT "agency_late_fee_settings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agency_late_fee_settings" ADD CONSTRAINT "agency_late_fee_settings_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

