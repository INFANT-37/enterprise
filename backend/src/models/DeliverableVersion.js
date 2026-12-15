const mongoose = require('mongoose');

const deliverableVersionSchema = new mongoose.Schema(
  {
    deliverable: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Deliverable',
      required: true,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    versionNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    versionedFileName: {
      type: String,
      required: true,
    },
    originalFileName: {
      type: String,
      required: true,
    },
    storedFileName: {
      type: String,
      required: true,
    },
    filePath: {
      type: String,
      default: '',
    },
    fileUrl: {
      type: String,
      default: '',
    },
    cloudinaryPublicId: {
      type: String,
      default: '',
    },
    mimeType: {
      type: String,
      required: true,
    },
    fileSize: {
      type: Number,
      required: true,
    },
    fileCategory: {
      type: String,
      enum: ['image', 'video', 'pdf', 'model3d', 'archive', 'design', 'other'],
      default: 'other',
    },
    description: {
      type: String,
      default: '',
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    isApproved: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

deliverableVersionSchema.index({ deliverable: 1, versionNumber: 1 }, { unique: true });
deliverableVersionSchema.index({ project: 1, createdAt: -1 });

module.exports = mongoose.model('DeliverableVersion', deliverableVersionSchema);
