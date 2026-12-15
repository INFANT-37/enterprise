const express = require('express');
const router = express.Router();
const clientController = require('../controllers/clientController');
const { protect, authorize } = require('../middleware/auth');
const { ROLES } = require('../config/constants');

router.use(protect);
router.get('/', clientController.getClients);
router.get('/:id', clientController.getClientById);
router.post('/', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER), clientController.createClient);
router.put('/:id', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER), clientController.updateClient);
router.delete('/:id', authorize(ROLES.SUPER_ADMIN, ROLES.PROJECT_MANAGER), clientController.deleteClient);

module.exports = router;
