const Client = require('../models/Client');
const Project = require('../models/Project');
const { ROLES } = require('../config/constants');
const { logActivity } = require('../services/notificationService');

exports.getClients = async (req, res, next) => {
  try {
    const { search, status } = req.query;
    const query = {};
    if (req.user.role === ROLES.CLIENT && req.user.clientProfile) {
      query._id = req.user.clientProfile;
    }
    if (status) query.status = status;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { companyName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }

    const clients = await Client.find(query).sort({ companyName: 1 }).lean();
    const projects = await Project.find({ client: { $in: clients.map((c) => c._id) } })
      .select('name code status category client expectedCompletionDate budget')
      .lean();

    const enriched = clients.map((c) => ({
      ...c,
      projects: projects.filter((p) => String(p.client) === String(c._id)),
    }));

    res.json({ clients: enriched });
  } catch (err) {
    next(err);
  }
};

exports.getClientById = async (req, res, next) => {
  try {
    const client = await Client.findById(req.params.id).lean();
    if (!client) {
      return res.status(404).json({ message: 'Client not found.' });
    }

    const projects = await Project.find({ client: client._id })
      .populate('projectManager', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ client: { ...client, projects } });
  } catch (err) {
    next(err);
  }
};

exports.createClient = async (req, res, next) => {
  try {
    const { name, companyName, email, phone, address, contactPerson, industry, notes, status } = req.body;
    if (!name || !companyName || !email) {
      return res.status(400).json({ message: 'Client name, company name, and email are required.' });
    }

    const client = await Client.create({
      name,
      companyName,
      email,
      phone,
      address,
      contactPerson,
      industry,
      notes,
      status,
    });

    await logActivity({
      actor: req.user._id,
      action: 'CLIENT_CREATED',
      entityType: 'Client',
      entityId: client._id,
      details: `Added client ${client.companyName} (${client.name})`,
    });

    res.status(201).json({ client });
  } catch (err) {
    next(err);
  }
};

exports.updateClient = async (req, res, next) => {
  try {
    const client = await Client.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!client) {
      return res.status(404).json({ message: 'Client not found.' });
    }

    await logActivity({
      actor: req.user._id,
      action: 'CLIENT_UPDATED',
      entityType: 'Client',
      entityId: client._id,
      details: `Updated client ${client.companyName}`,
    });

    res.json({ client });
  } catch (err) {
    next(err);
  }
};

exports.deleteClient = async (req, res, next) => {
  try {
    const projectCount = await Project.countDocuments({ client: req.params.id });
    if (projectCount > 0) {
      return res.status(400).json({
        message: `Cannot delete client with ${projectCount} linked project(s). Archive or reassign projects first.`,
      });
    }

    const client = await Client.findByIdAndDelete(req.params.id);
    if (!client) {
      return res.status(404).json({ message: 'Client not found.' });
    }

    await logActivity({
      actor: req.user._id,
      action: 'CLIENT_DELETED',
      entityType: 'Client',
      entityId: client._id,
      details: `Deleted client ${client.companyName}`,
    });

    res.json({ message: 'Client deleted successfully.' });
  } catch (err) {
    next(err);
  }
};
