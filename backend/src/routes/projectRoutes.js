const express = require('express');
const router = express.Router();
const projectController = require('../controllers/projectController');
const { protect, authorize } = require('../middleware/auth');
const { ROLES } = require('../config/constants');

router.use(protect);
router.get('/', projectController.getProjects);
router.get('/:id', projectController.getProjectById);
router.post('/', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER), projectController.createProject);
router.put('/:id', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER), projectController.updateProject);
router.delete('/:id', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER), projectController.deleteProject);

router.post('/:id/milestones', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER), projectController.createMilestone);
router.patch(
  '/milestones/:milestoneId/approve',
  authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER),
  projectController.approveMilestone
);

module.exports = router;
