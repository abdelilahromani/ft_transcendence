BEGIN;

-- Keep the user's display spelling. Existing case collisions need an explicit
-- account-owner decision before the unique index can be installed.
CREATE UNIQUE INDEX users_username_case_insensitive_key ON users (lower(username));

CREATE INDEX teams_created_by_id_idx ON teams (created_by_id);
CREATE INDEX team_invitations_inviter_id_idx ON team_invitations (inviter_id);
CREATE INDEX friendships_receiver_id_idx ON friendships (receiver_id);
CREATE INDEX notifications_actor_id_idx ON notifications (actor_id);

COMMIT;
