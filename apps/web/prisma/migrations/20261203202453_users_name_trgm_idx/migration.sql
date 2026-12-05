CREATE INDEX CONCURRENTLY "users_name_trgm_idx" ON "users" USING GIN ("name" gin_trgm_ops);
