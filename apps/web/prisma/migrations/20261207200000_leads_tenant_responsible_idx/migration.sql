CREATE INDEX CONCURRENTLY IF NOT EXISTS "leads_tenantId_responsibleId_idx" ON "leads" ("tenantId", "responsibleId");
