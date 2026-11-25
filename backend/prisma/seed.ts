import "dotenv/config";
import { createHash } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client";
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
  lina: {
    id: "44444444-4444-4444-8444-444444444444",
    username: "lina",
    email: "lina@teamroom.test",
    globalRole: "USER" as const,
    apiKey: "tr_test_lina_123456789",
    avatarUrl: "https://i.imgur.com/qlJCHwr.png",
  },
  omar: {
    id: "55555555-5555-4555-8555-555555555555",
    username: "omar",
    email: "omar@teamroom.test",
    globalRole: "USER" as const,
    apiKey: "tr_test_omar_123456789",
    avatarUrl: "https://i.imgur.com/qlJCHwr.png",
  },
  nour: {
    id: "66666666-6666-4666-8666-666666666666",
    username: "nour",
    email: "nour@teamroom.test",
    globalRole: "ADMIN" as const,
    apiKey: "tr_test_nour_123456789",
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
    teamId: teams.teamRoom.id,
    userId: users.lina.id,
    role: "MANAGER" as const,
  },
  {
    teamId: teams.teamRoom.id,
    userId: users.omar.id,
    role: "MEMBER" as const,
  },
  {
    teamId: teams.teamRoom.id,
    userId: users.nour.id,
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
    teamId: teams.school.id,
    userId: users.lina.id,
    role: "MEMBER" as const,
  },
  {
    teamId: teams.school.id,
    userId: users.omar.id,
    role: "MANAGER" as const,
  },
  {
    teamId: teams.sideProject.id,
    userId: users.adam.id,
    role: "OWNER" as const,
  },
];
const tasks: Prisma.TaskCreateManyInput[] = [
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
  {
    title: "Member status update - Omar",
    description: "Omar should update status, but not title or assignee.",
    status: "TODO" as const,
    deadline: daysFromToday(3),
    teamId: teams.teamRoom.id,
    assigneeId: users.omar.id,
    createdById: users.ayoub.id,
  },
  {
    title: "Member cannot edit - Omar",
    description: "Omar can view this task but cannot edit or delete it.",
    status: "IN_PROGRESS" as const,
    deadline: daysFromToday(6),
    teamId: teams.teamRoom.id,
    assigneeId: users.sara.id,
    createdById: users.lina.id,
  },
  {
    title: "Manager assignment - Lina",
    description: "Test manager permissions inside TeamRoom Dev.",
    status: "TODO" as const,
    deadline: daysFromToday(1),
    teamId: teams.teamRoom.id,
    assigneeId: users.lina.id,
    createdById: users.ayoub.id,
  },
  {
    title: "Admin account task - Nour",
    description:
      "Check global ADMIN behavior separately from team MEMBER role.",
    status: "TODO" as const,
    deadline: daysFromToday(14),
    teamId: teams.teamRoom.id,
    assigneeId: users.nour.id,
    createdById: users.ayoub.id,
  },
  {
    title: "School project manager test - Omar",
    description: "Omar is MANAGER here but MEMBER in TeamRoom Dev.",
    status: "IN_PROGRESS" as const,
    deadline: daysFromToday(2),
    teamId: teams.school.id,
    assigneeId: users.ayoub.id,
    createdById: users.sara.id,
  },
];
// Extra sample tasks for testing pagination, search, and every filter.
const sampleTitles = [
  "Implement login form",
  "Fix sidebar navigation",
  "Design dashboard cards",
  "Add profile settings",
  "Review pull requests",
  "Improve API error messages",
  "Test task permissions",
  "Optimize database queries",
  "Create notification panel",
  "Add keyboard shortcuts",
  "Fix mobile layout",
  "Write integration tests",
  "Update project README",
  "Implement team invitations",
  "Build member directory",
  "Add avatar upload",
  "Improve accessibility",
  "Create activity feed",
  "Fix pagination controls",
  "Add search suggestions",
  "Write deployment guide",
  "Review security headers",
  "Build registration form",
  "Improve loading states",
  "Add form validation",
  "Test deadline filtering",
  "Create task details page",
  "Fix timezone display",
  "Implement password reset",
  "Refactor task components",
  "Prepare sprint presentation",
  "Research authentication options",
  "Create database diagram",
  "Practice TypeScript exercises",
  "Finish networking assignment",
  "Review school project code",
  "Build video upload page",
  "Design landing page",
  "Optimize image loading",
  "Add dark mode toggle",
  "Fix broken links",
  "Write unit tests",
  "Implement file downloads",
  "Improve table sorting",
  "Test responsive design",
  "Set up CI pipeline",
  "Add audit logs",
  "Document database schema",
  "Fix browser compatibility",
  "Prepare release checklist",
  "Improve empty states",
  "Check API rate limits",
  "Add task notifications",
  "Review UI components",
];
const sampleTeams = [teams.teamRoom, teams.school, teams.sideProject];
const sampleStatuses = ["TODO", "IN_PROGRESS", "DONE"] as const;
const deadlineOffsets = [-21, -7, -2, 1, 3, 6, 14, 30, null];
function daysFromToday(days: number) {
  const date = new Date();
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}
sampleTitles.forEach((title, index) => {
  const selectedTeam = sampleTeams[index % sampleTeams.length];
  const offset = deadlineOffsets[index % deadlineOffsets.length];
  // Only assign users who belong to the selected team.
  const availableUsers =
    selectedTeam.id === teams.teamRoom.id
      ? [
          users.ayoub,
          users.sara,
          users.adam,
          users.lina,
          users.omar,
          users.nour,
        ]
      : selectedTeam.id === teams.school.id
        ? [users.ayoub, users.sara, users.lina, users.omar]
        : [users.adam];
  tasks.push({
    title,
    description:
      index % 6 === 0 ? null : `Complete and review: ${title.toLowerCase()}`,
    status: sampleStatuses[Math.floor(index / 3) % sampleStatuses.length],
    deadline: offset === null ? null : daysFromToday(offset),
    teamId: selectedTeam.id,
    assigneeId:
      index % 8 === 0
        ? null
        : availableUsers[Math.floor(index / 3) % availableUsers.length].id,
    createdById:
      selectedTeam.id === teams.teamRoom.id
        ? users.ayoub.id
        : selectedTeam.id === teams.school.id
          ? users.sara.id
          : users.adam.id,
  });
});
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
  console.log(`Seed completed: ${tasks.length} tasks created`);
  console.log("\nDev login password: Teamroom123$");
  console.log("\nMock users (global role):");
  for (const user of Object.values(users)) {
    console.log(`${user.username} (${user.globalRole}): ${user.email}`);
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
