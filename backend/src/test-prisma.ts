import { prisma } from "./utils/prisma.js";

async function main() {
  await prisma.$connect();
  console.log("Prisma connected successfully");

  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});