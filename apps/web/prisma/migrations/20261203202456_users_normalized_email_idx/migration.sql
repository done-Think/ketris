CREATE INDEX CONCURRENTLY "users_normalized_email_idx" ON "users" (lower(btrim("email")));
