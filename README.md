# ProFlow — Enterprise Project Management & Digital Production Workflow Platform

**ProFlow** is a full-stack enterprise project management, deliverable versioning, review/approval, and DAG critical-path scheduling platform built for creative and technical production studios (**CreativeTech Studios**) across **3D Modelling, Animation, Video Production, Game Development, UI/UX Design, Software Development, and Immersive Technology**.

---

## System Architecture

```mermaid
flowchart LR
    UI["React + Vite + Tailwind CSS\n(14 Functional Modules + Recharts + Gantt)"] -->|REST API + JWT| API["Express.js REST API\n(RBAC + Multer + Validation)"]
    UI <-->|WebSocket JWT Auth| IO["Socket.IO Real-Time Engine\n(Notifications & Live Updates)"]
    API --> IO
    API --> ENG["DAG Scheduling & Delay Impact Engine\n(Topological Sort + CPM Forward/Backward Pass)"]
    API --> DB["MongoDB + Mongoose ODM\n(14 Schemas + Indexes)"]
    API --> STORE["Asset Storage\n(Local Disk / Cloudinary)"]
    API --> MAIL["Nodemailer SMTP\n(Optional Email Alerts)"]
```

---

## Core Features Implemented

1. **Authentication & Role-Based Access Control (RBAC)**
   - JWT authentication with bcrypt password hashing (`bcryptjs`).
   - Five enforced roles: **Super Admin**, **Project Manager**, **Team Lead**, **Developer / Designer / Artist**, and **Client / Reviewer**.
   - Protected React routes, backend role authorization middleware, and project/file-level access guards.
2. **Client & Project Management**
   - Full Client directory with contact profiles and linked project history.
   - Full Project lifecycle (`Planning` → `Active` → `On Hold` → `In Review` → `Completed` → `Cancelled`), multi-team allocation, milestones with PM approval, search & filters.
3. **Team & Workload Management**
   - Team creation, Team Lead assignment, employee skills & availability tracking, capacity utilization bars, and automatic overload alerts (`>= 90%` capacity or `>= 8` active tasks).
4. **Comprehensive Task Management & Interactive Kanban Board**
   - Task creation, assignment, priorities (`Low`, `Medium`, `High`, `Critical`), statuses (`Backlog`, `To Do`, `In Progress`, `Review`, `Changes Requested`, `Completed`, `Blocked`), time tracking (`estimatedHours` / `actualHours`), comments, attachments, audit history, and overdue detection.
   - Drag-and-drop 7-column Kanban board synced via `PATCH /api/tasks/:id/status`.
5. **Project Timeline, Gantt Chart & Intelligent Delay Impact Analysis (Advanced Challenge)**
   - Interactive Gantt chart displaying baseline vs. revised task bars, milestones, and critical path highlighting.
   - **DAG Scheduling Engine** (`backend/src/services/schedulingEngine.js`):
     - Prevents circular dependencies via BFS/DFS cycle detection (`wouldCreateCycle`).
     - Performs Kahn's topological sort and working-days-aware forward & backward passes.
     - Computes Earliest/Latest Start & Finish, task slack/float, Critical Path (`slack <= 0`), direct & indirect downstream dependents, affected employees, and a Recommended Execution Plan.
     - **Non-Destructive Simulation Gate**: `POST /api/scheduling/analyze-delay` returns the impact report without mutating the schedule; changes are persisted only when a Project Manager or Super Admin explicitly approves via `POST /api/scheduling/apply-revised-plan`.
6. **File & Asset Management + Deliverable Version Control**
   - Multer uploads supporting Images, Videos, PDFs, 3D Models (`.glb`, `.gltf`, `.fbx`, `.obj`, `.blend`, `.stl`, `.usd`), ZIP archives, and Design files (`.fig`, `.psd`, `.ai`, `.xd`, `.sketch`), with optional Cloudinary storage.
   - Strict permission-checked downloads (`/api/files/download/:versionId`).
   - Non-destructive versioning (`Product_Animation_v1.mp4`, `v2`, `v3`) preserving all prior versions, metadata comparison, and approved version markers.
7. **Multi-Stage Review & Approval Workflow**
   - `Team Member Upload → Team Lead Review → Changes Requested OR Approved → Project Manager Final Approval → Client Sign-off`.
8. **Real-Time Notifications & Activity Logs**
   - Socket.IO live toast notifications, unread counter, notification center, deadline scanner (`POST /api/system/notifications/check-deadlines`), and chronological `ActivityLog` audit trail.
9. **Live Analytics Dashboard**
   - Real MongoDB aggregations powering 8 KPI cards and 7 charts/tables (Completion %, Status, Priority, Monthly Trend, Team Workload, Deadline Performance, Employee Performance) with Date Range, Project, Department, Team, and Status filters.

---

## Database Schema (14 Mongoose Models)

| Model | Purpose & Key Relationships |
|---|---|
| `User` | Studio staff & client accounts, hashed password, role, capacity, `clientProfile -> Client` |
| `Client` | Client company metadata, contact person, `userAccount -> User` |
| `Project` | Category, baseline & expected completion dates, budget, `client -> Client`, `projectManager -> User`, `assignedTeams -> [Team]` |
| `Team` | Department squad, `lead -> User`, `members -> [User]` |
| `Task` | Code, dates, baseline dates, hours, status, priority, history, attachments, `project -> Project`, `assignedTo -> User`, `assignedTeam -> Team` |
| `TaskDependency` | Directed acyclic Finish-to-Start edges (`dependsOn -> Task`, `task -> Task`, `project -> Project`) |
| `ProjectMilestone` | Target & baseline dates, approval metadata, `linkedTasks -> [Task]` |
| `Deliverable` | Logical deliverable header, `currentVersion`, workflow status, `approvedVersion -> DeliverableVersion` |
| `DeliverableVersion` | Immutable file version (`v1`, `v2`, ...), size, category, `uploadedBy -> User` |
| `Review` | Multi-stage review gates (`team_lead`, `project_manager`, `client`), decision, feedback, `reviewer -> User` |
| `Comment` | Task & deliverable discussion comments (`author -> User`) |
| `Notification` | Targeted real-time alerts (`recipient -> User`, read status) |
| `ActivityLog` | Chronological audit trail (`actor -> User`, `project -> Project`) |
| `OrganizationSettings` | Studio working days, overload thresholds, upload limits |

---

## Installation & Running Locally

### Prerequisites
- **Node.js** `>= 20` (tested on `v24.13.0`) and **npm**
- **MongoDB** (optional for local development: if `MONGODB_URI` is unreachable and `USE_IN_MEMORY_DB=auto`, the backend automatically boots an embedded MongoDB instance via `mongodb-memory-server` and seeds CreativeTech Studios demo data)

### 1. Backend Setup
```bash
cd backend
cp .env.example .env
npm install
npm start
```
Backend runs on `http://localhost:5000`.
To explicitly re-seed an external MongoDB database:
```bash
npm run seed
```

### 2. Frontend Setup
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Frontend runs on `http://localhost:5173` (proxying `/api` and `/socket.io` to `http://localhost:5000`).

---

## Development-Only Demo Credentials (CreativeTech Studios)

All demo accounts share the development password: **`Password@123`**

| Role | Name | Email |
|---|---|---|
| Super Admin | Elena Vance | `admin@creativetech.studio` |
| Project Manager | Marcus Sterling | `marcus.pm@creativetech.studio` |
| Project Manager | Priya Nair | `priya.pm@creativetech.studio` |
| Team Lead (3D & Animation) | Liam Thorne | `liam.lead@creativetech.studio` |
| Team Lead (Video & Post) | Sofia Alvarez | `sofia.lead@creativetech.studio` |
| Team Lead (Software & XR) | Devon Brooks | `devon.lead@creativetech.studio` |
| Team Member (Animator) | Noah Patel | `noah@creativetech.studio` |
| Team Member (3D Modeller) | Aria Chen | `aria@creativetech.studio` |
| Client Reviewer (NexGen Robotics) | Victor Hawthorne | `victor@nexgenrobotics.io` |

> **Demo Walkthrough for Advanced Challenge**: Log in as **Marcus Sterling** (`marcus.pm@creativetech.studio`), open **Timeline**, select project **`CYB-101 — CyberForge XR Product Launch`**, keep **`CYB-T15`** selected with `5` working days delay, and click **Analyze Delay Impact**. Inspect the Critical Path, Impacted Tasks, Affected Employees, and Recommended Execution Plan, then click **Approve & Apply Revised Plan** to commit the revised schedule.

---

## API Reference Summary

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/profile`, `PUT /api/auth/password`
- **Users**: `GET /api/users`, `POST /api/users`, `PUT /api/users/:id`, `DELETE /api/users/:id`
- **Clients**: `GET /api/clients`, `GET /api/clients/:id`, `POST /api/clients`, `PUT /api/clients/:id`, `DELETE /api/clients/:id`
- **Projects & Milestones**: `GET /api/projects`, `GET /api/projects/:id`, `POST /api/projects`, `PUT /api/projects/:id`, `DELETE /api/projects/:id`, `POST /api/projects/:id/milestones`, `PATCH /api/projects/milestones/:milestoneId/approve`
- **Teams**: `GET /api/teams`, `POST /api/teams`, `PUT /api/teams/:id`, `DELETE /api/teams/:id`
- **Tasks & Dependencies**: `GET /api/tasks`, `GET /api/tasks/:id`, `POST /api/tasks`, `PUT /api/tasks/:id`, `PATCH /api/tasks/:id/status`, `DELETE /api/tasks/:id`, `POST /api/tasks/:id/dependencies`, `DELETE /api/tasks/:id/dependencies/:depId`, `POST /api/tasks/:id/comments`, `POST /api/tasks/:id/attachments`
- **Files**: `POST /api/files/upload`, `GET /api/files/all`, `GET /api/files/project/:projectId`, `GET /api/files/download/:versionId`
- **Reviews & Deliverables**: `GET /api/reviews/deliverables`, `GET /api/reviews`, `POST /api/reviews`, `PATCH /api/reviews/:id/decision`
- **Scheduling & Delay Impact**: `GET /api/scheduling/critical-path/:projectId`, `POST /api/scheduling/analyze-delay`, `POST /api/scheduling/apply-revised-plan`
- **Analytics**: `GET /api/analytics/dashboard`, `GET /api/analytics/team-workload`
- **System**: `GET /api/system/notifications`, `PATCH /api/system/notifications/:id/read`, `PATCH /api/system/notifications/read-all`, `POST /api/system/notifications/check-deadlines`, `GET /api/system/activity`, `GET /api/system/settings`, `PUT /api/system/settings`

---

## Running Tests

```bash
cd backend
npm test
```

Includes unit tests for the DAG scheduling engine (`tests/schedulingEngine.test.js`) and full HTTP integration tests (`tests/api.test.js`) covering auth, RBAC, Kanban updates, cycle rejection, deliverable versioning, multi-stage approvals, delay impact analysis, and live analytics.

---

## Known Limitations

- **Embedded MongoDB Persistence**: When `USE_IN_MEMORY_DB=auto` falls back to `mongodb-memory-server` (when no external MongoDB server is running), data resets on server restart; configure `MONGODB_URI` to a persistent MongoDB instance for production persistence.
- **Email & Cloud Storage**: Nodemailer email delivery and Cloudinary asset storage require valid SMTP/Cloudinary credentials in `backend/.env`; otherwise, notifications remain in-app via Socket.IO and assets store locally in `backend/uploads/`.
- **Gantt Dependency Lines**: Dependencies are computed and enforced in the DAG engine and surfaced in Task Details and Delay Impact Analysis; the Gantt timeline renders baseline vs. revised bars, milestones, and critical-path badges cleanly without SVG bezier overlays across large task lists.
