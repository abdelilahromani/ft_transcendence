import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import { GlobalRole } from "../src/generated/prisma/enums";
import { prisma } from "../src/utils/prisma";

const jwtSecret = "admin-last-system-admin-test-secret";
process.env.JWT_SECRET = jwtSecret;

test("concurrent deletion and demotion can never remove the final System Admin", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userIds: string[] = [];
  const server = createServer(app);

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function createAdmin(label: string) {
    const admin = await prisma.user.create({
      data: {
        username: `${label}_${suffix}`,
        email: `${label}_${suffix}@test.local`,
        globalRole: GlobalRole.SUPER_ADMIN,
      },
      select: { id: true },
    });
    userIds.push(admin.id);
    return admin;
  }

  async function request(
    actorId: string,
    path: string,
    method: "DELETE" | "PATCH",
    body?: object,
  ) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        cookie: `token=${jwt.sign({ userId: actorId }, jwtSecret)}`,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    return {
      status: response.status,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  try {
    const firstAdmin = await createAdmin("last_admin_first");
    const secondAdmin = await createAdmin("last_admin_second");

    const concurrentResults = await Promise.all([
      request(
        firstAdmin.id,
        `/api/admin/users/${secondAdmin.id}`,
        "DELETE",
      ),
      request(
        secondAdmin.id,
        `/api/admin/users/${firstAdmin.id}/role`,
        "PATCH",
        { globalRole: GlobalRole.USER },
      ),
    ]);

    assert.equal(
      concurrentResults.filter((result) => result.status === 403).length,
      1,
    );
    assert.equal(
      concurrentResults.filter(
        (result) => result.status === 200 || result.status === 204,
      ).length,
      1,
    );
    assert.equal(
      await prisma.user.count({ where: { globalRole: GlobalRole.SUPER_ADMIN } }),
      1,
    );

    const finalAdmin = await prisma.user.findFirstOrThrow({
      where: { globalRole: GlobalRole.SUPER_ADMIN },
      select: { id: true },
    });

    const deleteFinalAdmin = await request(
      finalAdmin.id,
      `/api/admin/users/${finalAdmin.id}`,
      "DELETE",
    );
    assert.equal(deleteFinalAdmin.status, 409);
    assert.equal(
      deleteFinalAdmin.body.message,
      "The last System Admin cannot be deleted",
    );

    const demoteFinalAdmin = await request(
      finalAdmin.id,
      `/api/admin/users/${finalAdmin.id}/role`,
      "PATCH",
      { globalRole: GlobalRole.USER },
    );
    assert.equal(demoteFinalAdmin.status, 409);
    assert.equal(
      demoteFinalAdmin.body.message,
      "The last System Admin cannot be demoted",
    );

    assert.equal(
      await prisma.user.count({ where: { globalRole: GlobalRole.SUPER_ADMIN } }),
      1,
    );
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
