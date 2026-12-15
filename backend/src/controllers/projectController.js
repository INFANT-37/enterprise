const Project = require('../models/Project');
const Task = require('../models/Task');
const TaskDependency = require('../models/TaskDependency');
const ProjectMilestone = require('../models/ProjectMilestone');
const Team = require('../models/Team');
const Deliverable = require('../models/Deliverable');
const { ROLES } = require('../config/constants');
const { canAccessProject } = require('../middleware/auth');
const { createBulkNotifications, logActivity } = require('../services/notificationService');

exports.getProjects = async (req, res, next) => {
  try {
    const { status, category, client, search } = req.query;
    const query = {};

    if (status) query.status = status;
    if (category) query.category = category;
    if (client) query.client = client;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    if (req.user.role === ROLES.CLIENT) {
      if (!req.user.clientProfile) return res.json({ projects: [] });
      query.client = req.user.clientProfile;
    }

    const projects = await Project.find(query)
      .populate('client', 'name companyName email')
      .populate('projectManager', 'name email avatarColor designation')
      .populate('assignedTeams', 'name department lead')
      .populate('assignedMembers', 'name email designation avatarColor')
      .sort({ createdAt: -1 })
      .lean();

    // Filter projects by access for Team Lead / Team Member
    const accessibleProjects = [];
    for (const p of projects) {
      if (await canAccessProject(req.user, p, Team, Task)) {
        accessibleProjects.push(p);
      }
    }

    const projectIds = accessibleProjects.map((p) => p._id);
    const [tasks, milestones] = await Promise.all([
      Task.find({ project: { $in: projectIds } })
        .select('project status dueDate priority')
        .lean(),
      ProjectMilestone.find({ project: { $in: projectIds } }).lean(),
    ]);

    const now = new Date();
    const enriched = accessibleProjects.map((p) => {
      const pid = String(p._id);
      const pTasks = tasks.filter((t) => String(t.project) === pid);
      const completed = pTasks.filter((t) => t.status === 'Completed').length;
      const overdue = pTasks.filter(
        (t) => t.status !== 'Completed' && new Date(t.dueDate) < now
      ).length;
      const progress = pTasks.length > 0 ? Math.round((completed / pTasks.length) * 100) : 0;

      return {
        ...p,
        stats: {
          totalTasks: pTasks.length,
          completedTasks: completed,
          overdueTasks: overdue,
          progressPercent: progress,
          milestonesCount: milestones.filter((m) => String(m.project) === pid).length,
        },
      };
    });

    res.json({ projects: enriched });
  } catch (err) {
    next(err);
  }
};

exports.getProjectById = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id)
      .populate('client', 'name companyName email phone contactPerson')
      .populate('projectManager', 'name email designation avatarColor')
      .populate({
        path: 'assignedTeams',
        populate: [
          { path: 'lead', select: 'name email designation' },
          { path: 'members', select: 'name email designation avatarColor' },
        ],
      })
      .populate('assignedMembers', 'name email designation avatarColor');

    if (!project) {
      return res.status(404).json({ message: 'Project not found.' });
    }

    const permitted = await canAccessProject(req.user, project, Team, Task);
    if (!permitted) {
      return res.status(403).json({ message: 'You do not have access to this project.' });
    }

    const [tasks, dependencies, milestones, deliverables] = await Promise.all([
      Task.find({ project: project._id })
        .populate('assignedTo', 'name email designation avatarColor')
        .populate('assignedTeam', 'name department')
        .sort({ startDate: 1 })
        .lean(),
      TaskDependency.find({ project: project._id }).lean(),
      ProjectMilestone.find({ project: project._id })
        .populate('approvedBy', 'name email')
        .sort({ dueDate: 1 })
        .lean(),
      Deliverable.find({ project: project._id })
        .populate('uploadedBy', 'name email')
        .sort({ updatedAt: -1 })
        .lean(),
    ]);

    const completed = tasks.filter((t) => t.status === 'Completed').length;
    const now = new Date();
    const overdue = tasks.filter((t) => t.status !== 'Completed' && new Date(t.dueDate) < now).length;

    res.json({
      project: {
        ...project.toObject(),
        stats: {
          totalTasks: tasks.length,
          completedTasks: completed,
          overdueTasks: overdue,
          progressPercent: tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0,
        },
      },
      tasks,
      dependencies,
      milestones,
      deliverables,
    });
  } catch (err) {
    next(err);
  }
};

exports.createProject = async (req, res, next) => {
  try {
    const {
      name,
      description,
      client,
      category,
      startDate,
      expectedCompletionDate,
      budget,
      projectManager,
      assignedTeams,
      assignedMembers,
      priority,
      status,
      workingDays,
    } = req.body;

    if (!name || !client || !category || !startDate || !expectedCompletionDate) {
      return res.status(400).json({
        message: 'Project name, client, category, start date, and expected completion date are required.',
      });
    }

    const project = await Project.create({
      name,
      description,
      client,
      category,
      startDate,
      expectedCompletionDate,
      baselineCompletionDate: expectedCompletionDate,
      budget: Number(budget || 0),
      projectManager: projectManager || req.user._id,
      assignedTeams: assignedTeams || [],
      assignedMembers: assignedMembers || [],
      priority: priority || 'Medium',
      status: status || 'Planning',
      workingDays: workingDays || [1, 2, 3, 4, 5],
      createdBy: req.user._id,
    });

    await logActivity({
      actor: req.user._id,
      action: 'PROJECT_CREATED',
      entityType: 'Project',
      entityId: project._id,
      project: project._id,
      details: `Created project "${project.name}" (${project.category})`,
    });

    const teamDocs = await Team.find({ _id: { $in: project.assignedTeams } }).select('members lead');
    const notifyIds = [
      project.projectManager,
      ...(project.assignedMembers || []),
      ...teamDocs.flatMap((t) => [t.lead, ...(t.members || [])]),
    ].filter((id) => id && String(id) !== String(req.user._id));

    await createBulkNotifications(notifyIds, {
      type: 'general',
      title: 'Assigned to New Project',
      message: `You have been allocated to project "${project.name}".`,
      link: `/projects/${project._id}`,
      entityType: 'Project',
      entityId: project._id,
    });

    const populated = await Project.findById(project._id)
      .populate('client', 'name companyName')
      .populate('projectManager', 'name email')
      .populate('assignedTeams', 'name department');

    res.status(201).json({ project: populated });
  } catch (err) {
    next(err);
  }
};

exports.updateProject = async (req, res, next) => {
  try {
    const existing = await Project.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: 'Project not found.' });
    }

    const prevDeadline = existing.expectedCompletionDate
      ? new Date(existing.expectedCompletionDate).toISOString().slice(0, 10)
      : null;

    const updatable = [
      'name',
      'description',
      'client',
      'category',
      'startDate',
      'expectedCompletionDate',
      'budget',
      'projectManager',
      'assignedTeams',
      'assignedMembers',
      'priority',
      'status',
      'workingDays',
    ];

    for (const field of updatable) {
      if (req.body[field] !== undefined) {
        existing[field] = req.body[field];
      }
    }

    await existing.save();

    const newDeadline = existing.expectedCompletionDate
      ? new Date(existing.expectedCompletionDate).toISOString().slice(0, 10)
      : null;

    if (prevDeadline && newDeadline && prevDeadline !== newDeadline) {
      await logActivity({
        actor: req.user._id,
        action: 'DEADLINE_MODIFIED',
        entityType: 'Project',
        entityId: existing._id,
        project: existing._id,
        details: `Project "${existing.name}" completion date changed from ${prevDeadline} to ${newDeadline}`,
      });

      const teamDocs = await Team.find({ _id: { $in: existing.assignedTeams } }).select('members lead');
      const notifyIds = [
        existing.projectManager,
        ...(existing.assignedMembers || []),
        ...teamDocs.flatMap((t) => [t.lead, ...(t.members || [])]),
      ];

      await createBulkNotifications(notifyIds, {
        type: 'project_deadline_changed',
        title: 'Project Deadline Updated',
        message: `Project "${existing.name}" target completion shifted to ${newDeadline}.`,
        link: `/projects/${existing._id}`,
        entityType: 'Project',
        entityId: existing._id,
      });
    } else {
      await logActivity({
        actor: req.user._id,
        action: 'PROJECT_UPDATED',
        entityType: 'Project',
        entityId: existing._id,
        project: existing._id,
        details: `Updated project "${existing.name}"`,
      });
    }

    const populated = await Project.findById(existing._id)
      .populate('client', 'name companyName')
      .populate('projectManager', 'name email')
      .populate('assignedTeams', 'name department');

    res.json({ project: populated });
  } catch (err) {
    next(err);
  }
};

exports.deleteProject = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Project not found.' });
    }

    await Promise.all([
      Task.deleteMany({ project: project._id }),
      TaskDependency.deleteMany({ project: project._id }),
      ProjectMilestone.deleteMany({ project: project._id }),
      Deliverable.deleteMany({ project: project._id }),
      Project.findByIdAndDelete(project._id),
    ]);

    await logActivity({
      actor: req.user._id,
      action: 'PROJECT_DELETED',
      entityType: 'Project',
      entityId: project._id,
      details: `Deleted project "${project.name}"`,
    });

    res.json({ message: 'Project and linked records deleted successfully.' });
  } catch (err) {
    next(err);
  }
};

exports.createMilestone = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: 'Project not found.' });

    const { title, description, dueDate, linkedTasks } = req.body;
    if (!title || !dueDate) {
      return res.status(400).json({ message: 'Milestone title and due date are required.' });
    }

    const milestone = await ProjectMilestone.create({
      project: project._id,
      title,
      description,
      dueDate,
      baselineDate: dueDate,
      linkedTasks: linkedTasks || [],
    });

    await logActivity({
      actor: req.user._id,
      action: 'MILESTONE_CREATED',
      entityType: 'ProjectMilestone',
      entityId: milestone._id,
      project: project._id,
      details: `Added milestone "${milestone.title}" to ${project.name}`,
    });

    res.status(201).json({ milestone });
  } catch (err) {
    next(err);
  }
};

exports.approveMilestone = async (req, res, next) => {
  try {
    const milestone = await ProjectMilestone.findById(req.params.milestoneId);
    if (!milestone) return res.status(404).json({ message: 'Milestone not found.' });

    milestone.status = 'Approved';
    milestone.approvedBy = req.user._id;
    milestone.approvedAt = new Date();
    await milestone.save();

    await logActivity({
      actor: req.user._id,
      action: 'MILESTONE_APPROVED',
      entityType: 'ProjectMilestone',
      entityId: milestone._id,
      project: milestone.project,
      details: `Approved milestone "${milestone.title}"`,
    });

    res.json({ milestone });
  } catch (err) {
    next(err);
  }
};
