CREATE INDEX CONCURRENTLY "contracts_code_trgm_idx" ON "contracts" USING GIN ("code" gin_trgm_ops);
