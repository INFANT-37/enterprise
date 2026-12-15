const mongoose = require('mongoose');

const organizationSettingsSchema = new mongoose.Schema(
  {
    organizationName: {
      type: String,
      default: 'CreativeTech Studios',
    },
    tagline: {
      type: String,
      default: 'Digital Production & Creative Engineering',
    },
    defaultWorkingDays: {
      type: [Number],
      default: [1, 2, 3, 4, 5],
    },
    defaultDailyHours: {
      type: Number,
      default: 8,
    },
    overloadThresholdPercent: {
      type: Number,
      default: 90,
    },
    maxFileSizeMB: {
      type: Number,
      default: 50,
    },
    requireClientApproval: {
      type: Boolean,
      default: true,
    },
    emailNotificationsEnabled: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('OrganizationSettings', organizationSettingsSchema);
