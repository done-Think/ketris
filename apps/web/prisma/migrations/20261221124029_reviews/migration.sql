SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
-- CreateEnum
CREATE TYPE "ReviewSubjectType" AS ENUM ('AGENCY', 'BROKER', 'MAINTENANCE_PROVIDER');

-- CreateEnum
CREATE TYPE "ReviewSourceType" AS ENUM ('VISIT', 'CONTRACT', 'MAINTENANCE_TICKET');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('PUBLISHED', 'HIDDEN');

-- CreateEnum
CREATE TYPE "ReviewCriterion" AS ENUM ('QUALITY', 'DEADLINE', 'PRICE', 'SERVICE', 'RESOLUTION');

-- CreateEnum
CREATE TYPE "ReviewAuditAction" AS ENUM ('CREATED', 'UPDATED');

-- CreateTable
CREATE TABLE "reviews" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "authorUserId" TEXT,
    "authorRole" "UserRole" NOT NULL,
    "subjectType" "ReviewSubjectType" NOT NULL,
    "subjectBrokerId" TEXT,
    "subjectProviderId" TEXT,
    "sourceType" "ReviewSourceType" NOT NULL,
    "sourceVisitId" TEXT,
    "sourceContractId" TEXT,
    "sourceMaintenanceTicketId" TEXT,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PUBLISHED',
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,
    "deletedAt" TIMESTAMP(3),
    "deletedById" TEXT,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "reviews_subject_check" CHECK (
        ("subjectType" = 'AGENCY' AND "subjectBrokerId" IS NULL AND "subjectProviderId" IS NULL)
        OR ("subjectType" = 'BROKER' AND "subjectBrokerId" IS NOT NULL AND "subjectProviderId" IS NULL)
        OR ("subjectType" = 'MAINTENANCE_PROVIDER' AND "subjectProviderId" IS NOT NULL AND "subjectBrokerId" IS NULL)
    ),
    CONSTRAINT "reviews_source_check" CHECK (
        ("sourceType" = 'VISIT' AND "sourceVisitId" IS NOT NULL AND "sourceContractId" IS NULL AND "sourceMaintenanceTicketId" IS NULL)
        OR ("sourceType" = 'CONTRACT' AND "sourceContractId" IS NOT NULL AND "sourceVisitId" IS NULL AND "sourceMaintenanceTicketId" IS NULL)
        OR ("sourceType" = 'MAINTENANCE_TICKET' AND "sourceMaintenanceTicketId" IS NOT NULL AND "sourceVisitId" IS NULL AND "sourceContractId" IS NULL)
    ),
    CONSTRAINT "reviews_comment_length_check" CHECK ("comment" IS NULL OR char_length("comment") BETWEEN 1 AND 1000),
    CONSTRAINT "reviews_deleted_by_check" CHECK ("deletedById" IS NULL OR "deletedAt" IS NOT NULL)
);

-- CreateTable
CREATE TABLE "review_scores" (
    "tenantId" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "criterion" "ReviewCriterion" NOT NULL,
    "score" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "review_scores_pkey" PRIMARY KEY ("reviewId","criterion"),
    CONSTRAINT "review_scores_score_check" CHECK ("score" BETWEEN 1 AND 5)
);

-- CreateTable
CREATE TABLE "review_audit_events" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "actorUserId" TEXT,
    "action" "ReviewAuditAction" NOT NULL,
    "changedFields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reviews_tenantId_subjectType_idx" ON "reviews"("tenantId", "subjectType");

-- CreateIndex
CREATE INDEX "reviews_subjectBrokerId_tenantId_idx" ON "reviews"("subjectBrokerId", "tenantId");

-- CreateIndex
CREATE INDEX "reviews_subjectProviderId_tenantId_idx" ON "reviews"("subjectProviderId", "tenantId");

-- CreateIndex
CREATE INDEX "reviews_authorUserId_idx" ON "reviews"("authorUserId");

-- CreateIndex
CREATE INDEX "reviews_updatedById_idx" ON "reviews"("updatedById");

-- CreateIndex
CREATE INDEX "reviews_deletedById_idx" ON "reviews"("deletedById");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_id_tenantId_key" ON "reviews"("id", "tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_one_per_visit_author_subject" ON "reviews"("sourceVisitId", "authorUserId", "subjectType") WHERE ("sourceVisitId" IS NOT NULL);

-- CreateIndex
CREATE UNIQUE INDEX "reviews_one_per_contract_author_subject" ON "reviews"("sourceContractId", "authorUserId", "subjectType") WHERE ("sourceContractId" IS NOT NULL);

-- CreateIndex
CREATE UNIQUE INDEX "reviews_one_per_ticket_author_subject" ON "reviews"("sourceMaintenanceTicketId", "authorUserId", "subjectType") WHERE ("sourceMaintenanceTicketId" IS NOT NULL);

-- CreateIndex
CREATE INDEX "review_audit_events_tenantId_reviewId_createdAt_idx" ON "review_audit_events"("tenantId", "reviewId", "createdAt");

-- CreateIndex
CREATE INDEX "review_audit_events_reviewId_tenantId_idx" ON "review_audit_events"("reviewId", "tenantId");

-- CreateIndex
CREATE INDEX "review_audit_events_actorUserId_idx" ON "review_audit_events"("actorUserId");

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_subjectBrokerId_tenantId_fkey" FOREIGN KEY ("subjectBrokerId", "tenantId") REFERENCES "users"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_subjectProviderId_tenantId_fkey" FOREIGN KEY ("subjectProviderId", "tenantId") REFERENCES "maintenance_providers"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_sourceVisitId_tenantId_fkey" FOREIGN KEY ("sourceVisitId", "tenantId") REFERENCES "agenda_events"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_sourceContractId_tenantId_fkey" FOREIGN KEY ("sourceContractId", "tenantId") REFERENCES "contracts"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_sourceMaintenanceTicketId_tenantId_fkey" FOREIGN KEY ("sourceMaintenanceTicketId", "tenantId") REFERENCES "maintenance_tickets"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_scores" ADD CONSTRAINT "review_scores_reviewId_tenantId_fkey" FOREIGN KEY ("reviewId", "tenantId") REFERENCES "reviews"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_audit_events" ADD CONSTRAINT "review_audit_events_reviewId_tenantId_fkey" FOREIGN KEY ("reviewId", "tenantId") REFERENCES "reviews"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_audit_events" ADD CONSTRAINT "review_audit_events_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

