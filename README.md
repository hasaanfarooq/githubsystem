# FYP Git Governance Portal

A full-stack Next.js academic portal designed for university Final Year Projects (FYP) with strict Role-Based Access Control (RBAC), multi-student teams (2 to 4 members), milestone deadline code-freezing, supervisor rubric evaluation, weekly meeting diaries, and direct GitHub integration via Octokit and Neon PostgreSQL.

---

## 🚀 Setup Instructions on Another PC

### Prerequisites
- **Node.js**: v18.18.0 or later (v20+ recommended)
- **npm** or **pnpm** / **yarn**

### 1. Extract and Install Dependencies
Open your terminal in the extracted folder:

```bash
npm install
```

### 2. Environment Variables (.env)
The `.env` file is already included with your Neon PostgreSQL database and GitHub Personal Access Token:

```env
DATABASE_URL="postgresql://user:password@your-neon-host.neon.tech/neondb?sslmode=require"
GITHUB_PAT="ghp_your_github_personal_access_token_here"
JWT_SECRET="your_secure_jwt_secret_key"
NEXT_PUBLIC_APP_NAME="FYP Git Governance Portal"
```

### 3. Generate Prisma Client
Generate the type-safe Prisma client for your local environment:

```bash
npx prisma generate
```

### 4. Run the Development Server
```bash
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** in your browser.

---

## 🔑 Default Accounts (Pre-Seeded)

| Role | Email | Password | Details |
| :--- | :--- | :--- | :--- |
| **FYP Member 1 (Student)** | `student1@uni.edu` | `fyp123456` | Group leader / member |
| **FYP Member 2 (Student)** | `student2@uni.edu` | `fyp123456` | Group partner |
| **Project Supervisor** | `supervisor@uni.edu` | `fyp123456` | Analytics, Rubrics & Diary |
| **University Head (Admin)** | `head@uni.edu` | `fyp123456` | Full Control & Account Creator |

---

## 🌟 Core Features Included

1. **FYP Group Hub (2 to 4 Members)**:
   - Group leader creates the project group and provisions 1 single shared private GitHub repository.
   - Leader invites group partners by university email address.
   - Max 4 members strictly enforced.

2. **Milestone Scheduling & Automatic Git Commit Freezing**:
   - Supervisors/Admin can schedule phases (`Proposal Defense`, `Mid-Term Evaluation`, `Final Code Freeze`).
   - Automatically queries GitHub API and freezes the exact Git Commit SHA at evaluation time.

3. **Accreditation Rubric Grading (100 Points)**:
   - Code Quality (25 pts), Git Consistency (25 pts), Documentation (25 pts), Presentation & Defense (25 pts).
   - Public remarks for students + confidential internal department notes.

4. **Supervisor Analytics & Contribution Breakdown**:
   - Analyzes commit history to show percentage contributed per member (e.g., 60% vs 40%).
   - Bar charts & donut graphs powered by Recharts.

5. **Meeting Minutes & Deliverables Diary**:
   - Official records of weekly progress meetings, verified deliverables, and action items.

6. **Web Code Push & Terminal Setup**:
   - Students can commit and push directly from the browser or use local terminal git commands.
