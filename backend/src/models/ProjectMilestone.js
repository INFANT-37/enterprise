const mongoose = require('mongoose');

const projectMilestoneSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    title: {
      type: String,
      required: [true, 'Milestone title is required'],
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    dueDate: {
      type: Date,
      required: true,
    },
    baselineDate: {
      type: Date,
    },
    status: {
      type: String,
      enum: ['Pending', 'In Progress', 'Approved', 'Delayed'],
      default: 'Pending',
    },
    linkedTasks: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Task',
      },
    ],
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

projectMilestoneSchema.pre('save', function (next) {
  if (!this.baselineDate && this.dueDate) {
    this.baselineDate = this.dueDate;
  }
  next();
});

projectMilestoneSchema.index({ project: 1, dueDate: 1 });

module.exports = mongoose.model('ProjectMilestone', projectMilestoneSchema);
