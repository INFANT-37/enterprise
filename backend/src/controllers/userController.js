const User = require('../models/User');
const Task = require('../models/Task');
const Project = require('../models/Project');
const { ROLES } = require('../config/constants');
const { logActivity } = require('../services/notificationService');

exports.getUsers = async (req, res, next) => {
  try {
    const { role, department, search, includeWorkload } = req.query;
    const query = {};
    if (role) query.role = role;
    if (department) query.department = department;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { designation: { $regex: search, $options: 'i' } },
      ];
    }

    const users = await User.find(query)
      .select('-password')
      .populate('clientProfile', 'name companyName')
      .sort({ role: 1, name: 1 })
      .lean();

    if (includeWorkload === 'false') {
      return res.json({ users });
    }

    const [activeTasks, projects] = await Promise.all([
      Task.find({ status: { $ne: 'Completed' } })
        .select('assignedTo estimatedHours actualHours status dueDate project')
        .populate('project', 'name code')
        .lean(),
      Project.find({ status: { $nin: ['Completed', 'Cancelled'] } })
        .select('name code assignedMembers projectManager')
        .lean(),
    ]);

    const enriched = users.map((u) => {
      const uid = String(u._id);
      const userTasks = activeTasks.filter((t) => String(t.assignedTo) === uid);
      const assignedProjects = projects.filter(
        (p) =>
          String(p.projectManager) === uid ||
          (p.assignedMembers || []).some((m) => String(m) === uid) ||
          userTasks.some((t) => String(t.project?._id || t.project) === String(p._id))
      );

      const activeHours = userTasks.reduce((sum, t) => sum + Number(t.estimatedHours || 0), 0);
      const capacity = Number(u.weeklyCapacityHours || 40);
      const utilizationPercent = Math.round((activeHours / Math.max(1, capacity)) * 100);

      return {
        ...u,
        activeTaskCount: userTasks.length,
        activeEstimatedHours: activeHours,
        utilizationPercent,
        isOverloaded: utilizationPercent >= 90 || userTasks.length >= 8,
        assignedProjects: assignedProjects.map((p) => ({ _id: p._id, name: p.name, code: p.code })),
      };
    });

    res.json({ users: enriched });
  } catch (err) {
    next(err);
  }
};

exports.createUser = async (req, res, next) => {
  try {
    const {
      name,
      email,
      password,
      role,
      department,
      designation,
      skills,
      availability,
      weeklyCapacityHours,
      phone,
      clientProfile,
    } = req.body;

    if (!name || !email) {
      return res.status(400).json({ message: 'Name and email are required.' });
    }

    const exists = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (exists) {
      return res.status(409).json({ message: 'User with this email already exists.' });
    }

    const user = await User.create({
      name,
      email,
      password: password || 'ProFlow@2026',
      role: role || ROLES.TEAM_MEMBER,
      department: department || 'Production',
      designation: designation || 'Specialist',
      skills: Array.isArray(skills)
        ? skills
        : typeof skills === 'string'
        ? skills.split(',').map((s) => s.trim()).filter(Boolean)
        : [],
      availability: availability || 'Available',
      weeklyCapacityHours: Number(weeklyCapacityHours || 40),
      phone: phone || '',
      clientProfile: clientProfile || null,
    });

    const safeUser = await User.findById(user._id).select('-password');

    await logActivity({
      actor: req.user._id,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: user._id,
      details: `Added employee ${user.name} (${user.role})`,
    });

    res.status(201).json({ user: safeUser });
  } catch (err) {
    next(err);
  }
};

exports.updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const allowed = [
      'name',
      'role',
      'department',
      'designation',
      'skills',
      'availability',
      'weeklyCapacityHours',
      'phone',
      'isActive',
      'clientProfile',
    ];

    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        if (key === 'skills' && typeof req.body.skills === 'string') {
          updates.skills = req.body.skills.split(',').map((s) => s.trim()).filter(Boolean);
        } else {
          updates[key] = req.body[key];
        }
      }
    }

    // Only Super Admin can escalate role to super_admin or deactivate admins
    if (updates.role && req.user.role !== ROLES.SUPER_ADMIN) {
      if (updates.role === ROLES.SUPER_ADMIN) {
        return res.status(403).json({ message: 'Only Super Admin can assign the Super Admin role.' });
      }
    }

    const user = await User.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    }).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    await logActivity({
      actor: req.user._id,
      action: 'USER_UPDATED',
      entityType: 'User',
      entityId: user._id,
      details: `Updated profile/role for ${user.name}`,
    });

    res.json({ user });
  } catch (err) {
    next(err);
  }
};

exports.deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (String(id) === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot delete your own account.' });
    }
    const user = await User.findByIdAndDelete(id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    await logActivity({
      actor: req.user._id,
      action: 'USER_DELETED',
      entityType: 'User',
      entityId: user._id,
      details: `Removed user ${user.name}`,
    });

    res.json({ message: 'User deleted successfully.' });
  } catch (err) {
    next(err);
  }
};
