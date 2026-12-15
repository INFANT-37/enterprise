const mongoose = require('mongoose');
const { PRIORITIES, TASK_STATUSES } = require('../config/constants');

const taskHistorySchema = new mongoose.Schema(
  {
    field: { type: String, required: true },
    oldValue: { type: mongoose.Schema.Types.Mixed },
    newValue: { type: mongoose.Schema.Types.Mixed },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const taskAttachmentSchema = new mongoose.Schema(
  {
    fileName: String,
    storedFileName: String,
    fileUrl: String,
    fileSize: Number,
    mimeType: String,
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const taskSchema = new mongoose.Schema(
  {
    taskCode: {
      type: String,
      trim: true,
    },
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project is required'],
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    assignedTeam: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    priority: {
      type: String,
      enum: PRIORITIES,
      default: 'Medium',
    },
    status: {
      type: String,
      enum: TASK_STATUSES,
      default: 'To Do',
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    dueDate: {
      type: Date,
      required: [true, 'Due date is required'],
    },
    baselineStartDate: {
      type: Date,
    },
    baselineDueDate: {
      type: Date,
    },
    estimatedHours: {
      type: Number,
      default: 8,
      min: 0.5,
    },
    actualHours: {
      type: Number,
      default: 0,
      min: 0,
    },
    delayDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    isMilestone: {
      type: Boolean,
      default: false,
    },
    tags: [{ type: String, trim: true }],
    attachments: [taskAttachmentSchema],
    history: [taskHistorySchema],
    completedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

taskSchema.pre('save', function (next) {
  if (!this.baselineStartDate && this.startDate) {
    this.baselineStartDate = this.startDate;
  }
  if (!this.baselineDueDate && this.dueDate) {
    this.baselineDueDate = this.dueDate;
  }
  if (this.isModified('status') && this.status === 'Completed' && !this.completedAt) {
    this.completedAt = new Date();
  }
  next();
});

taskSchema.index({ project: 1, status: 1 });
taskSchema.index({ assignedTo: 1, status: 1 });
taskSchema.index({ dueDate: 1 });

module.exports = mongoose.model('Task', taskSchema);
