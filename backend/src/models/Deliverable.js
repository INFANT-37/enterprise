const mongoose = require('mongoose');
const { DELIVERABLE_STATUSES } = require('../config/constants');

const deliverableSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Deliverable title is required'],
      trim: true,
    },
    baseName: {
      type: String,
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    currentVersion: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: DELIVERABLE_STATUSES,
      default: 'Submitted',
    },
    approvedVersion: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DeliverableVersion',
      default: null,
    },
    finalApprovedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    finalApprovedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

deliverableSchema.index({ project: 1, status: 1 });

module.exports = mongoose.model('Deliverable', deliverableSchema);
