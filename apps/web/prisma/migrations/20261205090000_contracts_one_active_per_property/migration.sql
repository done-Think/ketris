-- Guard: stop with a clear message instead of a generic unique violation when a property
-- already has more than one ACTIVE contract. Resolve the data first, then rerun.
DO $$
DECLARE
  duplicated integer;
BEGIN
  SELECT count(*) INTO duplicated
  FROM (
    SELECT "propertyId"
    FROM "contracts"
    WHERE status = 'ACTIVE'
    GROUP BY "propertyId"
    HAVING count(*) > 1
  ) AS properties_with_active_duplicates;

  IF duplicated > 0 THEN
    RAISE EXCEPTION 'contracts_one_active_per_property: % property(ies) already have more than one ACTIVE contract', duplicated;
  END IF;
END $$;

-- CreateIndex
CREATE UNIQUE INDEX "contracts_one_active_per_property" ON "contracts"("propertyId") WHERE (status = 'ACTIVE');
