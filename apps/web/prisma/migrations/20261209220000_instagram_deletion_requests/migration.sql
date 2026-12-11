-- CreateEnum
CREATE TYPE "InstagramDeletionStatus" AS ENUM ('PENDING', 'COMPLETED');

-- CreateTable
CREATE TABLE "instagram_deletion_requests" (
    "code" TEXT NOT NULL,
    "oauthUserId" TEXT,
    "preparedKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "prefixes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "InstagramDeletionStatus" NOT NULL DEFAULT 'PENDING',
    "sweepAfter" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastErrorCode" TEXT,
    "leaseToken" TEXT,
    "lockedUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "instagram_deletion_requests_pkey" PRIMARY KEY ("code")
);

-- CreateIndex
CREATE INDEX "instagram_deletion_requests_oauthUserId_status_idx" ON "instagram_deletion_requests"("oauthUserId", "status");

-- CreateIndex
CREATE INDEX "instagram_deletion_requests_status_sweepAfter_idx" ON "instagram_deletion_requests"("status", "sweepAfter");

-- CreateIndex
CREATE INDEX "instagram_deletion_requests_completedAt_idx" ON "instagram_deletion_requests"("completedAt");
