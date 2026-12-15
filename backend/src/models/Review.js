const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    deliverable: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Deliverable',
      required: true,
    },
    version: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DeliverableVersion',
      required: true,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    stage: {
      type: String,
      enum: ['team_lead', 'project_manager', 'client'],
      required: true,
    },
    reviewer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    decision: {
      type: String,
      enum: ['Pending', 'Approved', 'Changes Requested', 'Rejected'],
      default: 'Pending',
    },
    feedback: {
      type: String,
      default: '',
    },
    decidedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

reviewSchema.index({ deliverable: 1, createdAt: -1 });
reviewSchema.index({ project: 1, decision: 1 });

module.exports = mongoose.model('Review', reviewSchema);
