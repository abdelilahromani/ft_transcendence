import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import { GlobalRole } from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

const jwtSecret = "team-name-uniqueness-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("team names are unique per Admin on create and edit", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const teamIds: string[] = [];
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function createAdmin(label: string) {
    const user = await prisma.user.create({
      data: {
        username: `${label}_${suffix}`,
        email: `${label}_${suffix}@test.local`,
        globalRole: GlobalRole.ADMIN,
      },
      select: { id: true },
    });
    userIds.push(user.id);
    return user.id;
  }

  async function request(method: string, path: string, userId: string, body: object) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        cookie: `token=${jwt.sign({ userId }, jwtSecret)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }

  try {
    const firstAdmin = await createAdmin("name_admin_a");
    const secondAdmin = await createAdmin("name_admin_b");
    const name = `Launch ${suffix}`;

    const first = await request("POST", "/api/teams", firstAdmin, { name });
    assert.equal(first.status, 201);
    teamIds.push(first.body.id);

    const duplicate = await request("POST", "/api/teams", firstAdmin, {
      name: `  ${name.toUpperCase()}  `,
    });
    assert.equal(duplicate.status, 409);
    assert.match(duplicate.body.details.fieldErrors.name[0], /already have a team/i);

    const second = await request("POST", "/api/teams", firstAdmin, {
      name: `Other ${suffix}`,
    });
    assert.equal(second.status, 201);
    teamIds.push(second.body.id);

    const conflictingEdit = await request(
      "PATCH",
      `/api/teams/${second.body.id}`,
      firstAdmin,
      { name: name.toUpperCase() },
    );
    assert.equal(conflictingEdit.status, 409);
    assert.ok(conflictingEdit.body.details.fieldErrors.name);

    const unchanged = await prisma.team.findUniqueOrThrow({
      where: { id: second.body.id },
      select: { name: true },
    });
    assert.equal(unchanged.name, `Other ${suffix}`);

    const ownEdit = await request("PATCH", `/api/teams/${first.body.id}`, firstAdmin, {
      name: name.toUpperCase(),
    });
    assert.equal(ownEdit.status, 200);

    const otherAdminSameName = await request("POST", "/api/teams", secondAdmin, {
      name,
    });
    assert.equal(otherAdminSameName.status, 201);
    teamIds.push(otherAdminSameName.body.id);

    const racingCreates = await Promise.all([
      request("POST", "/api/teams", firstAdmin, { name: `Race ${suffix}` }),
      request("POST", "/api/teams", firstAdmin, { name: `race ${suffix}` }),
    ]);
    assert.deepEqual(racingCreates.map((result) => result.status).sort(), [201, 409]);
    teamIds.push(racingCreates.find((result) => result.status === 201)!.body.id);

    await assert.rejects(
      prisma.team.create({
        data: { name: ` ${name.toLowerCase()} `, adminId: firstAdmin },
      }).then((unexpectedTeam) => {
        teamIds.push(unexpectedTeam.id);
        return unexpectedTeam;
      }),
    );
  } finally {
    try {
      await prisma.team.deleteMany({ where: { id: { in: teamIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    } finally {
      await prisma.$disconnect();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  }
});
