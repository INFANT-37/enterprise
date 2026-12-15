const express = require('express');
const router = express.Router();
const fileController = require('../controllers/fileAndDeliverableController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/deliverables', fileController.getDeliverables);
router.get('/', fileController.getReviews);
router.post('/', fileController.createReview);
router.patch('/:id/decision', fileController.submitReviewDecision);

module.exports = router;
