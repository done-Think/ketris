CREATE INDEX CONCURRENTLY "contract_parties_name_trgm_idx" ON "contract_parties" USING GIN ("name" gin_trgm_ops);
