import { PrismaClient, Role, ProposalStatus, MilestonePhase } from '@prisma/client';
import { Octokit } from '@octokit/rest';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const octokit = new Octokit({ auth: process.env.GITHUB_PAT });

async function ensureGitHubRepo(repoName: string, files: Array<{ path: string; content: string; msg: string }>) {
  const { data: authUser } = await octokit.users.getAuthenticated();
  const owner = authUser.login;

  let repoData: any;
  try {
    const existing = await octokit.repos.get({ owner, repo: repoName });
    repoData = existing.data;
    console.log(`GitHub repo already exists: ${repoData.full_name}`);
  } catch {
    const created = await octokit.repos.createForAuthenticatedUser({
      name: repoName,
      description: 'Demo FYP Project Repository managed by FYP Governance Portal',
      private: true,
      auto_init: true,
    });
    repoData = created.data;
    console.log(`Created GitHub repo: ${repoData.full_name}`);
  }

  for (const f of files) {
    try {
      await octokit.repos.createOrUpdateFileContents({
        owner,
        repo: repoName,
        path: f.path,
        message: f.msg,
        content: Buffer.from(f.content).toString('base64'),
      });
      console.log(`  Committed ${f.path} to ${repoName}`);
    } catch (e: any) {
      // Ignore if file already exists without sha
      console.log(`  Skipped ${f.path} (${e.status || 'exists'})`);
    }
  }

  return repoData;
}

async function main() {
  console.log('Seeding 2 full demo FYP projects...');
  const passwordHash = await bcrypt.hash('fyp123456', 10);

  const supervisor = await prisma.user.findUnique({ where: { email: 'supervisor@uni.edu' } });
  const supId = supervisor?.id || null;

  // Ensure 4 students
  const s1 = await prisma.user.upsert({
    where: { email: 'student1@uni.edu' },
    update: { supervisorId: supId },
    create: { name: 'Ali Khan (FYP Member 1)', email: 'student1@uni.edu', passwordHash, role: Role.FYP_MEMBER, supervisorId: supId },
  });
  const s2 = await prisma.user.upsert({
    where: { email: 'student2@uni.edu' },
    update: { supervisorId: supId },
    create: { name: 'Sara Ahmed (FYP Member 2)', email: 'student2@uni.edu', passwordHash, role: Role.FYP_MEMBER, supervisorId: supId },
  });
  const s3 = await prisma.user.upsert({
    where: { email: 'student3@uni.edu' },
    update: { supervisorId: supId },
    create: { name: 'Zainab Raza (FYP Member 3)', email: 'student3@uni.edu', passwordHash, role: Role.FYP_MEMBER, supervisorId: supId },
  });
  const s4 = await prisma.user.upsert({
    where: { email: 'student4@uni.edu' },
    update: { supervisorId: supId },
    create: { name: 'Bilal Tariq (FYP Member 4)', email: 'student4@uni.edu', passwordHash, role: Role.FYP_MEMBER, supervisorId: supId },
  });

  // 1. Demo Project 1: Smart Campus AI Attendance
  const ghRepo1 = await ensureGitHubRepo('fyp-demo-smart-campus-ai', [
    { path: 'src/face_recognition.py', content: '# Face Recognition Module\nprint("Initializing attendance camera...")\n', msg: 'feat: add face recognition pipeline' },
    { path: 'docs/SRS_Summary.md', content: '# Smart Campus AI Attendance\nAutomated classroom attendance using CCTV & edge AI.\n', msg: 'docs: add SRS summary' },
  ]);

  let group1 = await prisma.fypGroup.findFirst({ where: { name: 'Smart Campus AI Attendance' } });
  if (!group1) {
    group1 = await prisma.fypGroup.create({
      data: {
        name: 'Smart Campus AI Attendance',
        leaderId: s1.id,
        members: { connect: [{ id: s1.id }, { id: s2.id }] },
      },
    });
  }
  await prisma.user.updateMany({ where: { id: { in: [s1.id, s2.id] } }, data: { groupId: group1.id } });

  await prisma.repository.upsert({
    where: { groupId: group1.id },
    update: {},
    create: {
      name: ghRepo1.name,
      fullName: ghRepo1.full_name,
      githubRepoId: BigInt(ghRepo1.id),
      htmlUrl: ghRepo1.html_url,
      cloneUrl: ghRepo1.clone_url,
      description: 'Smart Campus AI Attendance System',
      isPrivate: true,
      groupId: group1.id,
    },
  });

  // 2. Demo Project 2: Blockchain Academic Credentials
  const ghRepo2 = await ensureGitHubRepo('fyp-demo-blockchain-credentials', [
    { path: 'contracts/DegreeVerify.sol', content: '// SPDX-License-Identifier: MIT\npragma solidity ^0.8.0;\ncontract DegreeVerify {}\n', msg: 'feat: add DegreeVerify smart contract' },
    { path: 'README.md', content: '# Blockchain Academic Credentials\nTamper-proof university degree verification.\n', msg: 'docs: update project README' },
  ]);

  let group2 = await prisma.fypGroup.findFirst({ where: { name: 'Blockchain Academic Credentials' } });
  if (!group2) {
    group2 = await prisma.fypGroup.create({
      data: {
        name: 'Blockchain Academic Credentials',
        leaderId: s3.id,
        members: { connect: [{ id: s3.id }, { id: s4.id }] },
      },
    });
  }
  await prisma.user.updateMany({ where: { id: { in: [s3.id, s4.id] } }, data: { groupId: group2.id } });

  await prisma.repository.upsert({
    where: { groupId: group2.id },
    update: {},
    create: {
      name: ghRepo2.name,
      fullName: ghRepo2.full_name,
      githubRepoId: BigInt(ghRepo2.id),
      htmlUrl: ghRepo2.html_url,
      cloneUrl: ghRepo2.clone_url,
      description: 'Blockchain Academic Credentials Verification',
      isPrivate: true,
      groupId: group2.id,
    },
  });

  // Add Proposals
  if ((await prisma.proposal.count({ where: { groupId: group1.id } })) === 0) {
    await prisma.proposal.create({
      data: {
        title: 'Smart Campus AI Attendance',
        abstract: 'Real-time facial recognition attendance system integrated with university LMS.',
        domain: 'AI / Computer Vision',
        objectives: '1. 98% face detection accuracy. 2. Automated LMS sync.',
        status: ProposalStatus.APPROVED,
        committeeNotes: 'Strong scope. Approved for SRS phase.',
        groupId: group1.id,
      },
    });
  }
  if ((await prisma.proposal.count({ where: { groupId: group2.id } })) === 0) {
    await prisma.proposal.create({
      data: {
        title: 'Blockchain Academic Credentials',
        abstract: 'Decentralized degree & transcript verification using Ethereum smart contracts.',
        domain: 'Blockchain / Web3',
        objectives: '1. Zero-trust verification portal. 2. QR-based instant audit.',
        status: ProposalStatus.SUBMITTED,
        groupId: group2.id,
      },
    });
  }

  // Add Phase Submissions
  if ((await prisma.phaseSubmission.count({ where: { groupId: group1.id } })) === 0) {
    await prisma.phaseSubmission.create({
      data: {
        phase: MilestonePhase.SRS,
        title: 'SRS v1.0 - Smart Campus AI',
        docType: 'SRS',
        fileUrl: ghRepo1.html_url,
        similarityScore: 11,
        plagiarismStatus: 'PASSED',
        groupId: group1.id,
      },
    });
  }

  // Add Defense Schedule
  if ((await prisma.defenseSchedule.count({ where: { groupId: group1.id } })) === 0) {
    await prisma.defenseSchedule.create({
      data: {
        title: 'Mid-Term Defense Evaluation',
        scheduledAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
        room: 'Seminar Hall A',
        panelNames: 'Dr. Kamran, Prof. Tariq',
        groupId: group1.id,
      },
    });
  }

  console.log('Demo projects seeded successfully in GitHub & Neon DB!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
