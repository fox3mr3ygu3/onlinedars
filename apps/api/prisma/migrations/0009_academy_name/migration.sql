-- The platform is now called by the academy's full name. Only the old default is replaced;
-- a name an admin typed in the settings stays.
UPDATE "Setting"
SET "value" = to_jsonb('SINO TA''LIM VA TIBBIYOT AKADEMIYASI'::text)
WHERE "key" IN ('platformName', 'platform.name')
  AND "value" = to_jsonb('Sino Education'::text);
