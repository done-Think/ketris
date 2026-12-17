-- AlterEnum
ALTER TYPE "ChargeAuditAction" ADD VALUE 'LATE_FEES_WAIVED';

-- AlterTable
ALTER TABLE "charges" ADD COLUMN     "interestWaived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lateFeeWaived" BOOLEAN NOT NULL DEFAULT false;
