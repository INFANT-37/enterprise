const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { ROLES } = require('../config/constants');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: 6,
      select: false,
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.TEAM_MEMBER,
    },
    department: {
      type: String,
      trim: true,
      default: 'Production',
    },
    designation: {
      type: String,
      trim: true,
      default: 'Specialist',
    },
    skills: [{ type: String, trim: true }],
    availability: {
      type: String,
      enum: ['Available', 'Busy', 'Partially Available', 'On Leave'],
      default: 'Available',
    },
    weeklyCapacityHours: {
      type: Number,
      default: 40,
      min: 5,
      max: 80,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    avatarColor: {
      type: String,
      default: '#3b82f6',
    },
    clientProfile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    notificationPreferences: {
      emailAlerts: { type: Boolean, default: true },
      deadlineReminders: { type: Boolean, default: true },
      reviewUpdates: { type: Boolean, default: true },
    },
    lastLogin: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, department: 1 });

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
