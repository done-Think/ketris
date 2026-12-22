-- CreateEnum
CREATE TYPE "PlatformInvoiceStatus" AS ENUM ('OPEN', 'PAID');

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN "trialEndsAt" TIMESTAMP(3);

UPDATE "tenants" SET "trialEndsAt" = now() + interval '14 days' WHERE "status" = 'TRIAL' AND "trialEndsAt" IS NULL;

-- CreateTable
CREATE TABLE "platform_invoices" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "referenceMonth" DATE NOT NULL,
    "dueDate" DATE NOT NULL,
    "accountType" "TenantAccountType" NOT NULL,
    "usage" INTEGER NOT NULL,
    "includedUnits" INTEGER NOT NULL,
    "extraUnits" INTEGER NOT NULL,
    "basePrice" DECIMAL(12,2) NOT NULL,
    "extraAmount" DECIMAL(12,2) NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "status" "PlatformInvoiceStatus" NOT NULL DEFAULT 'OPEN',
    "paidAt" TIMESTAMP(3),
    "paidById" TEXT,
    "paidByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "platform_invoices_tenantId_referenceMonth_key" ON "platform_invoices"("tenantId", "referenceMonth");

-- CreateIndex
CREATE INDEX "platform_invoices_status_dueDate_idx" ON "platform_invoices"("status", "dueDate");

-- CreateIndex
CREATE INDEX "platform_invoices_paidById_idx" ON "platform_invoices"("paidById");

-- AddForeignKey
ALTER TABLE "platform_invoices" ADD CONSTRAINT "platform_invoices_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_invoices" ADD CONSTRAINT "platform_invoices_paidById_fkey" FOREIGN KEY ("paidById") REFERENCES "platform_admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;
