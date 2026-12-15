const Task = require('../models/Task');
const TaskDependency = require('../models/TaskDependency');
const Project = require('../models/Project');
const Team = require('../models/Team');
const Comment = require('../models/Comment');
const { ROLES } = require('../config/constants');
const { canAccessProject } = require('../middleware/auth');
const { wouldCreateCycle } = require('../services/schedulingEngine');
const { storeUploadedFile } = require('../services/storageService');
const {
  createNotification,
  createBulkNotifications,
  logActivity,
  getSocketIO,
} = require('../services/notificationService');

exports.getTasks = async (req, res, next) => {
  try {
    const { project, assignedTo, assignedTeam, priority, status, overdue, search } = req.query;
    const query = {};

    if (project) query.project = project;
    if (assignedTo) query.assignedTo = assignedTo;
    if (assignedTeam) query.assignedTeam = assignedTeam;
    if (priority) query.priority = priority;
    if (status) query.status = status;
    if (overdue === 'true') {
      query.status = { $ne: 'Completed' };
      query.dueDate = { $lt: new Date() };
    }
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { taskCode: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    // Scope to permitted projects
    if (![ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER].includes(req.user.role)) {
      const allProjects = await Project.find().select('client projectManager assignedTeams assignedMembers createdBy');
      const permittedIds = [];
      for (const p of allProjects) {
        if (await canAccessProject(req.user, p, Team, Task)) {
          permittedIds.push(p._id);
        }
      }
      if (query.project) {
        if (!permittedIds.some((id) => String(id) === String(query.project))) {
          return res.status(403).json({ message: 'No access to this project.' });
        }
      } else {
        query.project = { $in: permittedIds };
      }
    }

    const tasks = await Task.find(query)
      .populate('project', 'name code status category')
      .populate('assignedTo', 'name email designation avatarColor')
      .populate('assignedTeam', 'name department')
      .sort({ dueDate: 1, priority: -1 })
      .lean();

    const taskIds = tasks.map((t) => t._id);
    const deps = await TaskDependency.find({
      $or: [{ task: { $in: taskIds } }, { dependsOn: { $in: taskIds } }],
    })
      .populate('dependsOn', 'taskCode title status dueDate')
      .populate('task', 'taskCode title status dueDate')
      .lean();

    const enriched = tasks.map((t) => {
      const tid = String(t._id);
      return {
        ...t,
        dependencies: deps.filter((d) => String(d.task?._id || d.task) === tid),
        dependents: deps.filter((d) => String(d.dependsOn?._id || d.dependsOn) === tid),
      };
    });

    res.json({ tasks: enriched });
  } catch (err) {
    next(err);
  }
};

exports.getTaskById = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id)
      .populate('project', 'name code status projectManager')
      .populate('assignedTo', 'name email designation avatarColor')
      .populate('assignedTeam', 'name department')
      .populate('history.changedBy', 'name email role')
      .populate('attachments.uploadedBy', 'name email');

    if (!task) {
      return res.status(404).json({ message: 'Task not found.' });
    }

    const [dependencies, dependents, comments] = await Promise.all([
      TaskDependency.find({ task: task._id }).populate('dependsOn', 'taskCode title status dueDate startDate'),
      TaskDependency.find({ dependsOn: task._id }).populate('task', 'taskCode title status dueDate startDate'),
      Comment.find({ task: task._id })
        .populate('author', 'name email role avatarColor')
        .sort({ createdAt: 1 }),
    ]);

    res.json({ task, dependencies, dependents, comments });
  } catch (err) {
    next(err);
  }
};

exports.createTask = async (req, res, next) => {
  try {
    const {
      title,
      description,
      project,
      assignedTo,
      assignedTeam,
      priority,
      status,
      startDate,
      dueDate,
      estimatedHours,
      actualHours,
      isMilestone,
      tags,
      dependsOnIds,
    } = req.body;

    if (!title || !project || !startDate || !dueDate) {
      return res.status(400).json({ message: 'Title, project, start date, and due date are required.' });
    }

    const projectDoc = await Project.findById(project);
    if (!projectDoc) {
      return res.status(404).json({ message: 'Target project not found.' });
    }

    const existingCount = await Task.countDocuments({ project });
    const taskCode = req.body.taskCode || `${projectDoc.code || 'TSK'}-T${existingCount + 1}`;

    const task = await Task.create({
      taskCode,
      title,
      description,
      project,
      assignedTo: assignedTo || null,
      assignedTeam: assignedTeam || null,
      priority: priority || 'Medium',
      status: status || 'To Do',
      startDate,
      dueDate,
      baselineStartDate: startDate,
      baselineDueDate: dueDate,
      estimatedHours: Number(estimatedHours || 8),
      actualHours: Number(actualHours || 0),
      isMilestone: Boolean(isMilestone),
      tags: Array.isArray(tags) ? tags : [],
      createdBy: req.user._id,
      history: [
        {
          field: 'created',
          oldValue: null,
          newValue: status || 'To Do',
          changedBy: req.user._id,
        },
      ],
    });

    // Optional initial dependencies
    if (Array.isArray(dependsOnIds) && dependsOnIds.length > 0) {
      const existingDeps = await TaskDependency.find({ project });
      for (const predId of dependsOnIds) {
        const check = wouldCreateCycle(existingDeps, task._id, predId);
        if (!check.hasCycle) {
          const createdDep = await TaskDependency.create({
            project,
            task: task._id,
            dependsOn: predId,
          });
          existingDeps.push(createdDep);
        }
      }
    }

    await logActivity({
      actor: req.user._id,
      action: 'TASK_CREATED',
      entityType: 'Task',
      entityId: task._id,
      project,
      details: `Created task ${task.taskCode}: "${task.title}"`,
    });

    if (assignedTo && String(assignedTo) !== String(req.user._id)) {
      await createNotification({
        recipient: assignedTo,
        type: 'task_assigned',
        title: 'New Task Assigned',
        message: `You were assigned "${task.title}" (${task.taskCode}) due ${new Date(dueDate).toLocaleDateString()}.`,
        link: `/tasks`,
        entityType: 'Task',
        entityId: task._id,
      });
    }

    const populated = await Task.findById(task._id)
      .populate('project', 'name code')
      .populate('assignedTo', 'name email designation avatarColor')
      .populate('assignedTeam', 'name department');

    const io = getSocketIO();
    if (io) io.to(`project:${String(project)}`).emit('task:updated', populated);

    res.status(201).json({ task: populated });
  } catch (err) {
    next(err);
  }
};

exports.updateTask = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const trackedFields = [
      'title',
      'description',
      'assignedTo',
      'assignedTeam',
      'priority',
      'status',
      'startDate',
      'dueDate',
      'estimatedHours',
      'actualHours',
      'delayDays',
      'isMilestone',
    ];

    const prevAssignee = task.assignedTo ? String(task.assignedTo) : null;
    const prevStatus = task.status;

    for (const field of trackedFields) {
      if (req.body[field] !== undefined) {
        const oldVal = task[field];
        const newVal = req.body[field];
        if (String(oldVal) !== String(newVal)) {
          task.history.push({
            field,
            oldValue: oldVal,
            newValue: newVal,
            changedBy: req.user._id,
          });
          task[field] = newVal;
        }
      }
    }

    if (task.status === 'Completed' && !task.completedAt) {
      task.completedAt = new Date();
    }

    await task.save();

    if (task.assignedTo && String(task.assignedTo) !== prevAssignee) {
      await createNotification({
        recipient: task.assignedTo,
        type: 'task_assigned',
        title: 'Task Assigned to You',
        message: `You were assigned "${task.title}" (${task.taskCode}).`,
        link: '/tasks',
        entityType: 'Task',
        entityId: task._id,
      });

      await logActivity({
        actor: req.user._id,
        action: 'TASK_ASSIGNED',
        entityType: 'Task',
        entityId: task._id,
        project: task.project,
        details: `Assigned task ${task.taskCode} "${task.title}"`,
      });
    }

    if (task.status !== prevStatus) {
      await logActivity({
        actor: req.user._id,
        action: 'TASK_STATUS_UPDATED',
        entityType: 'Task',
        entityId: task._id,
        project: task.project,
        details: `Moved ${task.taskCode} "${task.title}" from ${prevStatus} to ${task.status}`,
      });

      if (task.status === 'Completed') {
        const proj = await Project.findById(task.project).select('projectManager name');
        if (proj?.projectManager) {
          await createNotification({
            recipient: proj.projectManager,
            type: 'task_completed',
            title: 'Task Completed',
            message: `${task.taskCode} "${task.title}" in ${proj.name} was marked Completed.`,
            link: `/projects/${proj._id}`,
            entityType: 'Task',
            entityId: task._id,
          });
        }
      }
    } else {
      await logActivity({
        actor: req.user._id,
        action: 'TASK_UPDATED',
        entityType: 'Task',
        entityId: task._id,
        project: task.project,
        details: `Updated details for task ${task.taskCode} "${task.title}"`,
      });
    }

    const populated = await Task.findById(task._id)
      .populate('project', 'name code')
      .populate('assignedTo', 'name email designation avatarColor')
      .populate('assignedTeam', 'name department');

    const io = getSocketIO();
    if (io) io.to(`project:${String(task.project)}`).emit('task:updated', populated);

    res.json({ task: populated });
  } catch (err) {
    next(err);
  }
};

exports.updateTaskStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!status) {
      return res.status(400).json({ message: 'Status is required.' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const prevStatus = task.status;
    if (prevStatus !== status) {
      task.history.push({
        field: 'status',
        oldValue: prevStatus,
        newValue: status,
        changedBy: req.user._id,
      });
      task.status = status;
      if (status === 'Completed') {
        task.completedAt = new Date();
      }
      await task.save();

      await logActivity({
        actor: req.user._id,
        action: 'TASK_STATUS_UPDATED',
        entityType: 'Task',
        entityId: task._id,
        project: task.project,
        details: `Changed ${task.taskCode} "${task.title}" status: ${prevStatus} → ${status}`,
      });

      if (status === 'Completed' || status === 'Blocked') {
        const proj = await Project.findById(task.project).select('projectManager name');
        if (proj?.projectManager) {
          await createNotification({
            recipient: proj.projectManager,
            type: status === 'Completed' ? 'task_completed' : 'dependency_delayed',
            title: status === 'Completed' ? 'Task Completed' : 'Task Blocked',
            message: `${task.taskCode} "${task.title}" moved to ${status}.`,
            link: `/kanban`,
            entityType: 'Task',
            entityId: task._id,
          });
        }
      }
    }

    const populated = await Task.findById(task._id)
      .populate('project', 'name code')
      .populate('assignedTo', 'name email designation avatarColor')
      .populate('assignedTeam', 'name department');

    const io = getSocketIO();
    if (io) io.to(`project:${String(task.project)}`).emit('task:updated', populated);

    res.json({ task: populated });
  } catch (err) {
    next(err);
  }
};

exports.deleteTask = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    await Promise.all([
      TaskDependency.deleteMany({ $or: [{ task: task._id }, { dependsOn: task._id }] }),
      Comment.deleteMany({ task: task._id }),
      Task.findByIdAndDelete(task._id),
    ]);

    await logActivity({
      actor: req.user._id,
      action: 'TASK_DELETED',
      entityType: 'Task',
      entityId: task._id,
      project: task.project,
      details: `Deleted task ${task.taskCode} "${task.title}"`,
    });

    res.json({ message: 'Task deleted successfully.' });
  } catch (err) {
    next(err);
  }
};

exports.addDependency = async (req, res, next) => {
  try {
    const taskId = req.params.id;
    const { dependsOnId, lagDays } = req.body;
    if (!dependsOnId) {
      return res.status(400).json({ message: 'Predecessor task (dependsOnId) is required.' });
    }

    const [task, predTask] = await Promise.all([
      Task.findById(taskId),
      Task.findById(dependsOnId),
    ]);

    if (!task || !predTask) {
      return res.status(404).json({ message: 'Task or predecessor task not found.' });
    }

    if (String(task.project) !== String(predTask.project)) {
      return res.status(400).json({ message: 'Dependencies must belong to the same project.' });
    }

    const existingDeps = await TaskDependency.find({ project: task.project });
    const alreadyExists = existingDeps.some(
      (d) => String(d.task) === String(taskId) && String(d.dependsOn) === String(dependsOnId)
    );
    if (alreadyExists) {
      return res.status(409).json({ message: 'This dependency already exists.' });
    }

    const cycleCheck = wouldCreateCycle(existingDeps, taskId, dependsOnId);
    if (cycleCheck.hasCycle) {
      return res.status(400).json({ message: cycleCheck.reason });
    }

    const dep = await TaskDependency.create({
      project: task.project,
      task: taskId,
      dependsOn: dependsOnId,
      lagDays: Number(lagDays || 0),
    });

    const populated = await TaskDependency.findById(dep._id).populate(
      'dependsOn',
      'taskCode title status dueDate'
    );

    await logActivity({
      actor: req.user._id,
      action: 'DEPENDENCY_ADDED',
      entityType: 'TaskDependency',
      entityId: dep._id,
      project: task.project,
      details: `Linked ${task.taskCode} to depend on ${predTask.taskCode}`,
    });

    res.status(201).json({ dependency: populated });
  } catch (err) {
    next(err);
  }
};

exports.removeDependency = async (req, res, next) => {
  try {
    const dep = await TaskDependency.findByIdAndDelete(req.params.depId);
    if (!dep) return res.status(404).json({ message: 'Dependency not found.' });
    res.json({ message: 'Dependency removed.' });
  } catch (err) {
    next(err);
  }
};

exports.addComment = async (req, res, next) => {
  try {
    const { content } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ message: 'Comment text is required.' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const comment = await Comment.create({
      project: task.project,
      task: task._id,
      author: req.user._id,
      content: content.trim(),
    });

    const populated = await Comment.findById(comment._id).populate(
      'author',
      'name email role avatarColor'
    );

    if (task.assignedTo && String(task.assignedTo) !== String(req.user._id)) {
      await createNotification({
        recipient: task.assignedTo,
        type: 'feedback_submitted',
        title: 'New Task Comment',
        message: `${req.user.name} commented on ${task.taskCode}: "${content.slice(0, 60)}"`,
        link: '/tasks',
        entityType: 'Task',
        entityId: task._id,
      });
    }

    res.status(201).json({ comment: populated });
  } catch (err) {
    next(err);
  }
};

exports.uploadTaskAttachment = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded.' });
    }
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const stored = await storeUploadedFile(req.file, 'proflow/tasks');
    const attachment = {
      fileName: req.file.originalname,
      storedFileName: stored.storedFileName,
      fileUrl: stored.fileUrl || `/api/files/task-attachment/${task._id}/${stored.storedFileName}`,
      fileSize: req.file.size,
      mimeType: req.file.mimetype,
      uploadedBy: req.user._id,
      uploadedAt: new Date(),
    };

    task.attachments.push(attachment);
    await task.save();

    await logActivity({
      actor: req.user._id,
      action: 'FILE_UPLOADED',
      entityType: 'Task',
      entityId: task._id,
      project: task.project,
      details: `Attached "${req.file.originalname}" to task ${task.taskCode}`,
    });

    res.status(201).json({ attachment, task });
  } catch (err) {
    next(err);
  }
};
