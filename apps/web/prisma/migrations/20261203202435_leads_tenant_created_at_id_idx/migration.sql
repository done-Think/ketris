CREATE INDEX CONCURRENTLY "leads_tenant_created_at_id_idx" ON "leads" ("tenantId", "createdAt" DESC, "id");
