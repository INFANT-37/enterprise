const express = require('express');
const router = express.Router();
const teamController = require('../controllers/teamController');
const { protect, authorize } = require('../middleware/auth');
const { ROLES } = require('../config/constants');

router.use(protect);
router.get('/', teamController.getTeams);
router.post('/', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER, ROLES.TEAM_LEAD), teamController.createTeam);
router.put('/:id', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER, ROLES.TEAM_LEAD), teamController.updateTeam);
router.delete('/:id', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER), teamController.deleteTeam);

module.exports = router;
