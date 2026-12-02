-- The Invitations inbox and Admin Console already track these actions.
DELETE FROM "notifications"
WHERE "event_type" IN (
    'TEAM_INVITATION_CREATED',
    'ADMIN_ACCESS_REQUESTED',
    'ADMIN_ACCESS_CANCELED'
);

-- A friend request that is no longer pending should not stay unread.
UPDATE "notifications" AS n
SET "read_at" = CURRENT_TIMESTAMP
WHERE n."event_type" = 'FRIEND_REQUEST_CREATED'
  AND n."read_at" IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "friendships" AS f
    WHERE f."requestor_id" = n."actor_id"
      AND f."receiver_id" = n."recipient_id"
      AND f."status" = 'WAITING'
      AND f."created_at" <= n."created_at"
  );
