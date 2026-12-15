const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema(
  {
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
    deliverable: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Deliverable',
      default: null,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    content: {
      type: String,
      required: [true, 'Comment content is required'],
      trim: true,
    },
  },
  { timestamps: true }
);

commentSchema.index({ task: 1, createdAt: -1 });
commentSchema.index({ deliverable: 1, createdAt: -1 });

module.exports = mongoose.model('Comment', commentSchema);
