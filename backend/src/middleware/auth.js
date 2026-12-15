const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { ROLES } = require('../config/constants');

async function protect(req, res, next) {
  try {
    let token = null;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({ message: 'Not authorized: missing authentication token' });
    }

    const secret = process.env.JWT_SECRET || 'proflow_dev_super_secret_key_change_in_production_2026';
    const decoded = jwt.verify(token, secret);

    const user = await User.findById(decoded.id).select('-password');
    if (!user || !user.isActive) {
      return res.status(401).json({ message: 'Not authorized: account inactive or not found' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Not authorized: invalid or expired token' });
  }
}

function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Access denied: role '${req.user.role}' is not permitted for this action`,
      });
    }
    next();
  };
}

/**
 * Checks whether a user has permission to access a given project document.
 * Expects project with client, projectManager, assignedTeams, assignedMembers fields.
 */
async function canAccessProject(user, project, TeamModel, TaskModel) {
  if (!user || !project) return false;
  if (user.role === ROLES.SUPER_ADMIN) return true;

  const userId = String(user._id);

  if (user.role === ROLES.CLIENT) {
    if (!user.clientProfile) return false;
    const projectClientId = String(project.client?._id || project.client);
    return projectClientId === String(user.clientProfile);
  }

  if (user.role === ROLES.PROJECT_MANAGER) {
    // Project managers can view projects they manage or are assigned to
    if (String(project.projectManager?._id || project.projectManager) === userId) return true;
    if (String(project.createdBy?._id || project.createdBy) === userId) return true;
    if ((project.assignedMembers || []).some((m) => String(m._id || m) === userId)) return true;
    return true; // PMs oversee studio production across projects
  }

  // Team Lead & Team Member: check direct assignment, team membership, or task assignment
  if (String(project.projectManager?._id || project.projectManager) === userId) return true;
  if ((project.assignedMembers || []).some((m) => String(m._id || m) === userId)) return true;

  const teamIds = (project.assignedTeams || []).map((t) => String(t._id || t));
  if (teamIds.length > 0 && TeamModel) {
    const userTeams = await TeamModel.find({
      _id: { $in: teamIds },
      $or: [{ lead: user._id }, { members: user._id }],
    }).select('_id');
    if (userTeams.length > 0) return true;
  }

  if (TaskModel) {
    const hasTask = await TaskModel.exists({ project: project._id, assignedTo: user._id });
    if (hasTask) return true;
  }

  return false;
}

module.exports = {
  protect,
  authorize,
  canAccessProject,
};
