const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { protect, authorize } = require('../middleware/auth');
const { ROLES } = require('../config/constants');

router.use(protect);
router.get('/', userController.getUsers);
router.post('/', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER), userController.createUser);
router.put('/:id', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER), userController.updateUser);
router.delete('/:id', authorize(ROLES.SUPER_ADMIN), userController.deleteUser);

module.exports = router;
