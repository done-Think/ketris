CREATE INDEX CONCURRENTLY "properties_title_trgm_idx" ON "properties" USING GIN ("title" gin_trgm_ops);
