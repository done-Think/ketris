-- AlterTable
ALTER TABLE "charges" ADD COLUMN     "interestAmount" DECIMAL(12,2),
ADD COLUMN     "lateFeeAmount" DECIMAL(12,2),
ADD COLUMN     "paidAmount" DECIMAL(12,2),
ADD COLUMN     "paidInterestRate" DECIMAL(5,2),
ADD COLUMN     "paidLateFeeRate" DECIMAL(5,2),
ADD CONSTRAINT "charges_late_fee_payment_check" CHECK (
  ("paidAmount" IS NULL AND "lateFeeAmount" IS NULL AND "interestAmount" IS NULL
    AND "paidLateFeeRate" IS NULL AND "paidInterestRate" IS NULL)
  OR ("paidAmount" >= 0 AND "lateFeeAmount" >= 0 AND "interestAmount" >= 0
    AND "paidLateFeeRate" >= 0 AND "paidInterestRate" >= 0)
);
