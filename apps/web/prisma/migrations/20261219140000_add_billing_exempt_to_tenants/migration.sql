-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "billingExempt" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "billingExemptChangedAt" TIMESTAMP(3),
ADD COLUMN     "billingExemptChangedById" TEXT;

-- CreateIndex
CREATE INDEX "tenants_billingExemptChangedById_idx" ON "tenants"("billingExemptChangedById");

-- AddForeignKey
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_billingExemptChangedById_fkey" FOREIGN KEY ("billingExemptChangedById") REFERENCES "platform_admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;
