import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import "dotenv/config";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({
  adapter,
});

async function main() {
  await prisma.task.deleteMany();

  await prisma.task.createMany({
    data: [
      {
        title: "Setup Nginx",
        description: "Configure Nginx as reverse proxy for TeamRoom",
        status: "TODO",
        deadline: new Date("2026-10-20T18:00:00Z"),
        teamId: "team_test_123",
        assigneeId: "user_test_456",
        createdById: "user_test_001",
      },
      {
        title: "Build task list page",
        description: "Create the task list interface for TeamRoom",
        status: "IN_PROGRESS",
        deadline: new Date("2026-10-22T15:30:00Z"),
        teamId: "team_test_123",
        assigneeId: "user_test_789",
        createdById: "user_test_001",
      },
      {
        title: "Fix backend validation",
        description: "Improve validation for task create and update endpoints",
        status: "TODO",
        deadline: new Date("2026-10-25T12:00:00Z"),
        teamId: "team_test_123",
        assigneeId: "user_test_456",
        createdById: "user_test_001",
      },
      {
        title: "Write API documentation",
        description: "Document the task endpoints and expected request bodies",
        status: "DONE",
        deadline: new Date("2026-10-18T10:00:00Z"),
        teamId: "team_test_456",
        assigneeId: "user_test_001",
        createdById: "user_test_002",
      },
      {
        title: "Add task filtering",
        description: "Support filtering tasks by status",
        status: "IN_PROGRESS",
        deadline: new Date("2026-10-19T16:00:00Z"),
        teamId: "team_test_456",
        assigneeId: "user_test_001",
        createdById: "user_test_002",
      },
      {
        title: "Clean old test data",
        description: null,
        status: "DONE",
        deadline: null,
        teamId: "team_test_789",
        assigneeId: null,
        createdById: "user_test_003",
      },
    ],
  });

  console.log("Seed completed");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
