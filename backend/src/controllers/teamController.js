const Team = require('../models/Team');
const Task = require('../models/Task');
const Project = require('../models/Project');
const { createNotification, logActivity } = require('../services/notificationService');

exports.getTeams = async (req, res, next) => {
  try {
    const teams = await Team.find()
      .populate('lead', 'name email designation department avatarColor availability')
      .populate('members', 'name email designation department skills availability weeklyCapacityHours avatarColor')
      .sort({ name: 1 })
      .lean();

    const activeTasks = await Task.find({ status: { $ne: 'Completed' } })
      .select('assignedTo assignedTeam estimatedHours status dueDate')
      .lean();

    const projects = await Project.find({ status: { $nin: ['Completed', 'Cancelled'] } })
      .select('name code assignedTeams')
      .lean();

    const enriched = teams.map((team) => {
      const teamTasks = activeTasks.filter((t) => String(t.assignedTeam) === String(team._id));
      const teamProjects = projects.filter((p) =>
        (p.assignedTeams || []).some((tid) => String(tid) === String(team._id))
      );

      const memberWorkloads = (team.members || []).map((member) => {
        const mTasks = activeTasks.filter((t) => String(t.assignedTo) === String(member._id));
        const estHours = mTasks.reduce((s, t) => s + Number(t.estimatedHours || 0), 0);
        const cap = Number(member.weeklyCapacityHours || 40);
        const utilization = Math.round((estHours / Math.max(1, cap)) * 100);
        return {
          ...member,
          activeTaskCount: mTasks.length,
          estimatedHours: estHours,
          utilizationPercent: utilization,
          isOverloaded: utilization >= 90 || mTasks.length >= 8,
        };
      });

      return {
        ...team,
        members: memberWorkloads,
        activeTaskCount: teamTasks.length,
        assignedProjects: teamProjects,
        overloadedCount: memberWorkloads.filter((m) => m.isOverloaded).length,
      };
    });

    res.json({ teams: enriched });
  } catch (err) {
    next(err);
  }
};

exports.createTeam = async (req, res, next) => {
  try {
    const { name, department, description, lead, members } = req.body;
    if (!name || !department) {
      return res.status(400).json({ message: 'Team name and department are required.' });
    }

    const memberIds = Array.isArray(members) ? [...new Set(members.map(String))] : [];
    if (lead && !memberIds.includes(String(lead))) {
      memberIds.push(String(lead));
    }

    const team = await Team.create({
      name,
      department,
      description,
      lead: lead || null,
      members: memberIds,
    });

    const populated = await Team.findById(team._id)
      .populate('lead', 'name email designation')
      .populate('members', 'name email designation');

    await logActivity({
      actor: req.user._id,
      action: 'TEAM_CREATED',
      entityType: 'Team',
      entityId: team._id,
      details: `Created team ${team.name} (${team.department})`,
    });

    if (lead) {
      await createNotification({
        recipient: lead,
        type: 'general',
        title: 'Team Lead Assignment',
        message: `You have been assigned as Team Lead for ${team.name}.`,
        link: '/teams',
        entityType: 'Team',
        entityId: team._id,
      });
    }

    res.status(201).json({ team: populated });
  } catch (err) {
    next(err);
  }
};

exports.updateTeam = async (req, res, next) => {
  try {
    const { name, department, description, lead, members } = req.body;
    const existing = await Team.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: 'Team not found.' });
    }

    const memberIds = Array.isArray(members)
      ? [...new Set(members.map(String))]
      : existing.members.map(String);
    if (lead && !memberIds.includes(String(lead))) {
      memberIds.push(String(lead));
    }

    const prevMemberSet = new Set(existing.members.map(String));
    const newlyAdded = memberIds.filter((id) => !prevMemberSet.has(id));

    existing.name = name ?? existing.name;
    existing.department = department ?? existing.department;
    existing.description = description ?? existing.description;
    existing.lead = lead !== undefined ? lead : existing.lead;
    existing.members = memberIds;

    await existing.save();

    const populated = await Team.findById(existing._id)
      .populate('lead', 'name email designation')
      .populate('members', 'name email designation');

    await logActivity({
      actor: req.user._id,
      action: 'TEAM_UPDATED',
      entityType: 'Team',
      entityId: existing._id,
      details: `Updated team ${existing.name}`,
    });

    for (const memberId of newlyAdded) {
      await createNotification({
        recipient: memberId,
        type: 'general',
        title: 'Added to Team',
        message: `You were added to team ${existing.name}.`,
        link: '/teams',
        entityType: 'Team',
        entityId: existing._id,
      });
    }

    res.json({ team: populated });
  } catch (err) {
    next(err);
  }
};

exports.deleteTeam = async (req, res, next) => {
  try {
    const team = await Team.findByIdAndDelete(req.params.id);
    if (!team) {
      return res.status(404).json({ message: 'Team not found.' });
    }
    await logActivity({
      actor: req.user._id,
      action: 'TEAM_DELETED',
      entityType: 'Team',
      entityId: team._id,
      details: `Deleted team ${team.name}`,
    });
    res.json({ message: 'Team deleted successfully.' });
  } catch (err) {
    next(err);
  }
};
