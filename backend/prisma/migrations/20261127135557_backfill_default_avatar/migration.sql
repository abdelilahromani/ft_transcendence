UPDATE "users"
SET "avatar_url" = '/avatars/default.svg'
WHERE "avatar_url" IS NULL;