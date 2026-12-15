const express = require('express');
const router = express.Router();
const systemController = require('../controllers/systemController');
const { protect } = require('../middleware/auth');

router.use(protect);

// Notifications
router.get('/notifications', systemController.getNotifications);
router.patch('/notifications/read-all', systemController.markAllNotificationsRead);
router.patch('/notifications/:id/read', systemController.markNotificationRead);
router.post('/notifications/check-deadlines', systemController.scanAndEmitDeadlineAlerts);

// Activity logs
router.get('/activity', systemController.getActivityLogs);

// Organization settings
router.get('/settings', systemController.getOrganizationSettings);
router.put('/settings', systemController.updateOrganizationSettings);

module.exports = router;
