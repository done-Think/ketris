SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM instagram_publications p
    WHERE NOT EXISTS (SELECT 1 FROM properties r WHERE r.id = p."propertyId" AND r."tenantId" = p."tenantId")
      OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = p."requestedBy" AND u."tenantId" = p."tenantId")
  )
    OR EXISTS (
      SELECT 1 FROM instagram_connections c
      WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = c."connectedBy" AND u."tenantId" = c."tenantId")
    )
    OR EXISTS (
      SELECT 1 FROM instagram_oauth_states s
      WHERE NOT EXISTS (SELECT 1 FROM tenants t WHERE t.id = s."tenantId")
        OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = s."actorId" AND u."tenantId" = s."tenantId")
    ) THEN
    RAISE EXCEPTION 'Orphan Instagram rows found. Run the Instagram integrity preflight and review them before migrating.';
  END IF;
END $$;
ALTER TABLE "instagram_connections"
  ADD CONSTRAINT "instagram_connections_connectedBy_tenantId_fkey" FOREIGN KEY ("connectedBy", "tenantId") REFERENCES "users"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE NOT VALID;
ALTER TABLE "instagram_oauth_states"
  ADD CONSTRAINT "instagram_oauth_states_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE NOT VALID,
  ADD CONSTRAINT "instagram_oauth_states_actorId_tenantId_fkey" FOREIGN KEY ("actorId", "tenantId") REFERENCES "users"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE NOT VALID;
ALTER TABLE "instagram_publications"
  ADD CONSTRAINT "instagram_publications_propertyId_tenantId_fkey" FOREIGN KEY ("propertyId", "tenantId") REFERENCES "properties"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE NOT VALID,
  ADD CONSTRAINT "instagram_publications_requestedBy_tenantId_fkey" FOREIGN KEY ("requestedBy", "tenantId") REFERENCES "users"("id", "tenantId") ON DELETE NO ACTION ON UPDATE CASCADE NOT VALID;
