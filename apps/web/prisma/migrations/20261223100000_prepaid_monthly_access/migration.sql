-- CreateEnum
CREATE TYPE "TenantAccessPaymentStatus" AS ENUM ('PENDING', 'PAID', 'CANCELED');

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "accessAnchorDay" INTEGER,
ADD COLUMN     "accessUntil" DATE;

-- CreateTable
CREATE TABLE "tenant_access_payments" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "gatewayPaymentId" TEXT NOT NULL,
    "gatewayCustomerId" TEXT NOT NULL,
    "value" DECIMAL(10,2) NOT NULL,
    "status" "TenantAccessPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "paymentMethod" TEXT,
    "accessUntil" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMP(3),

    CONSTRAINT "tenant_access_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tenant_access_payments_gatewayPaymentId_key" ON "tenant_access_payments"("gatewayPaymentId");

-- CreateIndex
CREATE INDEX "tenant_access_payments_tenantId_status_idx" ON "tenant_access_payments"("tenantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_access_payments_one_pending" ON "tenant_access_payments"("tenantId") WHERE "status" = 'PENDING';

-- AddForeignKey
ALTER TABLE "tenant_access_payments" ADD CONSTRAINT "tenant_access_payments_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
