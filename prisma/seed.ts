import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding initial users...');

  const passwordHash = await bcrypt.hash('fyp123456', 10);

  // 1. Uni Head (Admin)
  const uniHead = await prisma.user.upsert({
    where: { email: 'head@uni.edu' },
    update: {},
    create: {
      name: 'Dr. Arshad (Head of Department)',
      email: 'head@uni.edu',
      passwordHash,
      role: Role.UNI_HEAD,
    },
  });

  // 2. Supervisor
  const supervisor = await prisma.user.upsert({
    where: { email: 'supervisor@uni.edu' },
    update: {},
    create: {
      name: 'Prof. Tariq (Supervisor)',
      email: 'supervisor@uni.edu',
      passwordHash,
      role: Role.SUPERVISOR,
    },
  });

  // 3. FYP Members assigned to Supervisor
  await prisma.user.upsert({
    where: { email: 'student1@uni.edu' },
    update: { supervisorId: supervisor.id },
    create: {
      name: 'Ali Khan (FYP Member 1)',
      email: 'student1@uni.edu',
      passwordHash,
      role: Role.FYP_MEMBER,
      supervisorId: supervisor.id,
    },
  });

  await prisma.user.upsert({
    where: { email: 'student2@uni.edu' },
    update: { supervisorId: supervisor.id },
    create: {
      name: 'Sara Ahmed (FYP Member 2)',
      email: 'student2@uni.edu',
      passwordHash,
      role: Role.FYP_MEMBER,
      supervisorId: supervisor.id,
    },
  });

  // 4. Panel / Committee Member
  await prisma.user.upsert({
    where: { email: 'panel@uni.edu' },
    update: {},
    create: {
      name: 'Dr. Kamran (Panel Member)',
      email: 'panel@uni.edu',
      passwordHash,
      role: Role.PANEL_MEMBER,
    },
  });

  console.log('Seeding finished successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
