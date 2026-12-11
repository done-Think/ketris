
-- CreateEnum
CREATE TYPE "ContractAmendmentKind" AS ENUM ('RENEWAL', 'AMENDMENT', 'TERMINATION');

-- AlterEnum
ALTER TYPE "NotificationKind" ADD VALUE 'CONTRACT_EXPIRING';

-- AlterTable
ALTER TABLE "contracts" ADD COLUMN     "scheduledExitDate" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "contract_amendments" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "kind" "ContractAmendmentKind" NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "reason" TEXT,
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    "penaltyAmount" DECIMAL(12,2),
    "documentId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_amendments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_expiry_notices" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "endDate" DATE NOT NULL,
    "daysBefore" INTEGER NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_expiry_notices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contract_amendments_tenantId_contractId_idx" ON "contract_amendments"("tenantId", "contractId");

-- CreateIndex
CREATE INDEX "contract_amendments_documentId_idx" ON "contract_amendments"("documentId");

-- CreateIndex
CREATE INDEX "contract_amendments_createdById_idx" ON "contract_amendments"("createdById");

-- CreateIndex
CREATE UNIQUE INDEX "contract_amendments_contractId_version_key" ON "contract_amendments"("contractId", "version");

-- CreateIndex
CREATE INDEX "contract_expiry_notices_tenantId_contractId_idx" ON "contract_expiry_notices"("tenantId", "contractId");

-- CreateIndex
CREATE UNIQUE INDEX "contract_expiry_notices_contractId_endDate_daysBefore_key" ON "contract_expiry_notices"("contractId", "endDate", "daysBefore");

-- AddForeignKey
ALTER TABLE "contract_amendments" ADD CONSTRAINT "contract_amendments_contractId_tenantId_fkey" FOREIGN KEY ("contractId", "tenantId") REFERENCES "contracts"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_amendments" ADD CONSTRAINT "contract_amendments_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "contract_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_amendments" ADD CONSTRAINT "contract_amendments_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_expiry_notices" ADD CONSTRAINT "contract_expiry_notices_contractId_tenantId_fkey" FOREIGN KEY ("contractId", "tenantId") REFERENCES "contracts"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

