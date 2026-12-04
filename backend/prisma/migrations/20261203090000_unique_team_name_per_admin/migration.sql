BEGIN;

-- Keep the oldest team in each duplicate group unchanged. Rename later teams
-- with a free numeric suffix before enforcing the new rule. This also handles
-- legacy names that differ only by case or surrounding whitespace.
LOCK TABLE "teams" IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE
  duplicate_team RECORD;
  suffix_number INTEGER;
  suffix TEXT;
  replacement TEXT;
BEGIN
  FOR duplicate_team IN
    SELECT id, admin_id, name, occurrence
    FROM (
      SELECT
        id,
        admin_id,
        name,
        lower(btrim(name)) AS normalized_name,
        row_number() OVER (
          PARTITION BY admin_id, lower(btrim(name))
          ORDER BY created_at, id
        ) AS occurrence
      FROM "teams"
    ) AS ranked
    WHERE occurrence > 1
    ORDER BY admin_id, normalized_name, occurrence
  LOOP
    suffix_number := duplicate_team.occurrence;

    LOOP
      suffix := format(' (%s)', suffix_number);
      replacement := left(btrim(duplicate_team.name), 100 - char_length(suffix)) || suffix;

      EXIT WHEN NOT EXISTS (
        SELECT 1
        FROM "teams"
        WHERE admin_id = duplicate_team.admin_id
          AND id <> duplicate_team.id
          AND lower(btrim(name)) = lower(btrim(replacement))
      );

      suffix_number := suffix_number + 1;
    END LOOP;

    UPDATE "teams" SET "name" = replacement WHERE "id" = duplicate_team.id;
  END LOOP;
END $$;

CREATE UNIQUE INDEX "teams_admin_id_normalized_name_key"
  ON "teams" ("admin_id", lower(btrim("name")));

COMMIT;
