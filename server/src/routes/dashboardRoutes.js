const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { getStats, getRecentInvoices } = require('../controllers/dashboardController');

const router = express.Router();

router.use(protect);

router.get('/stats', getStats);
router.get('/recent-invoices', getRecentInvoices);

module.exports = router;

