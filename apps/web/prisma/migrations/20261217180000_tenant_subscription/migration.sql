-- CreateEnum
CREATE TYPE "TenantSubscriptionStatus" AS ENUM ('PENDING', 'ACTIVE');

-- CreateTable
CREATE TABLE "tenant_subscriptions" (
    "tenantId" TEXT NOT NULL,
    "accountType" "TenantAccountType" NOT NULL,
    "monthlyPrice" DECIMAL(12,2) NOT NULL,
    "gatewayCustomerId" TEXT NOT NULL,
    "gatewaySubscriptionId" TEXT NOT NULL,
    "status" "TenantSubscriptionStatus" NOT NULL DEFAULT 'PENDING',
    "activatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenant_subscriptions_pkey" PRIMARY KEY ("tenantId")
);

-- CreateIndex
CREATE UNIQUE INDEX "tenant_subscriptions_gatewaySubscriptionId_key" ON "tenant_subscriptions"("gatewaySubscriptionId");

-- AddForeignKey
ALTER TABLE "tenant_subscriptions" ADD CONSTRAINT "tenant_subscriptions_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

