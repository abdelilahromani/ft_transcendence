-- Accepted invitations represent active membership. Older application builds
-- could leave the invitation behind after the membership ended, which blocks
-- a later invitation because (team_id, invitee_id) is unique.
--
-- Team membership history is intentionally preserved. Pending and refused
-- invitations are also left unchanged.
DELETE FROM "team_invitations" AS invitation
WHERE invitation."status" = 'ACCEPTED'::"TeamInvitationStatus"
  AND NOT EXISTS (
    SELECT 1
    FROM "team_members" AS membership
    WHERE membership."team_id" = invitation."team_id"
      AND membership."user_id" = invitation."invitee_id"
  );
