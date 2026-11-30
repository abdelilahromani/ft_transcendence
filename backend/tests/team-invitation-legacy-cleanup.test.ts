import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Pool } from "pg";

const cleanupMigrationUrl = new URL(
  "../prisma/migrations/20261130120000_cleanup_stale_accepted_team_invitations/migration.sql",
  import.meta.url,
);

test("legacy cleanup removes only accepted invitations without active membership", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const migrationSql = await readFile(cleanupMigrationUrl, "utf8");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  const ids = {
    admin: randomUUID(),
    staleInvitee: randomUUID(),
    activeInvitee: randomUUID(),
    pendingInvitee: randomUUID(),
    refusedInvitee: randomUUID(),
    team: randomUUID(),
    history: randomUUID(),
    staleAccepted: randomUUID(),
    activeAccepted: randomUUID(),
    pending: randomUUID(),
    refused: randomUUID(),
  };
  const now = new Date();
  const joinedAt = new Date("2026-01-10T10:00:00.000Z");
  const endedAt = new Date("2026-02-10T10:00:00.000Z");

  try {
    await client.query("BEGIN");

    for (const [label, id, role] of [
      ["admin", ids.admin, "ADMIN"],
      ["stale", ids.staleInvitee, "USER"],
      ["active", ids.activeInvitee, "USER"],
      ["pending", ids.pendingInvitee, "USER"],
      ["refused", ids.refusedInvitee, "USER"],
    ]) {
      await client.query(
        `INSERT INTO "users"
          ("id", "username", "email", "global_role", "updated_at")
         VALUES ($1, $2, $3, $4::"GlobalRole", $5)`,
        [
          id,
          `legacy_cleanup_${label}_${suffix}`,
          `legacy_cleanup_${label}_${suffix}@test.local`,
          role,
          now,
        ],
      );
    }

    await client.query(
      `INSERT INTO "teams"
        ("id", "name", "description", "created_by_id", "admin_id", "updated_at")
       VALUES ($1, $2, $3, $4, $4, $5)`,
      [
        ids.team,
        `Legacy cleanup ${suffix}`,
        "Migration behavior fixture",
        ids.admin,
        now,
      ],
    );
    await client.query(
      `INSERT INTO "team_members"
        ("team_id", "user_id", "role", "joined_at", "updated_at")
       VALUES ($1, $2, 'MEMBER'::"TeamRole", $3, $4)`,
      [ids.team, ids.activeInvitee, joinedAt, now],
    );
    await client.query(
      `INSERT INTO "team_membership_history"
        ("id", "team_id", "team_name", "team_description", "user_id",
         "previous_role", "joined_at", "ended_at", "ended_reason")
       VALUES ($1, $2, $3, $4, $5, 'MEMBER'::"TeamRole", $6, $7,
         'LEFT'::"TeamMembershipEndReason")`,
      [
        ids.history,
        ids.team,
        `Legacy cleanup ${suffix}`,
        "Migration behavior fixture",
        ids.staleInvitee,
        joinedAt,
        endedAt,
      ],
    );

    for (const [id, inviteeId, status, respondedAt] of [
      [ids.staleAccepted, ids.staleInvitee, "ACCEPTED", endedAt],
      [ids.activeAccepted, ids.activeInvitee, "ACCEPTED", now],
      [ids.pending, ids.pendingInvitee, "PENDING", null],
      [ids.refused, ids.refusedInvitee, "REFUSED", now],
    ]) {
      await client.query(
        `INSERT INTO "team_invitations"
          ("id", "status", "team_id", "inviter_id", "invitee_id",
           "created_at", "updated_at", "responded_at")
         VALUES ($1, $2::"TeamInvitationStatus", $3, $4, $5, $6, $6, $7)`,
        [id, status, ids.team, ids.admin, inviteeId, now, respondedAt],
      );
    }

    const firstCleanup = await client.query(migrationSql);
    assert.ok((firstCleanup.rowCount ?? 0) >= 1);

    const invitationRows = await client.query<{
      id: string;
      status: string;
    }>(
      `SELECT "id", "status"::text
       FROM "team_invitations"
       WHERE "team_id" = $1`,
      [ids.team],
    );
    const statuses = new Map(
      invitationRows.rows.map((row) => [row.id, row.status]),
    );

    assert.equal(statuses.has(ids.staleAccepted), false);
    assert.equal(statuses.get(ids.activeAccepted), "ACCEPTED");
    assert.equal(statuses.get(ids.pending), "PENDING");
    assert.equal(statuses.get(ids.refused), "REFUSED");
    assert.equal(statuses.size, 3);

    const activeMembership = await client.query(
      `SELECT 1 FROM "team_members"
       WHERE "team_id" = $1 AND "user_id" = $2`,
      [ids.team, ids.activeInvitee],
    );
    assert.equal(activeMembership.rowCount, 1);

    const preservedHistory = await client.query(
      `SELECT 1 FROM "team_membership_history" WHERE "id" = $1`,
      [ids.history],
    );
    assert.equal(preservedHistory.rowCount, 1);

    const secondCleanup = await client.query(migrationSql);
    assert.equal(secondCleanup.rowCount, 0);
  } finally {
    await client.query("ROLLBACK");
    client.release();
    await pool.end();
  }
});
