const mongoose = require('mongoose');
const { PROJECT_CATEGORIES, PROJECT_STATUSES, PRIORITIES } = require('../config/constants');

const projectSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: [true, 'Client is required'],
    },
    category: {
      type: String,
      enum: PROJECT_CATEGORIES,
      required: [true, 'Project category is required'],
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    expectedCompletionDate: {
      type: Date,
      required: [true, 'Expected completion date is required'],
    },
    baselineCompletionDate: {
      type: Date,
    },
    budget: {
      type: Number,
      default: 0,
      min: 0,
    },
    projectManager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Project manager is required'],
    },
    assignedTeams: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Team',
      },
    ],
    assignedMembers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    priority: {
      type: String,
      enum: PRIORITIES,
      default: 'Medium',
    },
    status: {
      type: String,
      enum: PROJECT_STATUSES,
      default: 'Planning',
    },
    workingDays: {
      // 0=Sun, 1=Mon ... 6=Sat; default Mon-Fri
      type: [Number],
      default: [1, 2, 3, 4, 5],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

projectSchema.pre('save', function (next) {
  if (!this.baselineCompletionDate && this.expectedCompletionDate) {
    this.baselineCompletionDate = this.expectedCompletionDate;
  }
  if (!this.code) {
    const prefix = (this.name || 'PRJ').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'PRJ';
    this.code = `${prefix}-${Math.floor(100 + Math.random() * 900)}`;
  }
  next();
});

projectSchema.index({ status: 1, category: 1 });
projectSchema.index({ client: 1, projectManager: 1 });

module.exports = mongoose.model('Project', projectSchema);
