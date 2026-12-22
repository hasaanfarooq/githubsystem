import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const grades = await prisma.milestoneGrade.deleteMany();
  const milestones = await prisma.milestone.deleteMany();
  console.log(`Deleted ${milestones.count} milestones and ${grades.count} milestone grades.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
