CREATE INDEX CONCURRENTLY "charges_code_trgm_idx" ON "charges" USING GIN ("code" gin_trgm_ops);
