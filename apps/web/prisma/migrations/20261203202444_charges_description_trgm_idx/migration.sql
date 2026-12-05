CREATE INDEX CONCURRENTLY "charges_description_trgm_idx" ON "charges" USING GIN ("description" gin_trgm_ops);
