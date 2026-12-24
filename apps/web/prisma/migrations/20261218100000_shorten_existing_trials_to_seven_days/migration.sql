-- Trials now last 7 days: existing trials end at most 7 days after this migration runs.
UPDATE "tenants" SET "trialEndsAt" = LEAST("trialEndsAt", now() + interval '7 days') WHERE "status" = 'TRIAL' AND "trialEndsAt" IS NOT NULL;
