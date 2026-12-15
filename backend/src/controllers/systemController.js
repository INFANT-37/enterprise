const dayjs = require('dayjs');
const Notification = require('../models/Notification');
const ActivityLog = require('../models/ActivityLog');
const OrganizationSettings = require('../models/OrganizationSettings');
const Task = require('../models/Task');
const { createNotification } = require('../services/notificationService');
const { ROLES } = require('../config/constants');

exports.getNotifications = async (req, res, next) => {
  try {
    const { unreadOnly } = req.query;
    const query = { recipient: req.user._id };
    if (unreadOnly === 'true') query.isRead = false;

    const [notifications, unreadCount] = await Promise.all([
      Notification.find(query).sort({ createdAt: -1 }).limit(100).lean(),
      Notification.countDocuments({ recipient: req.user._id, isRead: false }),
    ]);

    res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
};

exports.markNotificationRead = async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipient: req.user._id },
      { isRead: true, readAt: new Date() },
      { new: true }
    );
    if (!notification) return res.status(404).json({ message: 'Notification not found.' });
    res.json({ notification });
  } catch (err) {
    next(err);
  }
};

exports.markAllNotificationsRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      { recipient: req.user._id, isRead: false },
      { isRead: true, readAt: new Date() }
    );
    res.json({ message: 'All notifications marked as read.' });
  } catch (err) {
    next(err);
  }
};

exports.scanAndEmitDeadlineAlerts = async (req, res, next) => {
  try {
    const now = dayjs();
    const soon = now.add(2, 'day').toDate();
    const tasks = await Task.find({
      status: { $ne: 'Completed' },
      assignedTo: { $ne: null },
      dueDate: { $lte: soon },
    })
      .populate('project', 'name projectManager')
      .lean();

    let createdCount = 0;
    for (const t of tasks) {
      const isOverdue = dayjs(t.dueDate).isBefore(now, 'day');
      const type = isOverdue ? 'task_overdue' : 'deadline_approaching';
      const exists = await Notification.exists({
        recipient: t.assignedTo,
        entityId: t._id,
        type,
        createdAt: { $gte: now.startOf('day').toDate() },
      });

      if (!exists) {
        await createNotification({
          recipient: t.assignedTo,
          type,
          title: isOverdue ? 'Task Overdue' : 'Deadline Approaching',
          message: `${t.taskCode} "${t.title}" is ${
            isOverdue ? 'overdue' : `due on ${dayjs(t.dueDate).format('MMM D')}`
          }.`,
          link: '/tasks',
          entityType: 'Task',
          entityId: t._id,
        });
        createdCount++;
      }
    }

    res.json({ message: `Deadline scan complete. Generated ${createdCount} new alert(s).`, createdCount });
  } catch (err) {
    next(err);
  }
};

exports.getActivityLogs = async (req, res, next) => {
  try {
    const { projectId, entityType, limit = 100 } = req.query;
    const query = {};
    if (projectId) query.project = projectId;
    if (entityType) query.entityType = entityType;

    const logs = await ActivityLog.find(query)
      .populate('actor', 'name email role avatarColor')
      .populate('project', 'name code')
      .sort({ createdAt: -1 })
      .limit(Math.min(Number(limit), 250))
      .lean();

    res.json({ logs });
  } catch (err) {
    next(err);
  }
};

exports.getOrganizationSettings = async (req, res, next) => {
  try {
    let settings = await OrganizationSettings.findOne();
    if (!settings) {
      settings = await OrganizationSettings.create({});
    }
    res.json({ settings });
  } catch (err) {
    next(err);
  }
};

exports.updateOrganizationSettings = async (req, res, next) => {
  try {
    if (req.user.role !== ROLES.SUPER_ADMIN) {
      return res.status(403).json({ message: 'Only Super Admin can modify organization settings.' });
    }
    let settings = await OrganizationSettings.findOne();
    if (!settings) {
      settings = await OrganizationSettings.create(req.body);
    } else {
      Object.assign(settings, req.body);
      await settings.save();
    }
    res.json({ settings });
  } catch (err) {
    next(err);
  }
};
