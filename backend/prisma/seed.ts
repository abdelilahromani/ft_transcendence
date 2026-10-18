import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient,
  TaskStatus,
  TeamRole,
} from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to seed the database");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const ids = {
  users: {
    owner: "10000000-0000-4000-8000-000000000001",
    developer: "10000000-0000-4000-8000-000000000002",
    designer: "10000000-0000-4000-8000-000000000003",
  },
  teams: {
    platform: "20000000-0000-4000-8000-000000000001",
    product: "20000000-0000-4000-8000-000000000002",
    maintenance: "20000000-0000-4000-8000-000000000003",
  },
  tasks: {
    nginx: "30000000-0000-4000-8000-000000000001",
    taskList: "30000000-0000-4000-8000-000000000002",
    validation: "30000000-0000-4000-8000-000000000003",
    documentation: "30000000-0000-4000-8000-000000000004",
    filtering: "30000000-0000-4000-8000-000000000005",
    cleanup: "30000000-0000-4000-8000-000000000006",
  },
} as const;

async function main() {
  await prisma.$transaction(async (tx) => {
    const users = [
      {
        id: ids.users.owner,
        username: "seed_owner",
        email: "owner.seed@teamroom.local",
      },
      {
        id: ids.users.developer,
        username: "seed_developer",
        email: "developer.seed@teamroom.local",
      },
      {
        id: ids.users.designer,
        username: "seed_designer",
        email: "designer.seed@teamroom.local",
      },
    ];

    for (const user of users) {
      await tx.user.upsert({
        where: { id: user.id },
        update: {
          username: user.username,
          email: user.email,
        },
        create: user,
      });
    }

    const teams = [
      {
        id: ids.teams.platform,
        name: "Platform Team",
        description: "Infrastructure and backend development",
        createdById: ids.users.owner,
      },
      {
        id: ids.teams.product,
        name: "Product Team",
        description: "Frontend and product development",
        createdById: ids.users.owner,
      },
      {
        id: ids.teams.maintenance,
        name: "Maintenance Team",
        description: "Maintenance and cleanup work",
        createdById: ids.users.designer,
      },
    ];

    for (const team of teams) {
      await tx.team.upsert({
        where: { id: team.id },
        update: {
          name: team.name,
          description: team.description,
          createdById: team.createdById,
        },
        create: team,
      });
    }

    const memberships = [
      {
        teamId: ids.teams.platform,
        userId: ids.users.owner,
        role: TeamRole.OWNER,
      },
      {
        teamId: ids.teams.platform,
        userId: ids.users.developer,
        role: TeamRole.MEMBER,
      },
      {
        teamId: ids.teams.product,
        userId: ids.users.owner,
        role: TeamRole.OWNER,
      },
      {
        teamId: ids.teams.product,
        userId: ids.users.designer,
        role: TeamRole.MEMBER,
      },
      {
        teamId: ids.teams.maintenance,
        userId: ids.users.designer,
        role: TeamRole.OWNER,
      },
    ];

    for (const membership of memberships) {
      await tx.teamMember.upsert({
        where: {
          teamId_userId: {
            teamId: membership.teamId,
            userId: membership.userId,
          },
        },
        update: { role: membership.role },
        create: membership,
      });
    }

    const tasks = [
      {
        id: ids.tasks.nginx,
        title: "Setup Nginx",
        description: "Configure Nginx as reverse proxy for TeamRoom",
        status: TaskStatus.TODO,
        deadline: new Date("2026-10-20T18:00:00Z"),
        teamId: ids.teams.platform,
        assigneeId: ids.users.developer,
        createdById: ids.users.owner,
      },
      {
        id: ids.tasks.taskList,
        title: "Build task list page",
        description: "Create the task list interface for TeamRoom",
        status: TaskStatus.IN_PROGRESS,
        deadline: new Date("2026-10-22T15:30:00Z"),
        teamId: ids.teams.platform,
        assigneeId: ids.users.developer,
        createdById: ids.users.owner,
      },
      {
        id: ids.tasks.validation,
        title: "Fix backend validation",
        description: "Improve validation for task create and update endpoints",
        status: TaskStatus.TODO,
        deadline: new Date("2026-10-25T12:00:00Z"),
        teamId: ids.teams.platform,
        assigneeId: ids.users.developer,
        createdById: ids.users.owner,
      },
      {
        id: ids.tasks.documentation,
        title: "Write API documentation",
        description: "Document the task endpoints and expected request bodies",
        status: TaskStatus.DONE,
        deadline: new Date("2026-10-18T10:00:00Z"),
        teamId: ids.teams.product,
        assigneeId: ids.users.owner,
        createdById: ids.users.designer,
      },
      {
        id: ids.tasks.filtering,
        title: "Add task filtering",
        description: "Support filtering tasks by status",
        status: TaskStatus.IN_PROGRESS,
        deadline: new Date("2026-10-19T16:00:00Z"),
        teamId: ids.teams.product,
        assigneeId: ids.users.owner,
        createdById: ids.users.designer,
      },
      {
        id: ids.tasks.cleanup,
        title: "Clean old test data",
        description: null,
        status: TaskStatus.DONE,
        deadline: null,
        teamId: ids.teams.maintenance,
        assigneeId: null,
        createdById: ids.users.designer,
      },
    ];

    for (const task of tasks) {
      const { id, ...data } = task;

      await tx.task.upsert({
        where: { id },
        update: data,
        create: task,
      });
    }
  });

  console.log("Seed completed: 3 users, 3 teams and 6 tasks are ready");
}

main()
  .catch((error: unknown) => {
    console.error("Seed failed", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
