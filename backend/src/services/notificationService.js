const Notification = require('../models/Notification');
const ActivityLog = require('../models/ActivityLog');
const User = require('../models/User');

let ioInstance = null;
let mailTransporter = null;

function setSocketIO(io) {
  ioInstance = io;
}

function getSocketIO() {
  return ioInstance;
}

function getMailTransporter() {
  if (
    !mailTransporter &&
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS
  ) {
    const nodemailer = require('nodemailer');
    mailTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return mailTransporter;
}

async function createNotification({
  recipient,
  type = 'general',
  title,
  message,
  link = '',
  entityType = '',
  entityId = null,
}) {
  if (!recipient) return null;

  const notification = await Notification.create({
    recipient,
    type,
    title,
    message,
    link,
    entityType,
    entityId,
  });

  if (ioInstance) {
    ioInstance.to(`user:${String(recipient)}`).emit('notification:new', notification);
  }

  const transporter = getMailTransporter();
  if (transporter) {
    try {
      const user = await User.findById(recipient).select('email name notificationPreferences');
      if (user && user.email && user.notificationPreferences?.emailAlerts) {
        await transporter.sendMail({
          from: process.env.SMTP_FROM || 'noreply@creativetechstudios.com',
          to: user.email,
          subject: `[ProFlow] ${title}`,
          text: `${message}\n\nOpen ProFlow to view details.`,
        });
      }
    } catch (err) {
      // Non-blocking email failure
      console.warn('Email notification skipped:', err.message);
    }
  }

  return notification;
}

async function createBulkNotifications(recipients, payload) {
  const uniqueIds = [...new Set(recipients.filter(Boolean).map((id) => String(id)))];
  return Promise.all(
    uniqueIds.map((recipient) => createNotification({ ...payload, recipient }))
  );
}

async function logActivity({
  actor,
  action,
  entityType,
  entityId = null,
  project = null,
  details,
  metadata = {},
}) {
  if (!actor) return null;
  const entry = await ActivityLog.create({
    actor,
    action,
    entityType,
    entityId,
    project,
    details,
    metadata,
  });

  const populated = await ActivityLog.findById(entry._id)
    .populate('actor', 'name email role avatarColor')
    .populate('project', 'name code');

  if (ioInstance) {
    if (project) {
      ioInstance.to(`project:${String(project)}`).emit('activity:new', populated);
    }
    ioInstance.emit('activity:global', populated);
  }

  return populated;
}

module.exports = {
  setSocketIO,
  getSocketIO,
  createNotification,
  createBulkNotifications,
  logActivity,
};
