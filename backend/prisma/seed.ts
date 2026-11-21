import "dotenv/config";
import { createHash } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import argon2 from "argon2";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({
  adapter,
});

const users = {
  ayoub: {
    id: "11111111-1111-4111-8111-111111111111",
    username: "ayoub",
    email: "ayoub@teamroom.test",
    globalRole: "USER" as const,
    apiKey: "tr_test_ayoub_123456789",
    avatarUrl: "https://i.imgur.com/qlJCHwr.png",
  },
  sara: {
    id: "22222222-2222-4222-8222-222222222222",
    username: "sara",
    email: "sara@teamroom.test",
    globalRole: "USER" as const,
    apiKey: "tr_test_sara_123456789",
    avatarUrl: "https://i.imgur.com/qlJCHwr.png",
  },
  adam: {
    id: "33333333-3333-4333-8333-333333333333",
    username: "adam",
    email: "adam@teamroom.test",
    globalRole: "USER" as const,
    apiKey: "tr_test_adam_123456789",
    avatarUrl: "https://i.imgur.com/qlJCHwr.png",
  },
};

const teams = {
  teamRoom: {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    name: "TeamRoom Dev",
    description: "Main TeamRoom development team",
    createdById: users.ayoub.id,
  },
  school: {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    name: "School Project",
    description: "Mock school project team",
    createdById: users.sara.id,
  },
  sideProject: {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    name: "Side Project",
    description: "Small side-project team",
    createdById: users.adam.id,
  },
};

const memberships = [
  {
    teamId: teams.teamRoom.id,
    userId: users.ayoub.id,
    role: "OWNER" as const,
  },
  {
    teamId: teams.teamRoom.id,
    userId: users.sara.id,
    role: "MEMBER" as const,
  },
  {
    teamId: teams.teamRoom.id,
    userId: users.adam.id,
    role: "MEMBER" as const,
  },
  {
    teamId: teams.school.id,
    userId: users.sara.id,
    role: "OWNER" as const,
  },
  {
    teamId: teams.school.id,
    userId: users.ayoub.id,
    role: "MEMBER" as const,
  },
  {
    teamId: teams.sideProject.id,
    userId: users.adam.id,
    role: "OWNER" as const,
  },
];

const tasks = [
  {
    title: "Setup Nginx",
    description: "Configure Nginx as reverse proxy for TeamRoom",
    status: "TODO" as const,
    deadline: new Date("2026-10-20T18:00:00Z"),
    teamId: teams.teamRoom.id,
    assigneeId: users.sara.id,
    createdById: users.ayoub.id,
  },
  {
    title: "Build task list page",
    description: "Create the task list interface for TeamRoom",
    status: "IN_PROGRESS" as const,
    deadline: new Date("2026-10-22T15:30:00Z"),
    teamId: teams.teamRoom.id,
    assigneeId: users.adam.id,
    createdById: users.ayoub.id,
  },
  {
    title: "Fix backend validation",
    description: "Improve validation for task create and update endpoints",
    status: "TODO" as const,
    deadline: new Date("2026-10-25T12:00:00Z"),
    teamId: teams.teamRoom.id,
    assigneeId: users.sara.id,
    createdById: users.ayoub.id,
  },
  {
    title: "Write API documentation",
    description: "Document task endpoints and expected request bodies",
    status: "DONE" as const,
    deadline: new Date("2026-10-18T10:00:00Z"),
    teamId: teams.school.id,
    assigneeId: users.ayoub.id,
    createdById: users.sara.id,
  },
  {
    title: "Add task filtering",
    description: "Support filtering tasks by status",
    status: "IN_PROGRESS" as const,
    deadline: new Date("2026-10-19T16:00:00Z"),
    teamId: teams.school.id,
    assigneeId: users.ayoub.id,
    createdById: users.sara.id,
  },
  {
    title: "Clean old test data",
    description: null,
    status: "DONE" as const,
    deadline: null,
    teamId: teams.sideProject.id,
    assigneeId: null,
    createdById: users.adam.id,
  },
];

function hashApiKey(rawKey: string) {
  return createHash("sha256").update(rawKey).digest("hex");
}

async function clearDatabase() {
  await prisma.apiKey.deleteMany();
  await prisma.task.deleteMany();
  await prisma.teamMember.deleteMany();
  await prisma.team.deleteMany();
  await prisma.user.deleteMany();
}

async function seedUsers() {
  const password = "Teamroom123$";

  const passwordHash = await argon2.hash(password);

  await prisma.user.createMany({
    data: Object.values(users).map((user) => ({
      id: user.id,
      username: user.username,
      email: user.email,
      globalRole: user.globalRole,
      avatarUrl: user.avatarUrl,
      passwordHash,
    })),
  });
}

async function seedTeams() {
  await prisma.team.createMany({
    data: Object.values(teams),
  });
}

async function seedMemberships() {
  await prisma.teamMember.createMany({
    data: memberships,
  });
}

async function seedTasks() {
  await prisma.task.createMany({
    data: tasks,
  });
}

async function seedApiKeys() {
  await prisma.apiKey.createMany({
    data: Object.values(users).map((user) => ({
      userId: user.id,
      keyHash: hashApiKey(user.apiKey),
    })),
  });
}

function printSeedInfo() {
  console.log("Seed completed");

  console.log("\nMock users:");

  for (const user of Object.values(users)) {
    console.log(`${user.username}: ${user.id}`);
  }

  console.log("\nMock API keys:");

  for (const user of Object.values(users)) {
    console.log(`${user.username}: ${user.apiKey}`);
  }
}

async function main() {
  await clearDatabase();

  await seedUsers();
  await seedTeams();
  await seedMemberships();
  await seedTasks();
  await seedApiKeys();

  printSeedInfo();
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
