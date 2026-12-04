import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import argon2 from "argon2";
import "dotenv/config";

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DATABASE_URL!,
  }),
});

const adminId = "66666666-6666-4666-8666-666666666666";

const users = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    username: "ayoub",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    username: "sara",
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    username: "adam",
  },
];

const teams = [
  {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    name: "Development",
    description: "Main development team",
    createdById: users[0].id,
  },
  {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    name: "Design",
    description: "UI and UX work",
    createdById: users[1].id,
  },
  {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    name: "School Project",
    description: "School assignments",
    createdById: users[2].id,
  },
];

function daysFromToday(days: number) {
  const date = new Date();
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo seeding is disabled in production");
  }

  if (process.env.ENABLE_DEMO_SEED !== "1") {
    throw new Error("Set ENABLE_DEMO_SEED=1 to run the demo seed");
  }

  const password = process.env.DEMO_USER_PASSWORD;

  if (!password || password.length < 12) {
    throw new Error("DEMO_USER_PASSWORD must have at least 12 characters");
  }

  const admin = await prisma.user.findUnique({
    where: { id: adminId },
  });

  if (admin?.globalRole !== "SUPER_ADMIN") {
    throw new Error("Run seed.ts first to create the superadmin");
  }

  const passwordHash = await argon2.hash(password);

  await prisma.$transaction(async (db) => {
    // demo users
    for (const user of users) {
      const data = {
        username: user.username,
        email: `${user.username}@teamroom.test`,
        passwordHash,
        globalRole: "USER" as const,
      };

      await db.user.upsert({
        where: { id: user.id },
        update: {},
        create: { id: user.id, ...data },
      });
    }

    // demo teams
    for (const team of teams) {
      await db.team.upsert({
        where: { id: team.id },
        update: {},
        create: { ...team, adminId },
      });
    }

    // team memberships
    await db.teamMember.createMany({
      data: [
        { teamId: teams[0].id, userId: users[0].id, role: "MANAGER" },
        { teamId: teams[0].id, userId: users[1].id, role: "MEMBER" },
        { teamId: teams[0].id, userId: users[2].id, role: "MEMBER" },

        { teamId: teams[1].id, userId: users[1].id, role: "MANAGER" },
        { teamId: teams[1].id, userId: users[0].id, role: "MEMBER" },

        { teamId: teams[2].id, userId: users[2].id, role: "MANAGER" },
        { teamId: teams[2].id, userId: users[1].id, role: "MEMBER" },
      ],
      skipDuplicates: true,
    });

    // demo tasks
    const tasks = [
      { title: "Fix login", team: 0, user: 0, status: "TODO" },
      { title: "Build dashboard", team: 0, user: 1, status: "IN_PROGRESS" },
      { title: "Review API", team: 0, user: 2, status: "DONE" },
      { title: "Design homepage", team: 1, user: 1, status: "TODO" },
      { title: "Update colors", team: 1, user: 0, status: "IN_PROGRESS" },
      { title: "Write documentation", team: 2, user: 2, status: "DONE" },
    ] as const;

    await db.task.createMany({
      data: tasks.map((task, index) => ({
        id: `dddddddd-dddd-4ddd-8ddd-${String(index + 1).padStart(12, "0")}`,
        title: task.title,
        description: "",
        status: task.status,
        deadline: daysFromToday(index + 3),
        teamId: teams[task.team].id,
        assigneeId: users[task.user].id,
        createdById: teams[task.team].createdById,
      })),
      skipDuplicates: true,
    });
  });

  console.log("Demo seed completed");
  console.log("3 users, 3 teams, 6 tasks");
  console.log("Users: ayoub, sara, adam");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
