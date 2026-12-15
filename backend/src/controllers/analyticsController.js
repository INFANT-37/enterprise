const dayjs = require('dayjs');
const Project = require('../models/Project');
const Task = require('../models/Task');
const Team = require('../models/Team');
const User = require('../models/User');
const Review = require('../models/Review');
const Deliverable = require('../models/Deliverable');
const { ROLES, TASK_STATUSES, PRIORITIES } = require('../config/constants');
const { canAccessProject } = require('../middleware/auth');

exports.getDashboardAnalytics = async (req, res, next) => {
  try {
    const { startDate, endDate, projectId, department, teamId, projectStatus } = req.query;

    const projectQuery = {};
    if (projectId) projectQuery._id = projectId;
    if (projectStatus) projectQuery.status = projectStatus;
    if (req.user.role === ROLES.CLIENT && req.user.clientProfile) {
      projectQuery.client = req.user.clientProfile;
    }

    let projects = await Project.find(projectQuery)
      .populate('client', 'name companyName')
      .populate('assignedTeams', 'name department')
      .lean();

    if (![ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER].includes(req.user.role)) {
      const accessible = [];
      for (const p of projects) {
        if (await canAccessProject(req.user, p, Team, Task)) {
          accessible.push(p);
        }
      }
      projects = accessible;
    }

    if (teamId) {
      projects = projects.filter((p) =>
        (p.assignedTeams || []).some((t) => String(t._id || t) === String(teamId))
      );
    }
    if (department) {
      projects = projects.filter((p) =>
        (p.assignedTeams || []).some((t) => t.department === department)
      );
    }

    const projectIds = projects.map((p) => p._id);

    const taskQuery = { project: { $in: projectIds } };
    if (teamId) taskQuery.assignedTeam = teamId;
    if (startDate || endDate) {
      taskQuery.dueDate = {};
      if (startDate) taskQuery.dueDate.$gte = new Date(startDate);
      if (endDate) taskQuery.dueDate.$lte = new Date(endDate);
    }

    const [tasks, pendingReviewsCount, teams, users] = await Promise.all([
      Task.find(taskQuery)
        .populate('assignedTo', 'name email department designation weeklyCapacityHours')
        .populate('assignedTeam', 'name department')
        .lean(),
      Review.countDocuments({ project: { $in: projectIds }, decision: 'Pending' }),
      Team.find(department ? { department } : {}).lean(),
      User.find({ isActive: true, role: { $ne: ROLES.CLIENT } })
        .select('name email role department designation weeklyCapacityHours')
        .lean(),
    ]);

    const filteredTasks = department
      ? tasks.filter((t) => t.assignedTeam?.department === department || t.assignedTo?.department === department)
      : tasks;

    const now = new Date();
    const totalProjects = projects.length;
    const activeProjects = projects.filter((p) => ['Active', 'In Review', 'Planning'].includes(p.status)).length;
    const completedProjects = projects.filter((p) => p.status === 'Completed').length;

    const totalTasks = filteredTasks.length;
    const completedTasks = filteredTasks.filter((t) => t.status === 'Completed').length;
    const overdueTasks = filteredTasks.filter(
      (t) => t.status !== 'Completed' && new Date(t.dueDate) < now
    ).length;

    // Project completion % chart
    const projectCompletion = projects.map((p) => {
      const pTasks = filteredTasks.filter((t) => String(t.project) === String(p._id));
      const pDone = pTasks.filter((t) => t.status === 'Completed').length;
      const pct = pTasks.length > 0 ? Math.round((pDone / pTasks.length) * 100) : 0;
      const pOverdue = pTasks.filter((t) => t.status !== 'Completed' && new Date(t.dueDate) < now).length;
      return {
        _id: p._id,
        code: p.code,
        name: p.name,
        status: p.status,
        completionPercent: pct,
        totalTasks: pTasks.length,
        completedTasks: pDone,
        overdueTasks: pOverdue,
        expectedCompletionDate: p.expectedCompletionDate,
        baselineCompletionDate: p.baselineCompletionDate,
      };
    });

    // Tasks by status
    const tasksByStatus = TASK_STATUSES.map((status) => ({
      status,
      count: filteredTasks.filter((t) => t.status === status).length,
    }));

    // Tasks by priority
    const tasksByPriority = PRIORITIES.map((priority) => ({
      priority,
      count: filteredTasks.filter((t) => t.priority === priority).length,
    }));

    // Monthly project & task completion trend (last 6 months + next 2 months)
    const monthlyMap = new Map();
    for (let i = -5; i <= 2; i++) {
      const m = dayjs().add(i, 'month').format('YYYY-MM');
      monthlyMap.set(m, {
        month: dayjs().add(i, 'month').format('MMM YYYY'),
        completedTasks: 0,
        scheduledTasks: 0,
        projectsCompleted: 0,
      });
    }
    for (const t of filteredTasks) {
      const dueKey = dayjs(t.dueDate).format('YYYY-MM');
      if (monthlyMap.has(dueKey)) {
        monthlyMap.get(dueKey).scheduledTasks += 1;
      }
      if (t.status === 'Completed' && t.completedAt) {
        const compKey = dayjs(t.completedAt).format('YYYY-MM');
        if (monthlyMap.has(compKey)) {
          monthlyMap.get(compKey).completedTasks += 1;
        }
      }
    }
    for (const p of projects) {
      if (p.status === 'Completed') {
        const pKey = dayjs(p.updatedAt || p.expectedCompletionDate).format('YYYY-MM');
        if (monthlyMap.has(pKey)) {
          monthlyMap.get(pKey).projectsCompleted += 1;
        }
      }
    }
    const monthlyCompletion = Array.from(monthlyMap.values());

    // Team workload distribution
    const teamWorkload = teams.map((team) => {
      const tTasks = filteredTasks.filter((t) => String(t.assignedTeam?._id || t.assignedTeam) === String(team._id));
      const active = tTasks.filter((t) => t.status !== 'Completed');
      const done = tTasks.filter((t) => t.status === 'Completed');
      const estHours = active.reduce((s, t) => s + Number(t.estimatedHours || 0), 0);
      return {
        teamId: team._id,
        name: team.name,
        department: team.department,
        activeTasks: active.length,
        completedTasks: done.length,
        estimatedHours: estHours,
        memberCount: (team.members || []).length,
      };
    });

    // Employee task performance
    const employeePerformance = users
      .filter((u) => !department || u.department === department)
      .map((u) => {
        const uTasks = filteredTasks.filter((t) => String(t.assignedTo?._id || t.assignedTo) === String(u._id));
        const completed = uTasks.filter((t) => t.status === 'Completed');
        const active = uTasks.filter((t) => t.status !== 'Completed');
        const overdue = active.filter((t) => new Date(t.dueDate) < now);
        const onTime = completed.filter(
          (t) => !t.completedAt || new Date(t.completedAt) <= new Date(t.dueDate)
        );
        const activeHours = active.reduce((s, t) => s + Number(t.estimatedHours || 0), 0);
        const capacity = Number(u.weeklyCapacityHours || 40);
        const utilizationPercent = Math.round((activeHours / Math.max(1, capacity)) * 100);

        return {
          userId: u._id,
          name: u.name,
          department: u.department,
          designation: u.designation,
          totalTasks: uTasks.length,
          completedTasks: completed.length,
          activeTasks: active.length,
          overdueTasks: overdue.length,
          onTimeRate: completed.length > 0 ? Math.round((onTime.length / completed.length) * 100) : 100,
          activeHours,
          capacityHours: capacity,
          utilizationPercent,
          isOverloaded: utilizationPercent >= 90 || active.length >= 8,
        };
      })
      .filter((e) => e.totalTasks > 0 || e.activeTasks > 0);

    // Project deadline performance
    const deadlinePerformance = projects.map((p) => {
      const baseline = p.baselineCompletionDate ? new Date(p.baselineCompletionDate) : new Date(p.expectedCompletionDate);
      const current = new Date(p.expectedCompletionDate);
      const varianceDays = Math.round((current - baseline) / (1000 * 60 * 60 * 24));
      const pTasks = filteredTasks.filter((t) => String(t.project) === String(p._id));
      const onTrackTasks = pTasks.filter(
        (t) => t.status === 'Completed' || new Date(t.dueDate) >= now
      ).length;
      return {
        name: p.code || p.name,
        fullName: p.name,
        varianceDays,
        onTrackPercent: pTasks.length > 0 ? Math.round((onTrackTasks / pTasks.length) * 100) : 100,
        overdueCount: pTasks.length - onTrackTasks,
      };
    });

    res.json({
      kpis: {
        totalProjects,
        activeProjects,
        completedProjects,
        totalTasks,
        completedTasks,
        overdueTasks,
        pendingReviews: pendingReviewsCount,
        teamMembers: users.length,
      },
      charts: {
        projectCompletion,
        tasksByStatus,
        tasksByPriority,
        monthlyCompletion,
        teamWorkload,
        employeePerformance,
        deadlinePerformance,
      },
      filtersMeta: {
        departments: [...new Set(teams.map((t) => t.department))],
        teams: teams.map((t) => ({ _id: t._id, name: t.name, department: t.department })),
        projects: projects.map((p) => ({ _id: p._id, name: p.name, code: p.code })),
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.getTeamWorkload = async (req, res, next) => {
  try {
    const [teams, tasks, users] = await Promise.all([
      Team.find().populate('members', 'name email designation department weeklyCapacityHours').lean(),
      Task.find({ status: { $ne: 'Completed' } }).lean(),
      User.find({ isActive: true, role: { $ne: ROLES.CLIENT } }).select('name department designation weeklyCapacityHours').lean(),
    ]);

    const members = users.map((u) => {
      const mTasks = tasks.filter((t) => String(t.assignedTo) === String(u._id));
      const estHours = mTasks.reduce((s, t) => s + Number(t.estimatedHours || 0), 0);
      const utilizationPercent = Math.round((estHours / Math.max(1, u.weeklyCapacityHours || 40)) * 100);
      return {
        ...u,
        activeTasks: mTasks.length,
        estimatedHours: estHours,
        utilizationPercent,
        isOverloaded: utilizationPercent >= 90 || mTasks.length >= 8,
      };
    });

    res.json({ teams, members });
  } catch (err) {
    next(err);
  }
};
