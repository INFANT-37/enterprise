const Project = require('../models/Project');
const Task = require('../models/Task');
const TaskDependency = require('../models/TaskDependency');
const ProjectMilestone = require('../models/ProjectMilestone');
const User = require('../models/User');
const { analyzeDelayImpact } = require('../services/schedulingEngine');
const { createBulkNotifications, logActivity, getSocketIO } = require('../services/notificationService');

/**
 * POST /api/scheduling/analyze-delay
 * Simulates a task delay using DAG + Topological Sort + CPM forward/backward pass.
 * IMPORTANT: Does NOT modify the production schedule in the database!
 */
exports.analyzeDelay = async (req, res, next) => {
  try {
    const { projectId, delayedTaskId, delayDays } = req.body;
    if (!projectId || !delayedTaskId || delayDays === undefined) {
      return res.status(400).json({
        message: 'projectId, delayedTaskId, and delayDays are required.',
      });
    }

    const numericDelay = Number(delayDays);
    if (Number.isNaN(numericDelay) || numericDelay < 0 || numericDelay > 365) {
      return res.status(400).json({ message: 'delayDays must be between 0 and 365.' });
    }

    const [project, tasks, dependencies, users] = await Promise.all([
      Project.findById(projectId).lean(),
      Task.find({ project: projectId })
        .populate('assignedTo', 'name email designation department weeklyCapacityHours')
        .populate('assignedTeam', 'name department')
        .lean(),
      TaskDependency.find({ project: projectId }).lean(),
      User.find().select('name designation department weeklyCapacityHours').lean(),
    ]);

    if (!project) {
      return res.status(404).json({ message: 'Project not found.' });
    }

    const report = analyzeDelayImpact({
      project,
      tasks,
      dependencies,
      delayedTaskId,
      delayDays: numericDelay,
      users,
    });

    res.json({ report });
  } catch (err) {
    if (err.message && (err.message.includes('Cycle') || err.message.includes('Completed') || err.message.includes('belong'))) {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
};

/**
 * POST /api/scheduling/apply-revised-plan
 * Only called after Project Manager / Super Admin explicitly approves the proposed revised timeline.
 */
exports.applyRevisedPlan = async (req, res, next) => {
  try {
    const { projectId, delayedTaskId, delayDays } = req.body;
    if (!projectId || !delayedTaskId || delayDays === undefined) {
      return res.status(400).json({ message: 'projectId, delayedTaskId, and delayDays are required.' });
    }

    const [project, tasks, dependencies, users] = await Promise.all([
      Project.findById(projectId),
      Task.find({ project: projectId })
        .populate('assignedTo', 'name email designation department weeklyCapacityHours')
        .populate('assignedTeam', 'name department'),
      TaskDependency.find({ project: projectId }).lean(),
      User.find().select('name designation department weeklyCapacityHours').lean(),
    ]);

    if (!project) {
      return res.status(404).json({ message: 'Project not found.' });
    }

    // Recompute authoritative revised plan server-side before applying
    const report = analyzeDelayImpact({
      project: project.toObject(),
      tasks: tasks.map((t) => t.toObject()),
      dependencies,
      delayedTaskId,
      delayDays: Number(delayDays),
      users,
    });

    const impactedMap = new Map(report.impactedTasks.map((it) => [String(it.taskId), it]));

    for (const task of tasks) {
      const impacted = impactedMap.get(String(task._id));
      if (!impacted || task.status === 'Completed') continue;

      const prevStart = task.startDate;
      const prevDue = task.dueDate;

      task.startDate = new Date(impacted.revisedStartDate);
      task.dueDate = new Date(impacted.revisedDueDate);
      if (String(task._id) === String(delayedTaskId)) {
        task.delayDays = (task.delayDays || 0) + Number(delayDays);
      }
      task.history.push({
        field: 'rescheduled',
        oldValue: `${new Date(prevStart).toISOString().slice(0, 10)} → ${new Date(prevDue).toISOString().slice(0, 10)}`,
        newValue: `${task.startDate.toISOString().slice(0, 10)} → ${task.dueDate.toISOString().slice(0, 10)}`,
        changedBy: req.user._id,
      });

      await task.save();
    }

    // Update project completion date if extended
    if (new Date(report.revisedCompletionDate) > new Date(project.expectedCompletionDate)) {
      project.expectedCompletionDate = new Date(report.revisedCompletionDate);
      await project.save();
    }

    // Update linked milestones if their linked tasks shifted past milestone dueDate
    const milestones = await ProjectMilestone.find({ project: project._id });
    for (const ms of milestones) {
      if (ms.status === 'Approved') continue;
      let maxTaskDue = ms.dueDate;
      for (const linkedId of ms.linkedTasks || []) {
        const imp = impactedMap.get(String(linkedId));
        if (imp && new Date(imp.revisedDueDate) > new Date(maxTaskDue)) {
          maxTaskDue = new Date(imp.revisedDueDate);
        }
      }
      if (new Date(maxTaskDue) > new Date(ms.dueDate)) {
        ms.dueDate = maxTaskDue;
        ms.status = 'Delayed';
        await ms.save();
      }
    }

    await logActivity({
      actor: req.user._id,
      action: 'REVISED_PLAN_APPLIED',
      entityType: 'Project',
      entityId: project._id,
      project: project._id,
      details: `Approved & applied revised timeline for ${project.name}: ${report.impactedTasks.length} tasks rescheduled (+${report.totalDelayWorkingDays} working days completion impact)`,
      metadata: {
        delayedTaskId,
        delayDays: Number(delayDays),
        totalDelayWorkingDays: report.totalDelayWorkingDays,
        revisedCompletionDate: report.revisedCompletionDate,
      },
    });

    const affectedUserIds = report.affectedEmployees.map((e) => e._id);
    await createBulkNotifications(affectedUserIds, {
      type: 'schedule_revised',
      title: 'Approved Schedule Revision',
      message: `Revised production plan approved for ${project.name} due to delay in ${report.delayedTask.taskCode}. Please check your updated task dates.`,
      link: `/timeline?project=${project._id}`,
      entityType: 'Project',
      entityId: project._id,
    });

    const io = getSocketIO();
    if (io) {
      io.to(`project:${String(project._id)}`).emit('schedule:applied', {
        projectId: project._id,
        revisedCompletionDate: report.revisedCompletionDate,
      });
    }

    res.json({
      message: 'Approved revised execution plan applied successfully.',
      appliedReport: { ...report, applied: true },
    });
  } catch (err) {
    next(err);
  }
};

exports.getCriticalPath = async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const [project, tasks, dependencies, users] = await Promise.all([
      Project.findById(projectId).lean(),
      Task.find({ project: projectId })
        .populate('assignedTo', 'name email designation department weeklyCapacityHours')
        .populate('assignedTeam', 'name department')
        .lean(),
      TaskDependency.find({ project: projectId }).lean(),
      User.find().select('name designation department weeklyCapacityHours').lean(),
    ]);

    if (!project) return res.status(404).json({ message: 'Project not found.' });
    if (tasks.length === 0) {
      return res.json({ criticalPath: [], allScheduledTasks: [], dependencyEdges: [] });
    }

    // Pick first incomplete task with 0 delay just to compute baseline CPM
    const probeTask = tasks.find((t) => t.status !== 'Completed') || tasks[0];
    if (probeTask.status === 'Completed') {
      return res.json({ criticalPath: [], allScheduledTasks: [], dependencyEdges: [] });
    }

    const report = analyzeDelayImpact({
      project,
      tasks,
      dependencies,
      delayedTaskId: probeTask._id,
      delayDays: 0,
      users,
    });

    res.json({
      criticalPath: report.criticalPath,
      allScheduledTasks: report.allScheduledTasks,
      dependencyEdges: report.dependencyEdges,
    });
  } catch (err) {
    next(err);
  }
};
