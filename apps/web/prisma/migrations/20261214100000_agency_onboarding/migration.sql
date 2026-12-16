-- CreateTable
CREATE TABLE "agency_onboardings" (
    "tenantId" TEXT NOT NULL,
    "dismissedAt" TIMESTAMP(3),
    "dismissedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agency_onboardings_pkey" PRIMARY KEY ("tenantId")
);

-- CreateIndex
CREATE INDEX "agency_onboardings_dismissedById_idx" ON "agency_onboardings"("dismissedById");

-- AddForeignKey
ALTER TABLE "agency_onboardings" ADD CONSTRAINT "agency_onboardings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agency_onboardings" ADD CONSTRAINT "agency_onboardings_dismissedById_fkey" FOREIGN KEY ("dismissedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
