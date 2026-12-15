const express = require('express');
const router = express.Router();
const fileController = require('../controllers/fileAndDeliverableController');
const { protect, authorize } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const { ROLES } = require('../config/constants');

router.use(protect);
router.post(
  '/upload',
  authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER, ROLES.TEAM_LEAD, ROLES.TEAM_MEMBER),
  upload.single('file'),
  fileController.uploadDeliverableOrVersion
);
router.get('/all', fileController.getAllAccessibleFiles);
router.get('/project/:projectId', fileController.getProjectFiles);
router.get('/download/:versionId', fileController.downloadVersionFile);
router.get('/task-attachment/:taskId/:storedFileName', fileController.downloadTaskAttachment);

module.exports = router;
