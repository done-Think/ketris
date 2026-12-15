-- CreateEnum
CREATE TYPE "ImportRecordKind" AS ENUM ('PROPERTY', 'CONTRACT');

-- CreateTable
CREATE TABLE "import_records" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "kind" "ImportRecordKind" NOT NULL,
    "externalKey" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "import_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "import_records_createdById_idx" ON "import_records"("createdById");

-- CreateIndex
CREATE UNIQUE INDEX "import_records_tenantId_kind_externalKey_key" ON "import_records"("tenantId", "kind", "externalKey");

-- AddForeignKey
ALTER TABLE "import_records" ADD CONSTRAINT "import_records_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_records" ADD CONSTRAINT "import_records_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
