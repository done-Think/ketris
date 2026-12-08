WITH "normalized" AS (
  SELECT "id", "tenantId", "active", "createdAt",
    encode(sha256(convert_to(concat_ws(chr(31),
      lower(btrim(regexp_replace("name", '\s+', ' ', 'g'))),
      regexp_replace(coalesce("phone", ''), '[^0-9]', '', 'g'),
      lower(btrim(coalesce("email", '')))
    ), 'UTF8')), 'hex') AS "fingerprint"
  FROM "maintenance_providers"
), "chosen" AS (
  SELECT DISTINCT ON ("tenantId", "fingerprint") "id", "fingerprint"
  FROM "normalized"
  ORDER BY "tenantId", "fingerprint", "active" DESC, "createdAt", "id"
)
UPDATE "maintenance_providers" AS "provider"
SET "fingerprint" = "chosen"."fingerprint"
FROM "chosen"
WHERE "provider"."id" = "chosen"."id";
