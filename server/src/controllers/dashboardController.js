const Invoice = require('../models/Invoice');
const {
  USER_ROLES,
  VALIDATION_STATUS,
  REVIEW_STATUS,
} = require('../constants/invoiceConstants');
const { sendSuccess } = require('../utils/apiResponse');

async function getStats(req, res, next) {
  try {
    const matchFilter = {};
    if (req.user.role !== USER_ROLES.ADMIN) {
      matchFilter.uploadedBy = req.user._id;
    }

    const [
      totalInvoices,
      readyForReview,
      needsAttention,
      blocked,
      approved,
      rejected,
      pendingApproval,
      monthlyAgg,
    ] = await Promise.all([
      Invoice.countDocuments(matchFilter),
      Invoice.countDocuments({
        ...matchFilter,
        'validationResults.status': VALIDATION_STATUS.READY_FOR_REVIEW,
      }),
      Invoice.countDocuments({
        ...matchFilter,
        'validationResults.status': VALIDATION_STATUS.NEEDS_ATTENTION,
      }),
      Invoice.countDocuments({
        ...matchFilter,
        'validationResults.status': VALIDATION_STATUS.BLOCKED,
      }),
      Invoice.countDocuments({
        ...matchFilter,
        reviewStatus: REVIEW_STATUS.APPROVED,
      }),
      Invoice.countDocuments({
        ...matchFilter,
        reviewStatus: REVIEW_STATUS.REJECTED,
      }),
      Invoice.countDocuments({
        ...matchFilter,
        reviewStatus: REVIEW_STATUS.PENDING_APPROVAL,
      }),
      Invoice.aggregate([
        { $match: matchFilter },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' },
            },
            count: { $sum: 1 },
            totalAmount: { $sum: { $ifNull: ['$grandTotal', 0] } },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
        { $limit: 12 },
      ]),
    ]);

    const monthNames = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];

    const monthlyVolume = monthlyAgg.map((m) => ({
      month: `${monthNames[m._id.month - 1]} ${m._id.year}`,
      count: m.count,
      totalAmount: Number(m.totalAmount.toFixed(2)),
    }));

    const statusDistribution = [
      { name: 'Ready for Review', value: readyForReview, color: '#10b981' },
      { name: 'Needs Attention', value: needsAttention, color: '#f59e0b' },
      { name: 'Blocked', value: blocked, color: '#ef4444' },
    ];

    sendSuccess(res, {
      stats: {
        totalInvoices,
        uploadedInvoices: totalInvoices,
        readyForReview,
        needsAttention,
        blocked,
        approved,
        rejected,
        pendingApproval,
      },
      statusDistribution,
      monthlyVolume,
    });
  } catch (error) {
    next(error);
  }
}

async function getRecentInvoices(req, res, next) {
  try {
    const query = {};
    if (req.user.role !== USER_ROLES.ADMIN) {
      query.uploadedBy = req.user._id;
    }

    const invoices = await Invoice.find(query)
      .populate('uploadedBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(8);

    sendSuccess(res, { invoices });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getStats,
  getRecentInvoices,
};

