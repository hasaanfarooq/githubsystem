import { PrismaClient, Role, ProposalStatus, RequestStatus } from '@prisma/client';
import { Octokit } from '@octokit/rest';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const octokit = new Octokit({ auth: process.env.GITHUB_PAT });

async function getOrCreateGitHubRepo(repoName: string) {
  const { data: authUser } = await octokit.users.getAuthenticated();
  const owner = authUser.login;
  try {
    const existing = await octokit.repos.get({ owner, repo: repoName });
    return existing.data;
  } catch {
    const created = await octokit.repos.createForAuthenticatedUser({
      name: repoName,
      description: 'IU FYP Project Repository',
      private: true,
      auto_init: true,
    });
    return created.data;
  }
}

async function main() {
  console.log('1. Deleting all existing database records...');
  await prisma.notification.deleteMany();
  await prisma.submissionComment.deleteMany();
  await prisma.phaseSubmission.deleteMany();
  await prisma.panelScore.deleteMany();
  await prisma.defenseSchedule.deleteMany();
  await prisma.commitFeedback.deleteMany();
  await prisma.meetingLog.deleteMany();
  await prisma.milestoneGrade.deleteMany();
  await prisma.milestone.deleteMany();
  await prisma.proposal.deleteMany();
  await prisma.supervisorRequest.deleteMany();
  await prisma.repository.deleteMany();
  await prisma.fypGroup.deleteMany();
  await prisma.user.deleteMany();

  console.log('2. Seeding 1 FYP Head, 1 Admin, 6 Supervisors, and 30 Students...');
  const passwordHash = await bcrypt.hash('fyp123456', 10);

  const fypHead = await prisma.user.create({
    data: {
      name: 'Dr. Arshad (FYP Head)',
      email: 'head@uni.edu',
      passwordHash,
      role: Role.FYP_HEAD,
      session: 'Fall 2026',
    },
  });

  await prisma.user.create({
    data: {
      name: 'System Admin',
      email: 'admin@uni.edu',
      passwordHash,
      role: Role.ADMIN,
      session: 'Fall 2026',
    },
  });

  const supervisorNames = [
    'Prof. Tariq Mahmood',
    'Dr. Nadia Qureshi',
    'Dr. Kamran Siddiqui',
    'Prof. Ayesha Malik',
    'Dr. Bilal Raza',
    'Dr. Sana Farooq',
  ];

  const supervisors = [];
  for (let i = 0; i < supervisorNames.length; i++) {
    const sup = await prisma.user.create({
      data: {
        name: supervisorNames[i],
        email: `supervisor${i + 1}@uni.edu`,
        passwordHash,
        role: Role.SUPERVISOR,
        session: i < 4 ? 'Fall 2026' : 'Spring 2026',
      },
    });
    supervisors.push(sup);
  }

  const studentNames = [
    'Ali Khan', 'Sara Ahmed', 'Usman Tariq', 'Fatima Zahra',
    'Hamza Raza', 'Zainab Malik', 'Bilal Hassan', 'Ayesha Siddiqui',
    'Omar Farooq', 'Hira Nawaz', 'Saad Mahmood', 'Maryam Javed',
    'Daniyal Sheikh', 'Iqra Naseer', 'Taha Qureshi', 'Noorul Ain',
    'Fahad Mustafa', 'Amna Butt', 'Salman Haider', 'Komal Riaz',
    'Haris Iqbal', 'Mahnoor Aslam', 'Zeeshan Ali', 'Sanaullah Khan',
    'Rida Fatima', 'Waleed Akram', 'Eman Tariq', 'Subhan Nadeem',
    'Laiba Khalid', 'Ahsan Raza',
  ];

  const students = [];
  for (let i = 0; i < 30; i++) {
    const num = String(i + 1).padStart(3, '0');
    const st = await prisma.user.create({
      data: {
        name: studentNames[i],
        email: `student${i + 1}@uni.edu`,
        rollNumber: `BSCS-22-${num}`,
        passwordHash,
        role: Role.FYP_MEMBER,
        session: i < 20 ? 'Fall 2026' : 'Spring 2026',
        supervisorId: supervisors[i % supervisors.length].id,
      },
    });
    students.push(st);
  }

  console.log('3. Seeding 4 FYP Projects (Groups + GitHub Repositories + Proposals)...');
  const projects = [
    {
      groupName: 'Smart Campus AI Attendance',
      repoName: 'fyp-demo-smart-campus-ai',
      session: 'Fall 2026',
      domain: 'AI / Computer Vision',
      abstract: 'Automated classroom attendance using CCTV facial recognition with real-time dashboard.',
      objectives: '1. Face detection pipeline\n2. Live attendance sync\n3. Reporting portal',
      proposalStatus: ProposalStatus.APPROVED,
      memberIndices: [0, 1, 2, 3],
      supervisorIndex: 0,
    },
    {
      groupName: 'Blockchain Academic Verification',
      repoName: 'fyp-demo-blockchain-academic',
      session: 'Fall 2026',
      domain: 'Blockchain / Web3',
      abstract: 'Tamper-proof university degree and transcript verification using smart contracts.',
      objectives: '1. Solidity smart contracts\n2. IPFS document storage\n3. QR verification portal',
      proposalStatus: ProposalStatus.REVISION_REQUIRED,
      memberIndices: [4, 5, 6, 7],
      supervisorIndex: 1,
    },
    {
      groupName: 'Automated Traffic Violation Detection',
      repoName: 'fyp-demo-traffic-violation-ai',
      session: 'Fall 2026',
      domain: 'Deep Learning / IoT',
      abstract: 'Real-time ANPR and helmet/signal violation detection from city traffic feeds.',
      objectives: '1. YOLOv8 vehicle & helmet detection\n2. License plate OCR\n3. Automated challan alerts',
      proposalStatus: ProposalStatus.APPROVED,
      memberIndices: [8, 9, 10],
      supervisorIndex: 2,
    },
    {
      groupName: 'TeleHealth Rural Diagnostics Portal',
      repoName: 'fyp-demo-telehealth-portal',
      session: 'Spring 2026',
      domain: 'Healthcare / Full-Stack',
      abstract: 'Low-bandwidth telemedicine platform with AI symptom triage for rural clinics.',
      objectives: '1. Offline-first patient records\n2. WebRTC doctor consultations\n3. Triage assistant',
      proposalStatus: ProposalStatus.SUBMITTED,
      memberIndices: [11, 12, 13],
      supervisorIndex: 3,
    },
  ];

  for (const proj of projects) {
    const leader = students[proj.memberIndices[0]];
    const sup = supervisors[proj.supervisorIndex];
    const ghRepo = await getOrCreateGitHubRepo(proj.repoName);

    const group = await prisma.fypGroup.create({
      data: {
        name: proj.groupName,
        session: proj.session,
        leaderId: leader.id,
      },
    });

    for (const idx of proj.memberIndices) {
      await prisma.user.update({
        where: { id: students[idx].id },
        data: { groupId: group.id, supervisorId: sup.id },
      });
    }

    await prisma.repository.create({
      data: {
        name: ghRepo.name,
        fullName: ghRepo.full_name,
        githubRepoId: BigInt(ghRepo.id),
        htmlUrl: ghRepo.html_url,
        cloneUrl: ghRepo.clone_url || `${ghRepo.html_url}.git`,
        description: proj.abstract,
        isPrivate: ghRepo.private,
        groupId: group.id,
      },
    });

    await prisma.proposal.create({
      data: {
        title: proj.groupName,
        domain: proj.domain,
        abstract: proj.abstract,
        objectives: proj.objectives,
        status: proj.proposalStatus,
        committeeNotes:
          proj.proposalStatus === ProposalStatus.APPROVED
            ? 'Approved for implementation.'
            : proj.proposalStatus === ProposalStatus.REVISION_REQUIRED
            ? 'Please clarify smart contract gas optimization and resubmit.'
            : null,
        groupId: group.id,
      },
    });

    await prisma.supervisorRequest.create({
      data: {
        group: { connect: { id: group.id } },
        supervisor: { connect: { id: sup.id } },
        student: { connect: { id: leader.id } },
        status: RequestStatus.ACCEPTED,
        message: `Requesting ${sup.name} as FYP supervisor for ${proj.groupName}.`,
      },
    });
  }

  // No milestones are seeded: real deadlines are created by the FYP Head.

  console.log('Done! Seeded: 1 FYP Head, 1 Admin, 6 Supervisors, 30 Students, 4 Projects.');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
