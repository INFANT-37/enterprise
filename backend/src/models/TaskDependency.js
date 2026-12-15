const mongoose = require('mongoose');

const taskDependencySchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    // The successor task that waits for `dependsOn`
    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
    },
    // The predecessor task
    dependsOn: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
    },
    type: {
      type: String,
      enum: ['FS'],
      default: 'FS',
    },
    lagDays: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

taskDependencySchema.index({ project: 1, task: 1, dependsOn: 1 }, { unique: true });

module.exports = mongoose.model('TaskDependency', taskDependencySchema);
