-- CreateTable
CREATE TABLE "tenant_subscription_payments" (
    "gatewayPaymentId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenant_subscription_payments_pkey" PRIMARY KEY ("gatewayPaymentId")
);

-- CreateIndex
CREATE INDEX "tenant_subscription_payments_tenantId_idx" ON "tenant_subscription_payments"("tenantId");

-- AddForeignKey
ALTER TABLE "tenant_subscription_payments" ADD CONSTRAINT "tenant_subscription_payments_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
