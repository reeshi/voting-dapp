import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
  // Create default admin
  const hash = await bcrypt.hash("admin123", 10);
  await prisma.adminUser.upsert({
    where: { email: "admin@voting.local" },
    update: {},
    create: {
      email: "admin@voting.local",
      passwordHash: hash,
    },
  });
  console.log("Admin user created: admin@voting.local / admin123");

  // Create a sample election
  const now = new Date();
  const start = new Date(now.getTime() + 5 * 60 * 1000); // 5 min from now
  const end = new Date(now.getTime() + 2 * 60 * 60 * 1000); // 2 hours from now

  const election = await prisma.election.upsert({
    where: { id: "demo-election-001" },
    update: {},
    create: {
      id: "demo-election-001",
      title: "Student Council President 2026",
      description:
        "Vote for your next student council president. Choose wisely!",
      startTime: start,
      endTime: end,
      status: "DRAFT",
      candidates: {
        create: [
          { candidateIndex: 0, name: "Alice Johnson" },
          { candidateIndex: 1, name: "Bob Smith" },
          { candidateIndex: 2, name: "Carol Williams" },
        ],
      },
    },
  });
  console.log("Demo election created:", election.title);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
