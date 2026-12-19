const fs = require('fs');
const path = require('path');
const Invoice = require('../models/Invoice');
const AuditLog = require('../models/AuditLog');
const invoiceService = require('../services/invoiceService');
const auditService = require('../services/auditService');
const { USER_ROLES, REVIEW_STATUS, AUDIT_ACTIONS } = require('../constants/invoiceConstants');
const { sendSuccess, AppError } = require('../utils/apiResponse');

function canAccessInvoice(invoice, user) {
  if (user.role === USER_ROLES.ADMIN) return true;
  const uploaderId = invoice.uploadedBy?._id
    ? invoice.uploadedBy._id.toString()
    : invoice.uploadedBy?.toString();
  return uploaderId === user._id.toString();
}

async function uploadInvoice(req, res, next) {
  try {
    if (!req.file) {
      return next(new AppError('Please select a PDF, JPG, JPEG, or PNG file to upload.', 400));
    }

    const invoice = await invoiceService.createUploadedInvoice(req.file, req.user._id);

    // Automatically trigger extraction & validation if requested (default true)
    const autoExtract = req.body.autoExtract !== 'false';
    if (autoExtract) {
      try {
        const processed = await invoiceService.runExtractionAndValidation(
          invoice._id,
          req.user._id
        );
        return sendSuccess(
          res,
          { invoice: processed },
          'Invoice uploaded and processed successfully',
          201
        );
      } catch (extractErr) {
        // Return the uploaded invoice even if extraction failed so user can retry
        const failedInvoice = await Invoice.findById(invoice._id);
        return sendSuccess(
          res,
          { invoice: failedInvoice, extractionError: extractErr.message },
          'Invoice uploaded, but AI extraction failed. You can retry extraction.',
          201
        );
      }
    }

    sendSuccess(res, { invoice }, 'Invoice uploaded successfully', 201);
  } catch (error) {
    next(error);
  }
}

async function listInvoices(req, res, next) {
  try {
    const {
      page = 1,
      limit = 10,
      search,
      validationStatus,
      reviewStatus,
      vendor,
      invoiceNumber,
      startDate,
      endDate,
      minAmount,
      maxAmount,
    } = req.query;

    const query = {};
    if (req.user.role !== USER_ROLES.ADMIN) {
      query.uploadedBy = req.user._id;
    }

    if (validationStatus) {
      query['validationResults.status'] = validationStatus;
    }
    if (reviewStatus) {
      query.reviewStatus = reviewStatus;
    }
    if (vendor) {
      query['vendor.name'] = { $regex: vendor, $options: 'i' };
    }
    if (invoiceNumber) {
      query.invoiceNumber = { $regex: invoiceNumber, $options: 'i' };
    }
    if (search) {
      query.$or = [
        { 'vendor.name': { $regex: search, $options: 'i' } },
        { invoiceNumber: { $regex: search, $options: 'i' } },
        { originalFileName: { $regex: search, $options: 'i' } },
      ];
    }
    if (startDate || endDate) {
      query.invoiceDate = {};
      if (startDate) query.invoiceDate.$gte = new Date(startDate);
      if (endDate) query.invoiceDate.$lte = new Date(endDate);
    }
    if (minAmount !== undefined || maxAmount !== undefined) {
      query.grandTotal = {};
      if (minAmount !== undefined && minAmount !== '') query.grandTotal.$gte = Number(minAmount);
      if (maxAmount !== undefined && maxAmount !== '') query.grandTotal.$lte = Number(maxAmount);
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
    const skip = (pageNum - 1) * limitNum;

    const [invoices, total] = await Promise.all([
      Invoice.find(query)
        .populate('uploadedBy', 'name email role')
        .populate('approvedBy', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      Invoice.countDocuments(query),
    ]);

    sendSuccess(res, {
      invoices,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    next(error);
  }
}

async function getInvoiceById(req, res, next) {
  try {
    const invoice = await Invoice.findById(req.params.id)
      .populate('uploadedBy', 'name email role')
      .populate('approvedBy', 'name email')
      .populate('rejectedBy', 'name email');

    if (!invoice) {
      return next(new AppError('Invoice not found.', 404));
    }
    if (!canAccessInvoice(invoice, req.user)) {
      return next(new AppError('You do not have permission to view this invoice.', 403));
    }

    sendSuccess(res, { invoice });
  } catch (error) {
    next(error);
  }
}

async function updateInvoice(req, res, next) {
  try {
    const existing = await Invoice.findById(req.params.id);
    if (!existing) {
      return next(new AppError('Invoice not found.', 404));
    }
    if (!canAccessInvoice(existing, req.user)) {
      return next(new AppError('You do not have permission to edit this invoice.', 403));
    }

    const invoice = await invoiceService.updateInvoiceFields(
      req.params.id,
      req.body,
      req.user._id
    );
    sendSuccess(res, { invoice }, 'Invoice updated and revalidated');
  } catch (error) {
    next(error);
  }
}

async function deleteInvoice(req, res, next) {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return next(new AppError('Invoice not found.', 404));
    }
    if (!canAccessInvoice(invoice, req.user)) {
      return next(new AppError('You do not have permission to delete this invoice.', 403));
    }
    if (invoice.reviewStatus === REVIEW_STATUS.APPROVED) {
      return next(new AppError('Approved invoices cannot be deleted.', 400));
    }

    if (invoice.storedFileLocation && fs.existsSync(invoice.storedFileLocation)) {
      fs.unlink(invoice.storedFileLocation, () => {});
    }

    await auditService.logAudit({
      invoiceId: invoice._id,
      userId: req.user._id,
      action: AUDIT_ACTIONS.INVOICE_DELETED,
      previousValue: {
        originalFileName: invoice.originalFileName,
        invoiceNumber: invoice.invoiceNumber,
      },
      notes: 'Invoice deleted',
    });

    await Invoice.deleteOne({ _id: invoice._id });
    sendSuccess(res, null, 'Invoice deleted successfully');
  } catch (error) {
    next(error);
  }
}

async function extractInvoice(req, res, next) {
  try {
    const existing = await Invoice.findById(req.params.id);
    if (!existing) {
      return next(new AppError('Invoice not found.', 404));
    }
    if (!canAccessInvoice(existing, req.user)) {
      return next(new AppError('You do not have permission to process this invoice.', 403));
    }

    const invoice = await invoiceService.runExtractionAndValidation(req.params.id, req.user._id);
    sendSuccess(res, { invoice }, 'Invoice extracted and validated');
  } catch (error) {
    next(error);
  }
}

async function revalidateInvoice(req, res, next) {
  try {
    const existing = await Invoice.findById(req.params.id);
    if (!existing) {
      return next(new AppError('Invoice not found.', 404));
    }
    if (!canAccessInvoice(existing, req.user)) {
      return next(new AppError('You do not have permission to revalidate this invoice.', 403));
    }

    const invoice = await invoiceService.revalidateInvoice(req.params.id, req.user._id);
    sendSuccess(res, { invoice }, 'Invoice revalidated');
  } catch (error) {
    next(error);
  }
}

async function previewInvoiceFile(req, res, next) {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return next(new AppError('Invoice not found.', 404));
    }
    if (!canAccessInvoice(invoice, req.user)) {
      return next(new AppError('You do not have permission to access this document.', 403));
    }
    if (!invoice.storedFileLocation || !fs.existsSync(invoice.storedFileLocation)) {
      return next(new AppError('Document file not found on server.', 404));
    }

    res.setHeader('Content-Type', invoice.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${path.basename(invoice.originalFileName)}"`
    );
    fs.createReadStream(invoice.storedFileLocation).pipe(res);
  } catch (error) {
    next(error);
  }
}

async function getValidationResults(req, res, next) {
  try {
    const invoice = await Invoice.findById(req.params.id).select(
      'validationResults extractionConfidence uploadedBy'
    );
    if (!invoice) {
      return next(new AppError('Invoice not found.', 404));
    }
    if (!canAccessInvoice(invoice, req.user)) {
      return next(new AppError('You do not have permission to view this invoice.', 403));
    }
    sendSuccess(res, {
      validationResults: invoice.validationResults,
      extractionConfidence: invoice.extractionConfidence,
    });
  } catch (error) {
    next(error);
  }
}

async function getDuplicates(req, res, next) {
  try {
    const invoice = await Invoice.findById(req.params.id).select('duplicateMatches uploadedBy');
    if (!invoice) {
      return next(new AppError('Invoice not found.', 404));
    }
    if (!canAccessInvoice(invoice, req.user)) {
      return next(new AppError('You do not have permission to view this invoice.', 403));
    }
    sendSuccess(res, { duplicateMatches: invoice.duplicateMatches });
  } catch (error) {
    next(error);
  }
}

async function submitForReview(req, res, next) {
  try {
    const existing = await Invoice.findById(req.params.id);
    if (!existing) {
      return next(new AppError('Invoice not found.', 404));
    }
    if (!canAccessInvoice(existing, req.user)) {
      return next(new AppError('You do not have permission to submit this invoice.', 403));
    }

    const invoice = await invoiceService.submitForApproval(req.params.id, req.user._id);
    sendSuccess(res, { invoice }, 'Invoice submitted for approval');
  } catch (error) {
    next(error);
  }
}

async function approveInvoice(req, res, next) {
  try {
    const invoice = await invoiceService.approveInvoice(req.params.id, req.user._id);
    sendSuccess(res, { invoice }, 'Invoice approved');
  } catch (error) {
    next(error);
  }
}

async function rejectInvoice(req, res, next) {
  try {
    const invoice = await invoiceService.rejectInvoice(
      req.params.id,
      req.body.reason,
      req.user._id
    );
    sendSuccess(res, { invoice }, 'Invoice rejected');
  } catch (error) {
    next(error);
  }
}

async function resolveDuplicate(req, res, next) {
  try {
    const invoice = await invoiceService.resolveDuplicate(
      req.params.id,
      req.body.matchId,
      req.body.resolutionNote,
      req.user._id
    );
    sendSuccess(res, { invoice }, 'Duplicate match resolved');
  } catch (error) {
    next(error);
  }
}

async function getInvoiceAudit(req, res, next) {
  try {
    const invoice = await Invoice.findById(req.params.id).select('uploadedBy');
    if (!invoice) {
      return next(new AppError('Invoice not found.', 404));
    }
    if (!canAccessInvoice(invoice, req.user)) {
      return next(new AppError('You do not have permission to view audit logs.', 403));
    }

    const logs = await auditService.getInvoiceAuditLogs(req.params.id);
    sendSuccess(res, { logs });
  } catch (error) {
    next(error);
  }
}

async function listAllAuditLogs(req, res, next) {
  try {
    const limit = Math.min(100, parseInt(req.query.limit, 10) || 50);
    const logs = await AuditLog.find()
      .populate('userId', 'name email role')
      .populate('invoiceId', 'invoiceNumber originalFileName vendor.name')
      .sort({ timestamp: -1 })
      .limit(limit);

    sendSuccess(res, { logs });
  } catch (error) {
    next(error);
  }
}

async function deleteAllInvoices(req, res, next) {
  try {
    const invoices = await Invoice.find().select('storedFileLocation');
    for (const inv of invoices) {
      if (inv.storedFileLocation && fs.existsSync(inv.storedFileLocation)) {
        fs.unlink(inv.storedFileLocation, () => {});
      }
    }
    await AuditLog.deleteMany({});
    const result = await Invoice.deleteMany({});
    sendSuccess(res, { deletedCount: result.deletedCount }, 'All invoices deleted successfully');
  } catch (error) {
    next(error);
  }
}

module.exports = {
  uploadInvoice,
  listInvoices,
  getInvoiceById,
  updateInvoice,
  deleteInvoice,
  deleteAllInvoices,
  extractInvoice,
  revalidateInvoice,
  previewInvoiceFile,
  getValidationResults,
  getDuplicates,
  submitForReview,
  approveInvoice,
  rejectInvoice,
  resolveDuplicate,
  getInvoiceAudit,
  listAllAuditLogs,
};

