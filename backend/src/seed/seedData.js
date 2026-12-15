const fs = require('fs');
const path = require('path');
const dayjs = require('dayjs');

const User = require('../models/User');
const Client = require('../models/Client');
const Team = require('../models/Team');
const Project = require('../models/Project');
const Task = require('../models/Task');
const TaskDependency = require('../models/TaskDependency');
const ProjectMilestone = require('../models/ProjectMilestone');
const Deliverable = require('../models/Deliverable');
const DeliverableVersion = require('../models/DeliverableVersion');
const Review = require('../models/Review');
const Comment = require('../models/Comment');
const Notification = require('../models/Notification');
const ActivityLog = require('../models/ActivityLog');
const OrganizationSettings = require('../models/OrganizationSettings');
const { ROLES } = require('../config/constants');
const { addWorkingDays, snapToWorkingDay } = require('../services/schedulingEngine');
const { uploadDir } = require('../middleware/upload');

function writeDemoAssetFile(storedFileName, contentText) {
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  const fullPath = path.join(uploadDir, storedFileName);
  fs.writeFileSync(fullPath, contentText, 'utf8');
  return {
    fullPath,
    size: Buffer.byteLength(contentText, 'utf8'),
  };
}

async function seedDatabase({ clearExisting = false } = {}) {
  if (clearExisting) {
    await Promise.all([
      User.deleteMany({}),
      Client.deleteMany({}),
      Team.deleteMany({}),
      Project.deleteMany({}),
      Task.deleteMany({}),
      TaskDependency.deleteMany({}),
      ProjectMilestone.deleteMany({}),
      Deliverable.deleteMany({}),
      DeliverableVersion.deleteMany({}),
      Review.deleteMany({}),
      Comment.deleteMany({}),
      Notification.deleteMany({}),
      ActivityLog.deleteMany({}),
      OrganizationSettings.deleteMany({}),
    ]);
  }

  await OrganizationSettings.create({
    organizationName: 'CreativeTech Studios',
    tagline: 'Enterprise Digital Production & Interactive Engineering',
    defaultWorkingDays: [1, 2, 3, 4, 5],
    defaultDailyHours: 8,
    overloadThresholdPercent: 90,
    maxFileSizeMB: 50,
    requireClientApproval: true,
    emailNotificationsEnabled: false,
  });

  // 1. Create 1 Super Admin, 2 PMs, 3 Team Leads, 10 Team Members
  const superAdmin = await User.create({
    name: 'Elena Vance',
    email: 'admin@creativetech.studio',
    password: 'Password@123',
    role: ROLES.SUPER_ADMIN,
    department: 'Executive',
    designation: 'Chief Production Officer',
    skills: ['Portfolio Strategy', 'Studio Operations', 'Resource Governance'],
    avatarColor: '#6366f1',
    weeklyCapacityHours: 40,
  });

  const pm1 = await User.create({
    name: 'Marcus Sterling',
    email: 'marcus.pm@creativetech.studio',
    password: 'Password@123',
    role: ROLES.PROJECT_MANAGER,
    department: 'Production Management',
    designation: 'Senior Producer',
    skills: ['Agile Production', 'Critical Path Scheduling', 'Client Delivery'],
    avatarColor: '#0ea5e9',
    weeklyCapacityHours: 40,
  });

  const pm2 = await User.create({
    name: 'Priya Nair',
    email: 'priya.pm@creativetech.studio',
    password: 'Password@123',
    role: ROLES.PROJECT_MANAGER,
    department: 'Production Management',
    designation: 'Technical Project Manager',
    skills: ['Game Pipeline', 'Software Delivery', 'Risk Management'],
    avatarColor: '#06b6d4',
    weeklyCapacityHours: 40,
  });

  const lead3D = await User.create({
    name: 'Liam Thorne',
    email: 'liam.lead@creativetech.studio',
    password: 'Password@123',
    role: ROLES.TEAM_LEAD,
    department: '3D & Animation',
    designation: 'Lead 3D & Animation Director',
    skills: ['Blender', 'Maya', 'Unreal Engine', 'LookDev'],
    avatarColor: '#8b5cf6',
    weeklyCapacityHours: 40,
  });

  const leadVideo = await User.create({
    name: 'Sofia Alvarez',
    email: 'sofia.lead@creativetech.studio',
    password: 'Password@123',
    role: ROLES.TEAM_LEAD,
    department: 'Video & Post',
    designation: 'Post-Production Lead',
    skills: ['After Effects', 'DaVinci Resolve', 'Compositing', 'VFX'],
    avatarColor: '#ec4899',
    weeklyCapacityHours: 40,
  });

  const leadTech = await User.create({
    name: 'Devon Brooks',
    email: 'devon.lead@creativetech.studio',
    password: 'Password@123',
    role: ROLES.TEAM_LEAD,
    department: 'Software & XR',
    designation: 'Principal Interactive Architect',
    skills: ['React', 'Three.js', 'WebXR', 'Unity', 'Node.js'],
    avatarColor: '#10b981',
    weeklyCapacityHours: 40,
  });

  const memberSpecs = [
    { name: 'Aria Chen', email: 'aria@creativetech.studio', dept: '3D & Animation', desig: 'Senior 3D Modeller', skills: ['ZBrush', 'Substance Painter', 'Topology'], color: '#f59e0b' },
    { name: 'Noah Patel', email: 'noah@creativetech.studio', dept: '3D & Animation', desig: 'Character Rigger & Animator', skills: ['Maya', 'Rigging', 'Keyframing'], color: '#84cc16' },
    { name: 'Zoe Kim', email: 'zoe@creativetech.studio', dept: '3D & Animation', desig: 'Lighting & Shader Artist', skills: ['Arnold', 'Redshift', 'USD'], color: '#a855f7' },
    { name: 'Lucas Meyer', email: 'lucas@creativetech.studio', dept: 'Video & Post', desig: 'Motion Graphics Artist', skills: ['Cinema 4D', 'After Effects'], color: '#f43f5e' },
    { name: 'Hannah Wright', email: 'hannah@creativetech.studio', dept: 'Video & Post', desig: 'Senior Video Editor', skills: ['Premiere Pro', 'Color Grading'], color: '#fb7185' },
    { name: 'Ethan Cole', email: 'ethan@creativetech.studio', dept: 'Video & Post', desig: 'Sound & VFX Designer', skills: ['Nuke', 'Pro Tools', 'Spatial Audio'], color: '#e11d48' },
    { name: 'Maya Lin', email: 'maya@creativetech.studio', dept: 'Software & XR', desig: 'Senior UI/UX Designer', skills: ['Figma', 'Design Systems', 'Prototyping'], color: '#14b8a6' },
    { name: 'Omar Hassan', email: 'omar@creativetech.studio', dept: 'Software & XR', desig: 'XR / Unity Engineer', skills: ['C#', 'Unity', 'WebGL', 'Shaders'], color: '#3b82f6' },
    { name: 'Chloe Dubois', email: 'chloe@creativetech.studio', dept: 'Software & XR', desig: 'Full-Stack Engineer', skills: ['React', 'TypeScript', 'GraphQL'], color: '#2563eb' },
    { name: 'Ryan Park', email: 'ryan@creativetech.studio', dept: 'Software & XR', desig: 'QA & Build Automation Engineer', skills: ['Playwright', 'CI/CD', 'Performance'], color: '#0284c7' },
  ];

  const teamMembers = [];
  for (const m of memberSpecs) {
    const u = await User.create({
      name: m.name,
      email: m.email,
      password: 'Password@123',
      role: ROLES.TEAM_MEMBER,
      department: m.dept,
      designation: m.desig,
      skills: m.skills,
      avatarColor: m.color,
      weeklyCapacityHours: 40,
      availability: 'Available',
    });
    teamMembers.push(u);
  }

  // 2. Create 3 Clients + Client User Accounts
  const clients = await Client.insertMany([
    {
      name: 'Victor Hawthorne',
      companyName: 'NexGen Robotics',
      email: 'victor@nexgenrobotics.io',
      phone: '+1 (415) 890-3341',
      address: '450 Mission St, San Francisco, CA',
      contactPerson: 'Victor Hawthorne',
      industry: 'Robotics & Spatial Computing',
      status: 'Active',
    },
    {
      name: 'Camille Laurent',
      companyName: 'Aurora Entertainment',
      email: 'camille@auroraent.tv',
      phone: '+1 (310) 555-0192',
      address: '9200 Sunset Blvd, Los Angeles, CA',
      contactPerson: 'Camille Laurent',
      industry: 'Streaming & Animation',
      status: 'Active',
    },
    {
      name: 'Kenji Takahashi',
      companyName: 'Valkyrie Interactive',
      email: 'kenji@valkyrie.games',
      phone: '+1 (206) 442-8810',
      address: '1201 3rd Ave, Seattle, WA',
      contactPerson: 'Kenji Takahashi',
      industry: 'AAA Gaming',
      status: 'Active',
    },
  ]);

  const clientUsers = [];
  for (const c of clients) {
    const cu = await User.create({
      name: c.name,
      email: c.email,
      password: 'Password@123',
      role: ROLES.CLIENT,
      department: 'Client',
      designation: `${c.companyName} Reviewer`,
      clientProfile: c._id,
      avatarColor: '#64748b',
    });
    c.userAccount = cu._id;
    await c.save();
    clientUsers.push(cu);
  }

  // 3. Create 3 Production Teams
  const team3D = await Team.create({
    name: '3D & Animation Studio',
    department: '3D & Animation',
    description: 'High-poly modelling, rigging, PBR texturing, and real-time animation.',
    lead: lead3D._id,
    members: [lead3D._id, teamMembers[0]._id, teamMembers[1]._id, teamMembers[2]._id],
  });

  const teamVideo = await Team.create({
    name: 'Motion & Post-Production',
    department: 'Video & Post',
    description: 'Editorial, compositing, color grading, and final render finishing.',
    lead: leadVideo._id,
    members: [leadVideo._id, teamMembers[3]._id, teamMembers[4]._id, teamMembers[5]._id],
  });

  const teamTech = await Team.create({
    name: 'Interactive & Software Engineering',
    department: 'Software & XR',
    description: 'UI/UX systems, WebXR experiences, Unreal/Unity pipelines, and full-stack apps.',
    lead: leadTech._id,
    members: [leadTech._id, teamMembers[6]._id, teamMembers[7]._id, teamMembers[8]._id, teamMembers[9]._id],
  });

  const baseStart = snapToWorkingDay(dayjs().subtract(21, 'day').toDate());

  // 4. Create 4 Projects
  const project1 = await Project.create({
    code: 'CYB-101',
    name: 'CyberForge XR Product Launch',
    description:
      'End-to-end 3D product twin, interactive WebXR showcase, and hero launch animation for NexGen Robotics.',
    client: clients[0]._id,
    category: 'Immersive Technology',
    startDate: baseStart,
    expectedCompletionDate: addWorkingDays(baseStart, 42),
    baselineCompletionDate: addWorkingDays(baseStart, 40),
    budget: 245000,
    projectManager: pm1._id,
    assignedTeams: [team3D._id, teamVideo._id, teamTech._id],
    assignedMembers: [lead3D._id, leadVideo._id, leadTech._id, ...teamMembers.map((m) => m._id)],
    priority: 'Critical',
    status: 'Active',
    createdBy: superAdmin._id,
  });

  const project2 = await Project.create({
    code: 'SOL-202',
    name: 'Solaris Animated Series Trailer',
    description:
      '90-second theatrical CG teaser trailer with character look-dev, cloth sim, and Dolby Atmos mastering.',
    client: clients[1]._id,
    category: 'Animation',
    startDate: addWorkingDays(baseStart, -5),
    expectedCompletionDate: addWorkingDays(baseStart, 30),
    baselineCompletionDate: addWorkingDays(baseStart, 30),
    budget: 180000,
    projectManager: pm1._id,
    assignedTeams: [team3D._id, teamVideo._id],
    assignedMembers: [lead3D._id, leadVideo._id, teamMembers[0]._id, teamMembers[1]._id, teamMembers[3]._id, teamMembers[4]._id],
    priority: 'High',
    status: 'In Review',
    createdBy: pm1._id,
  });

  const project3 = await Project.create({
    code: 'VAL-303',
    name: 'Valkyrie Real-Time Game Environment',
    description:
      'Modular sci-fi citadel biome in Unreal Engine 5 with Nanite assets, shader library, and optimization.',
    client: clients[2]._id,
    category: 'Game Development',
    startDate: addWorkingDays(baseStart, 2),
    expectedCompletionDate: addWorkingDays(baseStart, 38),
    baselineCompletionDate: addWorkingDays(baseStart, 38),
    budget: 310000,
    projectManager: pm2._id,
    assignedTeams: [team3D._id, teamTech._id],
    assignedMembers: [lead3D._id, leadTech._id, teamMembers[0]._id, teamMembers[2]._id, teamMembers[7]._id, teamMembers[9]._id],
    priority: 'High',
    status: 'Active',
    createdBy: pm2._id,
  });

  const project4 = await Project.create({
    code: 'NEO-404',
    name: 'NeoCommerce Design System & Portal',
    description:
      'Enterprise UI/UX component kit in Figma and production React storefront configurator.',
    client: clients[0]._id,
    category: 'Software Development',
    startDate: addWorkingDays(baseStart, -30),
    expectedCompletionDate: addWorkingDays(baseStart, -2),
    baselineCompletionDate: addWorkingDays(baseStart, -2),
    budget: 95000,
    projectManager: pm2._id,
    assignedTeams: [teamTech._id],
    assignedMembers: [leadTech._id, teamMembers[6]._id, teamMembers[8]._id, teamMembers[9]._id],
    priority: 'Medium',
    status: 'Completed',
    createdBy: pm2._id,
  });

  // 5. Generate >= 104 tasks with structured dependency DAGs
  const allTasks = [];
  const allDeps = [];

  // Helper to build a rich DAG for a project
  async function createProjectTasks({
    project,
    count,
    prefix,
    teamsPool,
    membersPool,
    startAnchor,
    markCompletedCount = 0,
    hasDelayedCriticalT15 = false,
  }) {
    const created = [];
    const phases = [
      'Concept & Architecture',
      'Asset Modelling & Rigging',
      'Core Production & Shaders',
      'Integration & Compositing',
      'QA, Client Review & Delivery',
    ];

    for (let i = 1; i <= count; i++) {
      const phaseIdx = Math.min(4, Math.floor(((i - 1) / count) * 5));
      const team = teamsPool[(i - 1) % teamsPool.length];
      const assignee = membersPool[(i - 1) % membersPool.length];

      // Create realistic staggered schedule along chains
      const chainIndex = Math.floor((i - 1) / 3); // ~3 parallel tracks
      const startOff = chainIndex * 3;
      const durDays = i % 5 === 0 ? 4 : i % 2 === 0 ? 3 : 2;
      const tStart = addWorkingDays(startAnchor, startOff);
      const tDue = addWorkingDays(tStart, durDays - 1);

      let status = 'To Do';
      if (i <= markCompletedCount) {
        status = 'Completed';
      } else if (hasDelayedCriticalT15 && i === 15) {
        status = 'Blocked';
      } else if (i <= markCompletedCount + 4) {
        status = 'In Progress';
      } else if (i === markCompletedCount + 5) {
        status = 'Review';
      } else if (i === markCompletedCount + 6) {
        status = 'Changes Requested';
      } else if (i > count - 4) {
        status = 'Backlog';
      }

      const priority =
        (hasDelayedCriticalT15 && i === 15) || i % 7 === 0
          ? 'Critical'
          : i % 3 === 0
          ? 'High'
          : i % 2 === 0
          ? 'Medium'
          : 'Low';

      const taskTitle =
        hasDelayedCriticalT15 && i === 15
          ? 'Core Rigging & Kinematics Pipeline (Critical Bottleneck)'
          : `${phases[phaseIdx]} — Workstream #${i}`;

      const task = await Task.create({
        taskCode: `${prefix}-T${i}`,
        title: taskTitle,
        description: `Production deliverable task ${prefix}-T${i} under ${phases[phaseIdx]} for ${project.name}.`,
        project: project._id,
        assignedTo: assignee._id,
        assignedTeam: team._id,
        priority,
        status,
        startDate: tStart,
        dueDate: tDue,
        baselineStartDate: tStart,
        baselineDueDate: tDue,
        estimatedHours: durDays * 6 + (hasDelayedCriticalT15 && i === 15 ? 12 : 0),
        actualHours: status === 'Completed' ? durDays * 6 : status === 'In Progress' ? 8 : 0,
        delayDays: hasDelayedCriticalT15 && i === 15 ? 5 : 0,
        isMilestone: i % 10 === 0 || i === count,
        createdBy: project.projectManager,
        completedAt: status === 'Completed' ? tDue : null,
        history: [
          {
            field: 'created',
            oldValue: null,
            newValue: status,
            changedBy: project.projectManager,
          },
        ],
      });

      created.push(task);
      allTasks.push(task);
    }

    // Connect DAG dependencies so T15 in Project 1 sits right on a critical chain feeding downstream tasks!
    const depPairs = [];
    for (let i = 4; i <= created.length; i++) {
      // Connect sequentially along 3 tracks (i depends on i-3)
      depPairs.push([created[i - 1]._id, created[i - 4]._id]);
      // Cross-team convergence every 6th task
      if (i % 6 === 0 && i >= 7) {
        depPairs.push([created[i - 1]._id, created[i - 5]._id]);
      }
    }

    // Ensure T15 has clear multi-hop critical downstream chain in Project 1
    if (hasDelayedCriticalT15 && created.length >= 30) {
      // Make sure T18 -> T21 -> T24 -> T27 -> T30 -> T33 -> T35 all chain cleanly (already connected by i-3!)
      // Add cross-link from T15 to T17 as well for rich direct + indirect fan-out
      depPairs.push([created[16]._id, created[14]._id]);
    }

    const seen = new Set();
    for (const [succ, pred] of depPairs) {
      const key = `${succ}_${pred}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const dep = await TaskDependency.create({
        project: project._id,
        task: succ,
        dependsOn: pred,
        lagDays: 0,
      });
      allDeps.push(dep);
    }

    return created;
  }

  const p1Tasks = await createProjectTasks({
    project: project1,
    count: 35,
    prefix: 'CYB',
    teamsPool: [team3D, teamVideo, teamTech],
    membersPool: teamMembers,
    startAnchor: project1.startDate,
    markCompletedCount: 11,
    hasDelayedCriticalT15: true,
  });

  const p2Tasks = await createProjectTasks({
    project: project2,
    count: 25,
    prefix: 'SOL',
    teamsPool: [team3D, teamVideo],
    membersPool: teamMembers.slice(0, 6),
    startAnchor: project2.startDate,
    markCompletedCount: 14,
  });

  const p3Tasks = await createProjectTasks({
    project: project3,
    count: 24,
    prefix: 'VAL',
    teamsPool: [team3D, teamTech],
    membersPool: [teamMembers[0], teamMembers[2], teamMembers[6], teamMembers[7], teamMembers[8], teamMembers[9]],
    startAnchor: project3.startDate,
    markCompletedCount: 6,
  });

  const p4Tasks = await createProjectTasks({
    project: project4,
    count: 22,
    prefix: 'NEO',
    teamsPool: [teamTech],
    membersPool: teamMembers.slice(6, 10),
    startAnchor: project4.startDate,
    markCompletedCount: 22,
  });

  // Ensure Project 1 has an explicit overdue task & delayed critical T15 date
  const t15 = p1Tasks[14];
  t15.startDate = addWorkingDays(dayjs().toDate(), -7);
  t15.dueDate = addWorkingDays(dayjs().toDate(), -2);
  t15.baselineStartDate = t15.startDate;
  t15.baselineDueDate = t15.dueDate;
  t15.description =
    'CRITICAL DELAYED TASK (T15): Rigging & kinematics solver hit geometry bottleneck (+5 days delay impact). Use Delay Impact Analysis to evaluate downstream cascade.';
  await t15.save();

  // 6. Milestones
  await ProjectMilestone.insertMany([
    {
      project: project1._id,
      title: 'M1: High-Poly 3D Twin Freeze',
      description: 'All CAD & NURBS surfaces converted to clean PBR topology.',
      dueDate: addWorkingDays(project1.startDate, 12),
      status: 'Approved',
      approvedBy: pm1._id,
      approvedAt: dayjs().subtract(5, 'day').toDate(),
      linkedTasks: [p1Tasks[8]._id, p1Tasks[9]._id],
    },
    {
      project: project1._id,
      title: 'M2: Interactive XR Rig & Animation Lock',
      description: 'Kinematics pipeline and WebXR interaction state machine ready for review.',
      dueDate: addWorkingDays(project1.startDate, 24),
      status: 'In Progress',
      linkedTasks: [p1Tasks[14]._id, p1Tasks[20]._id],
    },
    {
      project: project1._id,
      title: 'M3: Final Launch Master Delivery',
      description: '4K launch video, WebXR bundle, and client sign-off.',
      dueDate: project1.expectedCompletionDate,
      status: 'Pending',
      linkedTasks: [p1Tasks[34]._id],
    },
    {
      project: project2._id,
      title: 'M1: Animatic & Voice Lock',
      dueDate: addWorkingDays(project2.startDate, 10),
      status: 'Approved',
      approvedBy: pm1._id,
      approvedAt: dayjs().subtract(8, 'day').toDate(),
      linkedTasks: [p2Tasks[9]._id],
    },
    {
      project: project3._id,
      title: 'M1: Modular Citadel Greybox',
      dueDate: addWorkingDays(project3.startDate, 14),
      status: 'In Progress',
      linkedTasks: [p3Tasks[9]._id],
    },
  ]);

  // 7. Deliverables with multi-version history (v1 -> v2 -> v3) + actual files on disk
  const deliv1 = await Deliverable.create({
    title: 'Product_Animation',
    baseName: 'Product_Animation',
    description: 'Hero 3D product reveal animation sequence for CyberForge XR.',
    project: project1._id,
    task: p1Tasks[12]._id,
    uploadedBy: teamMembers[1]._id,
    currentVersion: 3,
    status: 'Team Lead Approved',
  });

  const v1File = writeDemoAssetFile(
    'demo_Product_Animation_v1.mp4',
    'ProFlow Demo Asset Placeholder - Product_Animation_v1.mp4 (Initial blocking pass)'
  );
  const v2File = writeDemoAssetFile(
    'demo_Product_Animation_v2.mp4',
    'ProFlow Demo Asset Placeholder - Product_Animation_v2.mp4 (Updated camera arcs and spline timing)'
  );
  const v3File = writeDemoAssetFile(
    'demo_Product_Animation_v3.mp4',
    'ProFlow Demo Asset Placeholder - Product_Animation_v3.mp4 (Final lighting & motion blur pass)'
  );

  const dv1 = await DeliverableVersion.create({
    deliverable: deliv1._id,
    project: project1._id,
    versionNumber: 1,
    versionedFileName: 'Product_Animation_v1.mp4',
    originalFileName: 'Product_Animation.mp4',
    storedFileName: 'demo_Product_Animation_v1.mp4',
    filePath: v1File.fullPath,
    mimeType: 'video/mp4',
    fileSize: 18420480,
    fileCategory: 'video',
    description: 'Initial camera blocking and low-res viewport playblast',
    uploadedBy: teamMembers[1]._id,
    isApproved: false,
    createdAt: dayjs().subtract(6, 'day').toDate(),
  });

  const dv2 = await DeliverableVersion.create({
    deliverable: deliv1._id,
    project: project1._id,
    versionNumber: 2,
    versionedFileName: 'Product_Animation_v2.mp4',
    originalFileName: 'Product_Animation.mp4',
    storedFileName: 'demo_Product_Animation_v2.mp4',
    filePath: v2File.fullPath,
    mimeType: 'video/mp4',
    fileSize: 24910200,
    fileCategory: 'video',
    description: 'Addressed Team Lead pacing notes on frames 120-280',
    uploadedBy: teamMembers[1]._id,
    isApproved: false,
    createdAt: dayjs().subtract(3, 'day').toDate(),
  });

  const dv3 = await DeliverableVersion.create({
    deliverable: deliv1._id,
    project: project1._id,
    versionNumber: 3,
    versionedFileName: 'Product_Animation_v3.mp4',
    originalFileName: 'Product_Animation.mp4',
    storedFileName: 'demo_Product_Animation_v3.mp4',
    filePath: v3File.fullPath,
    mimeType: 'video/mp4',
    fileSize: 31240960,
    fileCategory: 'video',
    description: 'Final specular rim lighting & 60fps render for PM final sign-off',
    uploadedBy: teamMembers[1]._id,
    isApproved: false,
    createdAt: dayjs().subtract(1, 'day').toDate(),
  });

  // Second Deliverable (3D model)
  const deliv2 = await Deliverable.create({
    title: 'CyberForge_Chassis_Model',
    baseName: 'CyberForge_Chassis_Model',
    description: 'Optimized GLB/FBX robotic chassis assembly with 4K PBR maps.',
    project: project1._id,
    task: p1Tasks[8]._id,
    uploadedBy: teamMembers[0]._id,
    currentVersion: 2,
    status: 'Final Approved',
  });

  const m1File = writeDemoAssetFile(
    'demo_CyberForge_Chassis_v1.glb',
    'ProFlow Demo 3D Asset - CyberForge_Chassis_Model_v1.glb'
  );
  const m2File = writeDemoAssetFile(
    'demo_CyberForge_Chassis_v2.glb',
    'ProFlow Demo 3D Asset - CyberForge_Chassis_Model_v2.glb (LOD0 + UV packed)'
  );

  await DeliverableVersion.create({
    deliverable: deliv2._id,
    project: project1._id,
    versionNumber: 1,
    versionedFileName: 'CyberForge_Chassis_Model_v1.glb',
    originalFileName: 'CyberForge_Chassis.glb',
    storedFileName: 'demo_CyberForge_Chassis_v1.glb',
    filePath: m1File.fullPath,
    mimeType: 'model/gltf-binary',
    fileSize: 12450110,
    fileCategory: 'model3d',
    description: 'Base CAD decimation pass',
    uploadedBy: teamMembers[0]._id,
    isApproved: false,
    createdAt: dayjs().subtract(9, 'day').toDate(),
  });

  const m2v = await DeliverableVersion.create({
    deliverable: deliv2._id,
    project: project1._id,
    versionNumber: 2,
    versionedFileName: 'CyberForge_Chassis_Model_v2.glb',
    originalFileName: 'CyberForge_Chassis.glb',
    storedFileName: 'demo_CyberForge_Chassis_v2.glb',
    filePath: m2File.fullPath,
    mimeType: 'model/gltf-binary',
    fileSize: 14820400,
    fileCategory: 'model3d',
    description: 'Clean quad topology + baked normal maps',
    uploadedBy: teamMembers[0]._id,
    isApproved: true,
    createdAt: dayjs().subtract(5, 'day').toDate(),
  });

  deliv2.approvedVersion = m2v._id;
  deliv2.finalApprovedBy = pm1._id;
  deliv2.finalApprovedAt = dayjs().subtract(4, 'day').toDate();
  await deliv2.save();

  // Third Deliverable (Solaris Trailer Pending Team Lead Review)
  const deliv3 = await Deliverable.create({
    title: 'Solaris_Teaser_Cut',
    baseName: 'Solaris_Teaser_Cut',
    description: '90s teaser rough cut with temp SFX.',
    project: project2._id,
    task: p2Tasks[14]._id,
    uploadedBy: teamMembers[4]._id,
    currentVersion: 1,
    status: 'In Review',
  });

  const s1File = writeDemoAssetFile(
    'demo_Solaris_Teaser_Cut_v1.mp4',
    'ProFlow Demo Video - Solaris_Teaser_Cut_v1.mp4'
  );
  const s1v = await DeliverableVersion.create({
    deliverable: deliv3._id,
    project: project2._id,
    versionNumber: 1,
    versionedFileName: 'Solaris_Teaser_Cut_v1.mp4',
    originalFileName: 'Solaris_Teaser.mp4',
    storedFileName: 'demo_Solaris_Teaser_Cut_v1.mp4',
    filePath: s1File.fullPath,
    mimeType: 'video/mp4',
    fileSize: 42100000,
    fileCategory: 'video',
    description: 'Initial assembly cut for post-production lead review',
    uploadedBy: teamMembers[4]._id,
    isApproved: false,
  });

  // 8. Reviews
  await Review.insertMany([
    {
      deliverable: deliv1._id,
      version: dv1._id,
      project: project1._id,
      stage: 'team_lead',
      reviewer: lead3D._id,
      decision: 'Changes Requested',
      feedback: 'Ease out the camera dolly between frames 120 and 280; hero silhouette needs sharper contrast.',
      decidedAt: dayjs().subtract(5, 'day').toDate(),
    },
    {
      deliverable: deliv1._id,
      version: dv2._id,
      project: project1._id,
      stage: 'team_lead',
      reviewer: lead3D._id,
      decision: 'Changes Requested',
      feedback: 'Motion curve feels great! Add subtle rim light on metallic joints for final render.',
      decidedAt: dayjs().subtract(2, 'day').toDate(),
    },
    {
      deliverable: deliv1._id,
      version: dv3._id,
      project: project1._id,
      stage: 'team_lead',
      reviewer: lead3D._id,
      decision: 'Approved',
      feedback: 'Approved by 3D Lead — clean lighting and silhouette.',
      decidedAt: dayjs().subtract(12, 'hour').toDate(),
    },
    {
      deliverable: deliv1._id,
      version: dv3._id,
      project: project1._id,
      stage: 'project_manager',
      decision: 'Pending',
    },
    {
      deliverable: deliv2._id,
      version: m2v._id,
      project: project1._id,
      stage: 'project_manager',
      reviewer: pm1._id,
      decision: 'Approved',
      feedback: 'Verified LOD budget under 120k tris. Approved for XR integration.',
      decidedAt: dayjs().subtract(4, 'day').toDate(),
    },
    {
      deliverable: deliv3._id,
      version: s1v._id,
      project: project2._id,
      stage: 'team_lead',
      decision: 'Pending',
    },
  ]);

  // 9. Comments on critical delayed task T15
  await Comment.insertMany([
    {
      project: project1._id,
      task: t15._id,
      author: teamMembers[1]._id,
      content: 'Inverse kinematics solver is clipping on the secondary actuator. Estimating a 5-day fix with Maya Python script.',
    },
    {
      project: project1._id,
      task: t15._id,
      author: lead3D._id,
      content: 'Flagged for PM Delay Impact Analysis before we shift downstream shading and WebXR integration tasks.',
    },
  ]);

  // 10. Notifications
  await Notification.insertMany([
    {
      recipient: pm1._id,
      type: 'dependency_delayed',
      title: 'Critical Task Delayed: CYB-T15',
      message: 'CYB-T15 "Core Rigging & Kinematics Pipeline" is blocked and overdue. Run Delay Impact Analysis.',
      link: `/timeline?project=${project1._id}`,
      entityType: 'Task',
      entityId: t15._id,
      isRead: false,
    },
    {
      recipient: pm1._id,
      type: 'deliverable_uploaded',
      title: 'Awaiting PM Final Approval',
      message: 'Product_Animation_v3.mp4 was approved by Team Lead and awaits your final sign-off.',
      link: '/reviews',
      entityType: 'Deliverable',
      entityId: deliv1._id,
      isRead: false,
    },
    {
      recipient: superAdmin._id,
      type: 'task_overdue',
      title: 'Overdue Critical Task Alert',
      message: 'CYB-T15 in CyberForge XR Product Launch is past its baseline due date.',
      link: `/timeline?project=${project1._id}`,
      entityType: 'Task',
      entityId: t15._id,
      isRead: false,
    },
    {
      recipient: leadVideo._id,
      type: 'deliverable_uploaded',
      title: 'New Deliverable for Review',
      message: 'Hannah Wright uploaded Solaris_Teaser_Cut_v1.mp4 for Team Lead review.',
      link: '/reviews',
      entityType: 'Deliverable',
      entityId: deliv3._id,
      isRead: false,
    },
  ]);

  // 11. Activity Logs
  await ActivityLog.insertMany([
    {
      actor: superAdmin._id,
      action: 'PROJECT_CREATED',
      entityType: 'Project',
      entityId: project1._id,
      project: project1._id,
      details: 'Created project "CyberForge XR Product Launch" (Immersive Technology)',
      createdAt: dayjs().subtract(14, 'day').toDate(),
    },
    {
      actor: teamMembers[0]._id,
      action: 'DELIVERABLE_APPROVED',
      entityType: 'Deliverable',
      entityId: deliv2._id,
      project: project1._id,
      details: 'CyberForge_Chassis_Model_v2.glb passed Final PM Approval',
      createdAt: dayjs().subtract(4, 'day').toDate(),
    },
    {
      actor: teamMembers[1]._id,
      action: 'VERSION_SUBMITTED',
      entityType: 'DeliverableVersion',
      entityId: dv3._id,
      project: project1._id,
      details: 'Uploaded Product_Animation_v3.mp4 (v3) for "Product_Animation"',
      createdAt: dayjs().subtract(1, 'day').toDate(),
    },
    {
      actor: lead3D._id,
      action: 'DELIVERABLE_APPROVED',
      entityType: 'Review',
      entityId: deliv1._id,
      project: project1._id,
      details: 'Liam Thorne approved "Product_Animation" (team_lead stage)',
      createdAt: dayjs().subtract(12, 'hour').toDate(),
    },
    {
      actor: teamMembers[1]._id,
      action: 'TASK_STATUS_UPDATED',
      entityType: 'Task',
      entityId: t15._id,
      project: project1._id,
      details: 'Marked CYB-T15 "Core Rigging & Kinematics Pipeline" as Blocked (5-day delay risk)',
      createdAt: dayjs().subtract(3, 'hour').toDate(),
    },
  ]);

  console.log(
    `Seeded CreativeTech Studios: 16 internal users + 3 client users, 3 clients, 3 teams, 4 projects, ${allTasks.length} tasks, ${allDeps.length} dependencies.`
  );
}

async function seedIfEmpty() {
  const userCount = await User.countDocuments();
  if (userCount === 0) {
    console.log('Database empty — seeding CreativeTech Studios demo dataset...');
    await seedDatabase({ clearExisting: false });
  }
}

module.exports = {
  seedDatabase,
  seedIfEmpty,
};
