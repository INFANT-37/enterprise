const express = require('express');
const router = express.Router();
const schedulingController = require('../controllers/schedulingController');
const { protect, authorize } = require('../middleware/auth');
const { ROLES } = require('../config/constants');

router.use(protect);
router.get('/critical-path/:projectId', schedulingController.getCriticalPath);
router.post(
  '/analyze-delay',
  authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER, ROLES.TEAM_LEAD),
  schedulingController.analyzeDelay
);
router.post(
  '/apply-revised-plan',
  authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER),
  schedulingController.applyRevisedPlan
);

module.exports = router;
