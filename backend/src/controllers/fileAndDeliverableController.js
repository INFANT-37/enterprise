const path = require('path');
const fs = require('fs');
const Deliverable = require('../models/Deliverable');
const DeliverableVersion = require('../models/DeliverableVersion');
const Review = require('../models/Review');
const Project = require('../models/Project');
const Team = require('../models/Team');
const Task = require('../models/Task');
const { ROLES } = require('../config/constants');
const { canAccessProject } = require('../middleware/auth');
const { detectFileCategory, uploadDir } = require('../middleware/upload');
const { storeUploadedFile } = require('../services/storageService');
const {
  createNotification,
  createBulkNotifications,
  logActivity,
} = require('../services/notificationService');

function buildVersionedFileName(originalName, title, versionNumber) {
  const ext = path.extname(originalName);
  const rawBase = title
    ? title.trim().replace(/[^a-zA-Z0-9_-]+/g, '_')
    : path.basename(originalName, ext).replace(/_v\d+$/i, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const cleanBase = rawBase.replace(/^_+|_+$/g, '') || 'Asset';
  return `${cleanBase}_v${versionNumber}${ext}`;
}

exports.uploadDeliverableOrVersion = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Please attach a valid file to upload.' });
    }

    const { projectId, taskId, deliverableId, title, description, versionDescription } = req.body;
    if (!projectId && !deliverableId) {
      return res.status(400).json({ message: 'projectId (or deliverableId) is required.' });
    }

    let deliverable = null;
    let project = null;

    if (deliverableId) {
      deliverable = await Deliverable.findById(deliverableId);
      if (!deliverable) return res.status(404).json({ message: 'Deliverable not found.' });
      project = await Project.findById(deliverable.project);
    } else {
      project = await Project.findById(projectId);
      if (!project) return res.status(404).json({ message: 'Project not found.' });
    }

    const permitted = await canAccessProject(req.user, project, Team, Task);
    if (!permitted) {
      return res.status(403).json({ message: 'Not authorized to upload files to this project.' });
    }

    if (!deliverable) {
      const deliverableTitle = title || path.basename(req.file.originalname, path.extname(req.file.originalname));
      deliverable = await Deliverable.create({
        title: deliverableTitle,
        baseName: deliverableTitle.replace(/[^a-zA-Z0-9_-]+/g, '_'),
        description: description || '',
        project: project._id,
        task: taskId || null,
        uploadedBy: req.user._id,
        currentVersion: 0,
        status: 'Submitted',
      });
    }

    const nextVersionNumber = (deliverable.currentVersion || 0) + 1;
    const stored = await storeUploadedFile(req.file, `proflow/projects/${project._id}`);
    const versionedFileName = buildVersionedFileName(
      req.file.originalname,
      deliverable.baseName || deliverable.title,
      nextVersionNumber
    );

    const version = await DeliverableVersion.create({
      deliverable: deliverable._id,
      project: project._id,
      versionNumber: nextVersionNumber,
      versionedFileName,
      originalFileName: req.file.originalname,
      storedFileName: stored.storedFileName,
      filePath: stored.filePath,
      fileUrl: stored.fileUrl,
      cloudinaryPublicId: stored.cloudinaryPublicId,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      fileCategory: detectFileCategory(req.file.originalname),
      description: versionDescription || description || `Version ${nextVersionNumber} upload`,
      uploadedBy: req.user._id,
      isApproved: false,
    });

    deliverable.currentVersion = nextVersionNumber;
    deliverable.status = 'In Review';
    await deliverable.save();

    // Auto-create initial Team Lead Review stage
    const review = await Review.create({
      deliverable: deliverable._id,
      version: version._id,
      project: project._id,
      stage: 'team_lead',
      decision: 'Pending',
    });

    await logActivity({
      actor: req.user._id,
      action: nextVersionNumber === 1 ? 'FILE_UPLOADED' : 'VERSION_SUBMITTED',
      entityType: 'DeliverableVersion',
      entityId: version._id,
      project: project._id,
      details: `Uploaded ${versionedFileName} (v${nextVersionNumber}) for "${deliverable.title}"`,
    });

    // Notify Team Leads and Project Manager
    const teams = await Team.find({ _id: { $in: project.assignedTeams || [] } }).select('lead');
    const recipients = [
      project.projectManager,
      ...teams.map((t) => t.lead),
    ].filter((id) => id && String(id) !== String(req.user._id));

    await createBulkNotifications(recipients, {
      type: 'deliverable_uploaded',
      title: `Deliverable v${nextVersionNumber} Uploaded`,
      message: `${req.user.name} uploaded ${versionedFileName} in ${project.name} for Team Lead review.`,
      link: '/reviews',
      entityType: 'Deliverable',
      entityId: deliverable._id,
    });

    res.status(201).json({ deliverable, version, review });
  } catch (err) {
    next(err);
  }
};

exports.getProjectFiles = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.projectId);
    if (!project) return res.status(404).json({ message: 'Project not found.' });

    const permitted = await canAccessProject(req.user, project, Team, Task);
    if (!permitted) {
      return res.status(403).json({ message: 'Access denied to this project assets.' });
    }

    const versions = await DeliverableVersion.find({ project: project._id })
      .populate('deliverable', 'title status currentVersion task')
      .populate('uploadedBy', 'name email designation')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ files: versions });
  } catch (err) {
    next(err);
  }
};

exports.getAllAccessibleFiles = async (req, res, next) => {
  try {
    const { projectId, category, search } = req.query;
    const projects = await Project.find().select('name code client projectManager assignedTeams assignedMembers createdBy');

    const permittedIds = [];
    for (const p of projects) {
      if (await canAccessProject(req.user, p, Team, Task)) {
        permittedIds.push(p._id);
      }
    }

    const query = { project: { $in: permittedIds } };
    if (projectId) {
      if (!permittedIds.some((id) => String(id) === String(projectId))) {
        return res.status(403).json({ message: 'Access denied to project files.' });
      }
      query.project = projectId;
    }
    if (category) query.fileCategory = category;
    if (search) {
      query.$or = [
        { versionedFileName: { $regex: search, $options: 'i' } },
        { originalFileName: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    const files = await DeliverableVersion.find(query)
      .populate('project', 'name code')
      .populate('deliverable', 'title status currentVersion')
      .populate('uploadedBy', 'name email designation avatarColor')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ files });
  } catch (err) {
    next(err);
  }
};

exports.downloadVersionFile = async (req, res, next) => {
  try {
    const version = await DeliverableVersion.findById(req.params.versionId);
    if (!version) return res.status(404).json({ message: 'File version not found.' });

    const project = await Project.findById(version.project);
    const permitted = await canAccessProject(req.user, project, Team, Task);
    if (!permitted) {
      return res.status(403).json({ message: 'You are not authorized to download this file.' });
    }

    if (version.fileUrl && version.fileUrl.startsWith('http')) {
      return res.redirect(version.fileUrl);
    }

    const filePath = version.filePath && fs.existsSync(version.filePath)
      ? version.filePath
      : path.join(uploadDir, version.storedFileName);

    if (!fs.existsSync(filePath)) {
      // Seeded demo files may be virtual metadata without binary blobs on disk; generate a clean placeholder manifest download or 404?
      // Better: create real demo sample files in uploads during seed so downloads ALWAYS work with real files!
      return res.status(404).json({ message: 'File not found on storage server.' });
    }

    res.download(filePath, version.versionedFileName || version.originalFileName);
  } catch (err) {
    next(err);
  }
};

exports.downloadTaskAttachment = async (req, res, next) => {
  try {
    const { taskId, storedFileName } = req.params;
    const task = await Task.findById(taskId);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const project = await Project.findById(task.project);
    const permitted = await canAccessProject(req.user, project, Team, Task);
    if (!permitted) {
      return res.status(403).json({ message: 'Not authorized to download this attachment.' });
    }

    const att = (task.attachments || []).find((a) => a.storedFileName === storedFileName);
    if (!att) return res.status(404).json({ message: 'Attachment not found.' });

    const safeFileName = path.basename(storedFileName);
    const fullPath = path.join(uploadDir, safeFileName);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ message: 'Attachment binary not found.' });
    }

    res.download(fullPath, att.fileName);
  } catch (err) {
    next(err);
  }
};

exports.getDeliverables = async (req, res, next) => {
  try {
    const { projectId, status } = req.query;
    const projects = await Project.find().select('name code client projectManager assignedTeams assignedMembers createdBy');
    const permittedIds = [];
    for (const p of projects) {
      if (await canAccessProject(req.user, p, Team, Task)) {
        permittedIds.push(p._id);
      }
    }

    const query = { project: { $in: permittedIds } };
    if (projectId) query.project = projectId;
    if (status) query.status = status;

    const deliverables = await Deliverable.find(query)
      .populate('project', 'name code category client')
      .populate('task', 'taskCode title status')
      .populate('uploadedBy', 'name email designation avatarColor')
      .populate('approvedVersion')
      .sort({ updatedAt: -1 })
      .lean();

    const delivIds = deliverables.map((d) => d._id);
    const [versions, reviews] = await Promise.all([
      DeliverableVersion.find({ deliverable: { $in: delivIds } })
        .populate('uploadedBy', 'name email designation')
        .sort({ versionNumber: -1 })
        .lean(),
      Review.find({ deliverable: { $in: delivIds } })
        .populate('reviewer', 'name email role')
        .populate('version', 'versionNumber versionedFileName')
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const enriched = deliverables.map((d) => ({
      ...d,
      versions: versions.filter((v) => String(v.deliverable) === String(d._id)),
      reviews: reviews.filter((r) => String(r.deliverable) === String(d._id)),
    }));

    res.json({ deliverables: enriched });
  } catch (err) {
    next(err);
  }
};

exports.getReviews = async (req, res, next) => {
  try {
    const { decision, projectId } = req.query;
    const projects = await Project.find().select('name code client projectManager assignedTeams assignedMembers createdBy');
    const permittedIds = [];
    for (const p of projects) {
      if (await canAccessProject(req.user, p, Team, Task)) {
        permittedIds.push(p._id);
      }
    }

    const query = { project: { $in: permittedIds } };
    if (decision) query.decision = decision;
    if (projectId) query.project = projectId;

    const reviews = await Review.find(query)
      .populate('project', 'name code')
      .populate({
        path: 'deliverable',
        populate: { path: 'uploadedBy', select: 'name email' },
      })
      .populate('version', 'versionNumber versionedFileName fileSize fileCategory createdAt')
      .populate('reviewer', 'name email role')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ reviews });
  } catch (err) {
    next(err);
  }
};

exports.createReview = async (req, res, next) => {
  try {
    const { deliverableId, versionId, stage, decision, feedback } = req.body;
    const deliverable = await Deliverable.findById(deliverableId);
    if (!deliverable) return res.status(404).json({ message: 'Deliverable not found.' });

    const review = await Review.create({
      deliverable: deliverable._id,
      version: versionId || deliverable.approvedVersion,
      project: deliverable.project,
      stage: stage || 'team_lead',
      reviewer: req.user._id,
      decision: decision || 'Pending',
      feedback: feedback || '',
      decidedAt: decision && decision !== 'Pending' ? new Date() : null,
    });

    res.status(201).json({ review });
  } catch (err) {
    next(err);
  }
};

exports.submitReviewDecision = async (req, res, next) => {
  try {
    const { decision, feedback } = req.body;
    if (!['Approved', 'Changes Requested', 'Rejected'].includes(decision)) {
      return res.status(400).json({ message: 'Decision must be Approved, Changes Requested, or Rejected.' });
    }

    const review = await Review.findById(req.params.id);
    if (!review) return res.status(404).json({ message: 'Review record not found.' });

    const deliverable = await Deliverable.findById(review.deliverable);
    const project = await Project.findById(review.project);
    if (!deliverable || !project) {
      return res.status(404).json({ message: 'Linked deliverable or project not found.' });
    }

    // Role checks per review stage
    if (review.stage === 'team_lead' && ![ROLES.TEAM_LEAD, ROLES.PROJECT_MANAGER, ROLES.SUPER_ADMIN].includes(req.user.role)) {
      return res.status(403).json({ message: 'Only Team Lead, Project Manager, or Super Admin can complete Team Lead review.' });
    }
    if (review.stage === 'project_manager' && ![ROLES.PROJECT_MANAGER, ROLES.SUPER_ADMIN].includes(req.user.role)) {
      return res.status(403).json({ message: 'Only Project Manager or Super Admin can grant Final PM Approval.' });
    }
    if (review.stage === 'client' && ![ROLES.CLIENT, ROLES.PROJECT_MANAGER, ROLES.SUPER_ADMIN].includes(req.user.role)) {
      return res.status(403).json({ message: 'Only Client or Project Manager can complete Client Sign-off.' });
    }

    review.reviewer = req.user._id;
    review.decision = decision;
    review.feedback = feedback || '';
    review.decidedAt = new Date();
    await review.save();

    if (decision === 'Approved') {
      if (review.stage === 'team_lead') {
        deliverable.status = 'Team Lead Approved';
        await deliverable.save();

        // Advance workflow to Project Manager Final Approval
        await Review.create({
          deliverable: deliverable._id,
          version: review.version,
          project: deliverable.project,
          stage: 'project_manager',
          decision: 'Pending',
        });

        await createNotification({
          recipient: project.projectManager,
          type: 'deliverable_uploaded',
          title: 'Ready for Final PM Approval',
          message: `Team Lead approved "${deliverable.title}" in ${project.name}. Awaiting PM final sign-off.`,
          link: '/reviews',
          entityType: 'Deliverable',
          entityId: deliverable._id,
        });
      } else if (review.stage === 'project_manager') {
        deliverable.status = 'Final Approved';
        deliverable.approvedVersion = review.version;
        deliverable.finalApprovedBy = req.user._id;
        deliverable.finalApprovedAt = new Date();
        await deliverable.save();

        await DeliverableVersion.findByIdAndUpdate(review.version, { isApproved: true });

        // Also open optional Client review stage if client exists
        const Client = require('../models/Client');
        const clientDoc = await Client.findById(project.client);
        if (clientDoc?.userAccount) {
          await Review.create({
            deliverable: deliverable._id,
            version: review.version,
            project: deliverable.project,
            stage: 'client',
            decision: 'Pending',
          });
          await createNotification({
            recipient: clientDoc.userAccount,
            type: 'deliverable_approved',
            title: 'Deliverable Ready for Client Review',
            message: `"${deliverable.title}" passed studio approval in ${project.name}.`,
            link: '/reviews',
            entityType: 'Deliverable',
            entityId: deliverable._id,
          });
        }
      } else if (review.stage === 'client') {
        deliverable.status = 'Final Approved';
        deliverable.approvedVersion = review.version;
        await deliverable.save();
        await DeliverableVersion.findByIdAndUpdate(review.version, { isApproved: true });
      }
    } else {
      deliverable.status = decision === 'Changes Requested' ? 'Changes Requested' : 'Rejected';
      await deliverable.save();
    }

    await logActivity({
      actor: req.user._id,
      action: decision === 'Approved' ? 'DELIVERABLE_APPROVED' : 'DELIVERABLE_REVIEWED',
      entityType: 'Review',
      entityId: review._id,
      project: deliverable.project,
      details: `${req.user.name} marked "${deliverable.title}" (${review.stage}) as ${decision}`,
    });

    await createNotification({
      recipient: deliverable.uploadedBy,
      type: decision === 'Approved' ? 'deliverable_approved' : 'deliverable_rejected',
      title: `Deliverable ${decision}`,
      message: `${req.user.name} marked "${deliverable.title}" as ${decision}. ${feedback ? `Feedback: ${feedback}` : ''}`,
      link: '/reviews',
      entityType: 'Deliverable',
      entityId: deliverable._id,
    });

    res.json({ review, deliverable });
  } catch (err) {
    next(err);
  }
};
