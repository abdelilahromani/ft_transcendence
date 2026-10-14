import "dotenv/config";
import { createHash } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({
  adapter,
});

// Fixed UUIDs make the seed predictable and easy to test.
const users = {
  ayoub: "11111111-1111-4111-8111-111111111111",
  sara: "22222222-2222-4222-8222-222222222222",
  adam: "33333333-3333-4333-8333-333333333333",
};

const teams = {
  teamRoom: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  school: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  sideProject: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
};

// Mock raw API keys.
// The DB will only contain their hashes.
const mockApiKeys = {
  ayoub: "tr_test_ayoub_123456789",
  sara: "tr_test_sara_123456789",
};

function hashApiKey(rawKey: string) {
  return createHash("sha256").update(rawKey).digest("hex");
}

async function main() {
  // Delete dependent records first because of foreign keys.
  await prisma.apiKey.deleteMany();
  await prisma.task.deleteMany();
  await prisma.teamMember.deleteMany();
  await prisma.team.deleteMany();
  await prisma.user.deleteMany();

  // --------------------------------------------------
  // USERS
  // --------------------------------------------------

  await prisma.user.createMany({
    data: [
      {
        id: users.ayoub,
        username: "ayoub",
        email: "ayoub@teamroom.test",
        globalRole: "USER",
      },
      {
        id: users.sara,
        username: "sara",
        email: "sara@teamroom.test",
        globalRole: "USER",
      },
      {
        id: users.adam,
        username: "adam",
        email: "adam@teamroom.test",
        globalRole: "USER",
      },
    ],
  });

  // --------------------------------------------------
  // TEAMS
  // --------------------------------------------------

  await prisma.team.createMany({
    data: [
      {
        id: teams.teamRoom,
        name: "TeamRoom Dev",
        description: "Main TeamRoom development team",
        createdById: users.ayoub,
      },
      {
        id: teams.school,
        name: "School Project",
        description: "Mock school project team",
        createdById: users.sara,
      },
      {
        id: teams.sideProject,
        name: "Side Project",
        description: "Small side-project team",
        createdById: users.adam,
      },
    ],
  });

  // --------------------------------------------------
  // TEAM MEMBERS
  // --------------------------------------------------

  await prisma.teamMember.createMany({
    data: [
      // TeamRoom Dev
      {
        teamId: teams.teamRoom,
        userId: users.ayoub,
        role: "OWNER",
      },
      {
        teamId: teams.teamRoom,
        userId: users.sara,
        role: "MEMBER",
      },
      {
        teamId: teams.teamRoom,
        userId: users.adam,
        role: "MEMBER",
      },

      // School Project
      {
        teamId: teams.school,
        userId: users.sara,
        role: "OWNER",
      },
      {
        teamId: teams.school,
        userId: users.ayoub,
        role: "MEMBER",
      },

      // Side Project
      {
        teamId: teams.sideProject,
        userId: users.adam,
        role: "OWNER",
      },
    ],
  });

  // --------------------------------------------------
  // TASKS
  // --------------------------------------------------

  await prisma.task.createMany({
    data: [
      {
        title: "Setup Nginx",
        description: "Configure Nginx as reverse proxy for TeamRoom",
        status: "TODO",
        deadline: new Date("2026-10-20T18:00:00Z"),
        teamId: teams.teamRoom,
        assigneeId: users.sara,
        createdById: users.ayoub,
      },
      {
        title: "Build task list page",
        description: "Create the task list interface for TeamRoom",
        status: "IN_PROGRESS",
        deadline: new Date("2026-10-22T15:30:00Z"),
        teamId: teams.teamRoom,
        assigneeId: users.adam,
        createdById: users.ayoub,
      },
      {
        title: "Fix backend validation",
        description: "Improve validation for task create and update endpoints",
        status: "TODO",
        deadline: new Date("2026-10-25T12:00:00Z"),
        teamId: teams.teamRoom,
        assigneeId: users.sara,
        createdById: users.ayoub,
      },
      {
        title: "Write API documentation",
        description: "Document task endpoints and expected request bodies",
        status: "DONE",
        deadline: new Date("2026-10-18T10:00:00Z"),
        teamId: teams.school,
        assigneeId: users.ayoub,
        createdById: users.sara,
      },
      {
        title: "Add task filtering",
        description: "Support filtering tasks by status",
        status: "IN_PROGRESS",
        deadline: new Date("2026-10-19T16:00:00Z"),
        teamId: teams.school,
        assigneeId: users.ayoub,
        createdById: users.sara,
      },
      {
        title: "Clean old test data",
        description: null,
        status: "DONE",
        deadline: null,
        teamId: teams.sideProject,
        assigneeId: null,
        createdById: users.adam,
      },
    ],
  });

  // --------------------------------------------------
  // API KEYS
  // --------------------------------------------------

  await prisma.apiKey.createMany({
    data: [
      {
        userId: users.ayoub,
        keyHash: hashApiKey(mockApiKeys.ayoub),
      },
      {
        userId: users.sara,
        keyHash: hashApiKey(mockApiKeys.sara),
      },
    ],
  });

  console.log("Seed completed");

  console.log("\nMock users:");
  console.log(`Ayoub: ${users.ayoub}`);
  console.log(`Sara:  ${users.sara}`);
  console.log(`Adam:  ${users.adam}`);

  console.log("\nMock API keys:");
  console.log(`Ayoub: ${mockApiKeys.ayoub}`);
  console.log(`Sara:  ${mockApiKeys.sara}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
