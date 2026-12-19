const AuditLog = require('../models/AuditLog');

async function logAudit({
  invoiceId,
  userId,
  action,
  previousValue = null,
  newValue = null,
  notes = null,
}) {
  return AuditLog.create({
    invoiceId,
    userId,
    action,
    previousValue,
    newValue,
    notes,
    timestamp: new Date(),
  });
}

async function getInvoiceAuditLogs(invoiceId) {
  return AuditLog.find({ invoiceId })
    .populate('userId', 'name email role')
    .sort({ timestamp: -1 });
}

module.exports = {
  logAudit,
  getInvoiceAuditLogs,
};

