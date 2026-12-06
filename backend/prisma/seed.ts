import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import argon2 from "argon2";
import "dotenv/config";
import { accountEmailSchema } from "../src/validators/auth.validator";

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DATABASE_URL!,
  }),
});

async function main() {
  const configuredEmail = accountEmailSchema.safeParse(process.env.SYSTEM_ADMIN_EMAIL);
  const password = process.env.SYSTEM_ADMIN_PASSWORD;

  if (!configuredEmail.success) {
    throw new Error("SYSTEM_ADMIN_EMAIL must be a valid email");
  }
  const email = configuredEmail.data;

  if (!password || password.length < 8) {
    throw new Error("SYSTEM_ADMIN_PASSWORD must have at least 8 characters");
  }

  const id = "66666666-6666-4666-8666-666666666666";

  const otherAdmins = await prisma.user.count({
    where: {
      globalRole: "SUPER_ADMIN",
      NOT: { id },
    },
  });

  if (otherAdmins > 0) {
    throw new Error("Another superadmin already exists");
  }

  const passwordHash = await argon2.hash(password);

  await prisma.user.upsert({
    where: { id },
    update: {
      email,
      passwordHash,
      globalRole: "SUPER_ADMIN",
    },
    create: {
      id,
      username: "Admin",
      email,
      passwordHash,
      globalRole: "SUPER_ADMIN",
    },
  });

  console.log("Superadmin ready:", email);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
