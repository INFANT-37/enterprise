const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Client = require('../models/Client');
const { ROLES } = require('../config/constants');
const { logActivity } = require('../services/notificationService');

function signToken(userId) {
  const secret = process.env.JWT_SECRET || 'proflow_dev_super_secret_key_change_in_production_2026';
  const expiresIn = process.env.JWT_EXPIRES_IN || '7d';
  return jwt.sign({ id: userId }, secret, { expiresIn });
}

exports.register = async (req, res, next) => {
  try {
    const { name, email, password, department, designation, role } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    const existing = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    // Public self-registration only permits team_member or client roles for security
    const safeRole = role === ROLES.CLIENT ? ROLES.CLIENT : ROLES.TEAM_MEMBER;

    let clientProfileId = null;
    if (safeRole === ROLES.CLIENT) {
      const clientDoc = await Client.create({
        name,
        companyName: req.body.companyName || `${name} Studio`,
        email,
        contactPerson: name,
      });
      clientProfileId = clientDoc._id;
    }

    const user = await User.create({
      name,
      email,
      password,
      role: safeRole,
      department: department || (safeRole === ROLES.CLIENT ? 'Client' : 'Production'),
      designation: designation || (safeRole === ROLES.CLIENT ? 'Client Reviewer' : 'Creative Specialist'),
      clientProfile: clientProfileId,
    });

    if (clientProfileId) {
      await Client.findByIdAndUpdate(clientProfileId, { userAccount: user._id });
    }

    const token = signToken(user._id);
    const safeUser = await User.findById(user._id).select('-password');

    await logActivity({
      actor: user._id,
      action: 'USER_REGISTERED',
      entityType: 'User',
      entityId: user._id,
      details: `${user.name} registered as ${user.role}`,
    });

    res.status(201).json({ token, user: safeUser });
  } catch (err) {
    next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select('+password');
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'This account has been deactivated. Contact Super Admin.' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const token = signToken(user._id);
    const safeUser = await User.findById(user._id).select('-password').populate('clientProfile', 'name companyName');

    res.json({ token, user: safeUser });
  } catch (err) {
    next(err);
  }
};

exports.getMe = async (req, res) => {
  const user = await User.findById(req.user._id)
    .select('-password')
    .populate('clientProfile', 'name companyName');
  res.json({ user });
};

exports.updateProfile = async (req, res, next) => {
  try {
    const allowed = ['name', 'department', 'designation', 'phone', 'availability', 'skills', 'notificationPreferences'];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    const user = await User.findByIdAndUpdate(req.user._id, updates, {
      new: true,
      runValidators: true,
    }).select('-password');

    res.json({ user });
  } catch (err) {
    next(err);
  }
};

exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({ message: 'Valid current password and new password (min 6 chars) are required.' });
    }

    const user = await User.findById(req.user._id).select('+password');
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({ message: 'Current password is incorrect.' });
    }

    user.password = newPassword;
    await user.save();

    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
};
