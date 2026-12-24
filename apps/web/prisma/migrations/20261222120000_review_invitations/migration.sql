SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
-- AlterEnum
ALTER TYPE "ReviewAuditAction" ADD VALUE 'HIDDEN';
ALTER TYPE "ReviewAuditAction" ADD VALUE 'RESTORED';

-- AlterTable
ALTER TABLE "agenda_events" ADD COLUMN     "participantEmail" TEXT,
ADD CONSTRAINT "agenda_events_participant_email_length_check" CHECK ("participantEmail" IS NULL OR char_length("participantEmail") BETWEEN 3 AND 254);

-- AlterTable
ALTER TABLE "reviews" ADD COLUMN     "invitationId" TEXT,
ADD CONSTRAINT "reviews_invitation_source_check" CHECK ("invitationId" IS NULL OR "sourceType" = 'VISIT');

-- CreateTable
CREATE TABLE "review_invitations" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "brokerId" TEXT NOT NULL,
    "recipientUserId" TEXT,
    "recipientName" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT NOT NULL,
    "contactKey" TEXT NOT NULL,
    "propertyLabel" TEXT,
    "tokenHash" TEXT NOT NULL,
    "visitAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "canceledAt" TIMESTAMP(3),
    "canceledById" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "review_invitations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "review_invitations_contact_key_check" CHECK (char_length("contactKey") > 0),
    CONSTRAINT "review_invitations_email_length_check" CHECK ("email" IS NULL OR char_length("email") BETWEEN 3 AND 254),
    CONSTRAINT "review_invitations_expiry_check" CHECK ("expiresAt" > "visitAt"),
    CONSTRAINT "review_invitations_canceled_by_check" CHECK ("canceledById" IS NULL OR "canceledAt" IS NOT NULL)
);

-- CreateIndex
CREATE UNIQUE INDEX "review_invitations_tokenHash_key" ON "review_invitations"("tokenHash");

-- CreateIndex
CREATE INDEX "review_invitations_tenantId_brokerId_contactKey_createdAt_idx" ON "review_invitations"("tenantId", "brokerId", "contactKey", "createdAt");

-- CreateIndex
CREATE INDEX "review_invitations_brokerId_tenantId_idx" ON "review_invitations"("brokerId", "tenantId");

-- CreateIndex
CREATE INDEX "review_invitations_recipientUserId_idx" ON "review_invitations"("recipientUserId");

-- CreateIndex
CREATE INDEX "review_invitations_createdById_idx" ON "review_invitations"("createdById");

-- CreateIndex
CREATE INDEX "review_invitations_canceledById_idx" ON "review_invitations"("canceledById");

-- CreateIndex
CREATE UNIQUE INDEX "review_invitations_visitId_tenantId_key" ON "review_invitations"("visitId", "tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "review_invitations_id_tenantId_key" ON "review_invitations"("id", "tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_one_per_invitation_subject" ON "reviews"("invitationId", "subjectType") WHERE ("invitationId" IS NOT NULL);

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_invitationId_tenantId_fkey" FOREIGN KEY ("invitationId", "tenantId") REFERENCES "review_invitations"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_invitations" ADD CONSTRAINT "review_invitations_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_invitations" ADD CONSTRAINT "review_invitations_visitId_tenantId_fkey" FOREIGN KEY ("visitId", "tenantId") REFERENCES "agenda_events"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_invitations" ADD CONSTRAINT "review_invitations_brokerId_tenantId_fkey" FOREIGN KEY ("brokerId", "tenantId") REFERENCES "users"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_invitations" ADD CONSTRAINT "review_invitations_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_invitations" ADD CONSTRAINT "review_invitations_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_invitations" ADD CONSTRAINT "review_invitations_canceledById_fkey" FOREIGN KEY ("canceledById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
