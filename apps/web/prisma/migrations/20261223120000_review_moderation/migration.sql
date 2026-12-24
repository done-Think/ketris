-- CreateEnum
CREATE TYPE "ReviewModerationStatus" AS ENUM ('APPROVED', 'PENDING', 'COMMENT_HIDDEN', 'REMOVED');

-- CreateEnum
CREATE TYPE "ReviewCommentVisibility" AS ENUM ('TENANT_ONLY', 'PUBLIC');

-- CreateEnum
CREATE TYPE "ReviewContentFlag" AS ENUM ('PROFANITY', 'PHONE', 'EMAIL', 'CPF', 'LINK');

-- CreateEnum
CREATE TYPE "ReviewReportReason" AS ENUM ('OFFENSIVE', 'PERSONAL_DATA', 'FAKE', 'OFF_TOPIC');

-- CreateEnum
CREATE TYPE "ReviewModerationAction" AS ENUM ('APPROVE', 'KEEP', 'HIDE_COMMENT', 'REMOVE', 'APPROVE_REPLY', 'REMOVE_REPLY');

-- CreateEnum
CREATE TYPE "ReviewModerationReason" AS ENUM ('NO_VIOLATION', 'OFFENSIVE', 'PERSONAL_DATA', 'FAKE', 'OFF_TOPIC');

-- CreateEnum
CREATE TYPE "ReviewDisputeOutcome" AS ENUM ('ACCEPTED', 'REJECTED');

-- AlterTable
ALTER TABLE "reviews" ADD COLUMN     "commentVisibility" "ReviewCommentVisibility" NOT NULL DEFAULT 'TENANT_ONLY',
ADD COLUMN     "contentFlags" "ReviewContentFlag"[] DEFAULT ARRAY[]::"ReviewContentFlag"[],
ADD COLUMN     "moderatedAt" TIMESTAMP(3),
ADD COLUMN     "moderationStatus" "ReviewModerationStatus" NOT NULL DEFAULT 'APPROVED',
ADD COLUMN     "receivedNoticeAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "review_replies" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "authorUserId" TEXT,
    "body" TEXT NOT NULL,
    "contentFlags" "ReviewContentFlag"[] DEFAULT ARRAY[]::"ReviewContentFlag"[],
    "moderationStatus" "ReviewModerationStatus" NOT NULL DEFAULT 'APPROVED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "review_replies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_disputes" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "requestedById" TEXT,
    "reason" "ReviewReportReason" NOT NULL,
    "details" TEXT NOT NULL,
    "outcome" "ReviewDisputeOutcome",
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "review_disputes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_reports" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "reporterKey" TEXT NOT NULL,
    "reason" "ReviewReportReason" NOT NULL,
    "details" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "review_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_moderation_decisions" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "moderatorId" TEXT NOT NULL,
    "action" "ReviewModerationAction" NOT NULL,
    "reason" "ReviewModerationReason" NOT NULL,
    "note" TEXT,
    "previousStatus" "ReviewModerationStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_moderation_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "review_replies_authorUserId_idx" ON "review_replies"("authorUserId");

-- CreateIndex
CREATE INDEX "review_replies_updatedById_idx" ON "review_replies"("updatedById");

-- CreateIndex
CREATE INDEX "review_replies_moderation_queue_idx" ON "review_replies"("moderationStatus", "updatedAt") WHERE ("moderationStatus" = 'PENDING');

-- CreateIndex
CREATE UNIQUE INDEX "review_replies_id_tenantId_key" ON "review_replies"("id", "tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "review_replies_reviewId_tenantId_key" ON "review_replies"("reviewId", "tenantId");

-- CreateIndex
CREATE INDEX "review_disputes_requestedById_idx" ON "review_disputes"("requestedById");

-- CreateIndex
CREATE INDEX "review_disputes_open_idx" ON "review_disputes"("createdAt") WHERE ("decidedAt" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "review_disputes_id_tenantId_key" ON "review_disputes"("id", "tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "review_disputes_reviewId_tenantId_key" ON "review_disputes"("reviewId", "tenantId");

-- CreateIndex
CREATE INDEX "review_reports_reviewId_tenantId_idx" ON "review_reports"("reviewId", "tenantId");

-- CreateIndex
CREATE INDEX "review_reports_open_idx" ON "review_reports"("createdAt") WHERE ("resolvedAt" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "review_reports_reviewId_reporterKey_key" ON "review_reports"("reviewId", "reporterKey");

-- CreateIndex
CREATE INDEX "review_moderation_decisions_reviewId_tenantId_createdAt_idx" ON "review_moderation_decisions"("reviewId", "tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "review_moderation_decisions_moderatorId_idx" ON "review_moderation_decisions"("moderatorId");

-- CreateIndex
CREATE INDEX "review_moderation_decisions_createdAt_idx" ON "review_moderation_decisions"("createdAt");

-- CreateIndex
CREATE INDEX "reviews_moderation_queue_idx" ON "reviews"("moderationStatus", "createdAt") WHERE ("moderationStatus" = 'PENDING');

-- AddForeignKey
ALTER TABLE "review_replies" ADD CONSTRAINT "review_replies_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_replies" ADD CONSTRAINT "review_replies_reviewId_tenantId_fkey" FOREIGN KEY ("reviewId", "tenantId") REFERENCES "reviews"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_replies" ADD CONSTRAINT "review_replies_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_replies" ADD CONSTRAINT "review_replies_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_disputes" ADD CONSTRAINT "review_disputes_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_disputes" ADD CONSTRAINT "review_disputes_reviewId_tenantId_fkey" FOREIGN KEY ("reviewId", "tenantId") REFERENCES "reviews"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_disputes" ADD CONSTRAINT "review_disputes_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_reports" ADD CONSTRAINT "review_reports_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_reports" ADD CONSTRAINT "review_reports_reviewId_tenantId_fkey" FOREIGN KEY ("reviewId", "tenantId") REFERENCES "reviews"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_moderation_decisions" ADD CONSTRAINT "review_moderation_decisions_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_moderation_decisions" ADD CONSTRAINT "review_moderation_decisions_reviewId_tenantId_fkey" FOREIGN KEY ("reviewId", "tenantId") REFERENCES "reviews"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_moderation_decisions" ADD CONSTRAINT "review_moderation_decisions_moderatorId_fkey" FOREIGN KEY ("moderatorId") REFERENCES "platform_admins"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddCheckConstraint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_public_comment_subject_check" CHECK ("commentVisibility" = 'TENANT_ONLY' OR "subjectType" IN ('AGENCY', 'BROKER'));

-- AddCheckConstraint
ALTER TABLE "review_replies" ADD CONSTRAINT "review_replies_moderation_status_check" CHECK ("moderationStatus" IN ('APPROVED', 'PENDING', 'REMOVED'));

-- AddCheckConstraint
ALTER TABLE "review_disputes" ADD CONSTRAINT "review_disputes_decision_check" CHECK (("outcome" IS NULL) = ("decidedAt" IS NULL));

-- BackfillReceivedNotice
UPDATE "reviews" SET "receivedNoticeAt" = "createdAt" WHERE "moderationStatus" = 'APPROVED';
