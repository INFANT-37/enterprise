const express = require('express');
const router = express.Router();
const taskController = require('../controllers/taskController');
const { protect, authorize } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const { ROLES } = require('../config/constants');

router.use(protect);
router.get('/', taskController.getTasks);
router.get('/:id', taskController.getTaskById);
router.post('/', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER, ROLES.TEAM_LEAD), taskController.createTask);
router.put('/:id', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER, ROLES.TEAM_LEAD, ROLES.TEAM_MEMBER), taskController.updateTask);
router.patch('/:id/status', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER, ROLES.TEAM_LEAD, ROLES.TEAM_MEMBER), taskController.updateTaskStatus);
router.delete('/:id', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER, ROLES.TEAM_LEAD), taskController.deleteTask);

router.post('/:id/dependencies', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER, ROLES.TEAM_LEAD), taskController.addDependency);
router.delete('/:id/dependencies/:depId', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER, ROLES.TEAM_LEAD), taskController.removeDependency);
router.post('/:id/comments', taskController.addComment);
router.post('/:id/attachments', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER, ROLES.TEAM_LEAD, ROLES.TEAM_MEMBER), upload.single('file'), taskController.uploadTaskAttachment);

module.exports = router;
