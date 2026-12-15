const express = require('express');
const router = express.Router();
const analyticsController = require('../controllers/analyticsController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/dashboard', analyticsController.getDashboardAnalytics);
router.get('/team-workload', analyticsController.getTeamWorkload);

module.exports = router;
