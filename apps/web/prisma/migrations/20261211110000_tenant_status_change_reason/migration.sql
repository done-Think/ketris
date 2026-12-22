-- CreateEnum
CREATE TYPE "TenantStatusChangeReason" AS ENUM ('TRIAL_ENDED', 'NONPAYMENT', 'PAYMENT_RECEIVED');

-- AlterTable
ALTER TABLE "tenant_status_changes" ADD COLUMN "reason" "TenantStatusChangeReason";
