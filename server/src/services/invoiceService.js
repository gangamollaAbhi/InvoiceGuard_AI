const fs = require('fs');
const Invoice = require('../models/Invoice');
const {
  PROCESSING_STATUS,
  VALIDATION_STATUS,
  REVIEW_STATUS,
  AUDIT_ACTIONS,
} = require('../constants/invoiceConstants');
const { computeFileHash, validateFileMagicBytes } = require('../utils/fileSecurityUtils');
const { normalizeVendorName, normalizeInvoiceNumber } = require('../utils/normalizeUtils');
const { extractTextFromDocument } = require('./ocrService');
const { extractInvoiceData } = require('./aiExtractionService');
const { detectDuplicates } = require('./duplicateService');
const { validateInvoice } = require('./validationService');
const { logAudit } = require('./auditService');
const { AppError } = require('../utils/apiResponse');

async function createUploadedInvoice(file, userId) {
  const isValidContent = validateFileMagicBytes(file.path, file.mimetype);
  if (!isValidContent) {
    fs.unlink(file.path, () => {});
    throw new AppError('File content does not match its declared type.', 400);
  }

  const fileHash = await computeFileHash(file.path);

  const invoice = await Invoice.create({
    uploadedBy: userId,
    originalFileName: file.originalname,
    storedFileLocation: file.path,
    mimeType: file.mimetype,
    fileSize: file.size,
    fileHash,
    processingStatus: PROCESSING_STATUS.UPLOADED,
    reviewStatus: REVIEW_STATUS.PENDING_REVIEW,
  });

  await logAudit({
    invoiceId: invoice._id,
    userId,
    action: AUDIT_ACTIONS.INVOICE_UPLOADED,
    newValue: {
      originalFileName: file.originalname,
      fileHash,
      mimeType: file.mimetype,
    },
    notes: 'Invoice document uploaded',
  });

  return invoice;
}

function mergeDuplicateResolutions(newMatches, existingMatches = []) {
  const resolvedMap = new Map();
  for (const m of existingMatches) {
    if (m.resolved) {
      resolvedMap.set(`${m.matchedInvoiceId.toString()}_${m.matchLevel}`, m);
    }
  }

  return newMatches.map((m) => {
    const key = `${m.matchedInvoiceId.toString()}_${m.matchLevel}`;
    const prev = resolvedMap.get(key);
    if (prev) {
      return {
        ...m,
        resolved: true,
        resolutionNote: prev.resolutionNote,
        resolvedBy: prev.resolvedBy,
        resolvedAt: prev.resolvedAt,
      };
    }
    return m;
  });
}

async function runExtractionAndValidation(invoiceId, userId) {
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) {
    throw new AppError('Invoice not found.', 404);
  }

  invoice.processingStatus = PROCESSING_STATUS.PROCESSING;
  invoice.extractionError = null;
  await invoice.save();

  try {
    const { text, method } = await extractTextFromDocument(
      invoice.storedFileLocation,
      invoice.mimeType
    );

    invoice.extractedText = text;
    invoice.extractionMethod = method;

    const { extracted, source } = await extractInvoiceData(text);
    invoice.extractionSource = source;

    invoice.vendor = {
      name: extracted.vendor?.name || null,
      normalizedName: normalizeVendorName(extracted.vendor?.name),
      address: extracted.vendor?.address || null,
      email: extracted.vendor?.email || null,
      phone: extracted.vendor?.phone || null,
      taxId: extracted.vendor?.taxId || null,
    };

    invoice.invoiceNumber = extracted.invoiceNumber || null;
    invoice.normalizedInvoiceNumber = normalizeInvoiceNumber(extracted.invoiceNumber);
    invoice.invoiceDate = extracted.invoiceDate ? new Date(extracted.invoiceDate) : null;
    invoice.dueDate = extracted.dueDate ? new Date(extracted.dueDate) : null;
    invoice.purchaseOrderNumber = extracted.purchaseOrderNumber || null;
    invoice.currency = extracted.currency || null;
    invoice.paymentTerms = extracted.paymentTerms || null;
    invoice.lineItems = extracted.lineItems || [];
    invoice.subtotal = extracted.subtotal ?? null;
    invoice.discount = extracted.discount ?? 0;
    invoice.taxAmount = extracted.taxAmount ?? null;
    invoice.shippingCharges = extracted.shippingCharges ?? 0;
    invoice.grandTotal = extracted.grandTotal ?? null;
    invoice.amountDue = extracted.amountDue ?? null;
    invoice.extractionConfidence = extracted.confidence || {};
    invoice.fieldEvidence = extracted.fieldEvidence || {};

    const rawDuplicates = await detectDuplicates(invoice);
    invoice.duplicateMatches = mergeDuplicateResolutions(rawDuplicates, invoice.duplicateMatches);

    invoice.validationResults = validateInvoice(invoice);
    invoice.processingStatus = PROCESSING_STATUS.COMPLETED;
    await invoice.save();

    await logAudit({
      invoiceId: invoice._id,
      userId,
      action: AUDIT_ACTIONS.EXTRACTION_COMPLETED,
      newValue: {
        extractionMethod: method,
        extractionSource: source,
        validationStatus: invoice.validationResults.status,
      },
      notes: `Extraction completed via ${source}`,
    });

    return invoice;
  } catch (error) {
    invoice.processingStatus = PROCESSING_STATUS.FAILED;
    invoice.extractionError = error.message;
    invoice.validationResults = {
      status: VALIDATION_STATUS.BLOCKED,
      issues: [
        {
          code: 'EXTRACTION_FAILED',
          severity: 'ERROR',
          field: null,
          message: error.message,
        },
      ],
      lastValidatedAt: new Date(),
    };
    await invoice.save();

    await logAudit({
      invoiceId: invoice._id,
      userId,
      action: AUDIT_ACTIONS.EXTRACTION_FAILED,
      notes: error.message,
    });

    throw error;
  }
}

async function updateInvoiceFields(invoiceId, updates, userId) {
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) {
    throw new AppError('Invoice not found.', 404);
  }

  if (invoice.reviewStatus === REVIEW_STATUS.APPROVED) {
    throw new AppError('Approved invoices cannot be edited.', 400);
  }

  const previousSnapshot = {
    vendor: invoice.vendor?.toObject ? invoice.vendor.toObject() : invoice.vendor,
    invoiceNumber: invoice.invoiceNumber,
    invoiceDate: invoice.invoiceDate,
    dueDate: invoice.dueDate,
    currency: invoice.currency,
    subtotal: invoice.subtotal,
    discount: invoice.discount,
    taxAmount: invoice.taxAmount,
    shippingCharges: invoice.shippingCharges,
    grandTotal: invoice.grandTotal,
    amountDue: invoice.amountDue,
  };

  if (updates.vendor) {
    invoice.vendor = {
      ...invoice.vendor.toObject(),
      ...updates.vendor,
      normalizedName: normalizeVendorName(
        updates.vendor.name !== undefined ? updates.vendor.name : invoice.vendor?.name
      ),
    };
  }

  const scalarFields = [
    'invoiceNumber',
    'purchaseOrderNumber',
    'currency',
    'paymentTerms',
    'subtotal',
    'discount',
    'taxAmount',
    'shippingCharges',
    'grandTotal',
    'amountDue',
  ];

  for (const field of scalarFields) {
    if (updates[field] !== undefined) {
      invoice[field] = updates[field];
    }
  }

  if (updates.invoiceNumber !== undefined) {
    invoice.normalizedInvoiceNumber = normalizeInvoiceNumber(updates.invoiceNumber);
  }
  if (updates.invoiceDate !== undefined) {
    invoice.invoiceDate = updates.invoiceDate ? new Date(updates.invoiceDate) : null;
  }
  if (updates.dueDate !== undefined) {
    invoice.dueDate = updates.dueDate ? new Date(updates.dueDate) : null;
  }
  if (updates.lineItems !== undefined) {
    invoice.lineItems = updates.lineItems;
  }

  if (invoice.reviewStatus === REVIEW_STATUS.PENDING_APPROVAL) {
    invoice.reviewStatus = REVIEW_STATUS.PENDING_REVIEW;
  }

  const rawDuplicates = await detectDuplicates(invoice);
  invoice.duplicateMatches = mergeDuplicateResolutions(rawDuplicates, invoice.duplicateMatches);
  invoice.validationResults = validateInvoice(invoice);

  await invoice.save();

  await logAudit({
    invoiceId: invoice._id,
    userId,
    action: AUDIT_ACTIONS.FIELD_CHANGED,
    previousValue: previousSnapshot,
    newValue: updates,
    notes: 'Manual edit and automatic revalidation',
  });

  return invoice;
}

async function revalidateInvoice(invoiceId, userId) {
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) {
    throw new AppError('Invoice not found.', 404);
  }

  const rawDuplicates = await detectDuplicates(invoice);
  invoice.duplicateMatches = mergeDuplicateResolutions(rawDuplicates, invoice.duplicateMatches);
  invoice.validationResults = validateInvoice(invoice);
  await invoice.save();

  await logAudit({
    invoiceId: invoice._id,
    userId,
    action: AUDIT_ACTIONS.VALIDATION_RUN,
    newValue: { status: invoice.validationResults.status },
    notes: 'Manual revalidation triggered',
  });

  return invoice;
}

async function submitForApproval(invoiceId, userId) {
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) {
    throw new AppError('Invoice not found.', 404);
  }

  if (invoice.validationResults?.status === VALIDATION_STATUS.BLOCKED) {
    throw new AppError('Blocked invoices cannot be submitted for approval.', 400);
  }

  const unresolvedConfirmed = (invoice.duplicateMatches || []).some(
    (m) => !m.resolved && (m.matchLevel === 'EXACT_FILE' || m.matchLevel === 'INVOICE_NUMBER')
  );
  if (unresolvedConfirmed) {
    throw new AppError('Resolve confirmed duplicate matches before submitting for approval.', 400);
  }

  const prevStatus = invoice.reviewStatus;
  invoice.reviewStatus = REVIEW_STATUS.PENDING_APPROVAL;
  await invoice.save();

  await logAudit({
    invoiceId: invoice._id,
    userId,
    action: AUDIT_ACTIONS.SUBMITTED_FOR_APPROVAL,
    previousValue: prevStatus,
    newValue: REVIEW_STATUS.PENDING_APPROVAL,
    notes: 'Submitted for human approval',
  });

  return invoice;
}

async function approveInvoice(invoiceId, userId) {
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) {
    throw new AppError('Invoice not found.', 404);
  }

  if (invoice.validationResults?.status === VALIDATION_STATUS.BLOCKED) {
    throw new AppError('Blocked invoices cannot be approved.', 400);
  }

  const unresolvedConfirmed = (invoice.duplicateMatches || []).some(
    (m) => !m.resolved && (m.matchLevel === 'EXACT_FILE' || m.matchLevel === 'INVOICE_NUMBER')
  );
  if (unresolvedConfirmed) {
    throw new AppError('Cannot approve an invoice with unresolved confirmed duplicates.', 400);
  }

  const prevStatus = invoice.reviewStatus;
  invoice.reviewStatus = REVIEW_STATUS.APPROVED;
  invoice.approvedBy = userId;
  invoice.approvedAt = new Date();
  invoice.rejectedBy = null;
  invoice.rejectedAt = null;
  invoice.rejectionReason = null;
  await invoice.save();

  await logAudit({
    invoiceId: invoice._id,
    userId,
    action: AUDIT_ACTIONS.INVOICE_APPROVED,
    previousValue: prevStatus,
    newValue: REVIEW_STATUS.APPROVED,
    notes: 'Invoice approved by authorized reviewer',
  });

  return invoice;
}

async function rejectInvoice(invoiceId, reason, userId) {
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) {
    throw new AppError('Invoice not found.', 404);
  }

  const prevStatus = invoice.reviewStatus;
  invoice.reviewStatus = REVIEW_STATUS.REJECTED;
  invoice.rejectedBy = userId;
  invoice.rejectedAt = new Date();
  invoice.rejectionReason = reason;
  await invoice.save();

  await logAudit({
    invoiceId: invoice._id,
    userId,
    action: AUDIT_ACTIONS.INVOICE_REJECTED,
    previousValue: prevStatus,
    newValue: REVIEW_STATUS.REJECTED,
    notes: reason,
  });

  return invoice;
}

async function resolveDuplicate(invoiceId, matchId, resolutionNote, userId) {
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) {
    throw new AppError('Invoice not found.', 404);
  }

  const match = invoice.duplicateMatches.id(matchId);
  if (!match) {
    throw new AppError('Duplicate match record not found.', 404);
  }

  match.resolved = true;
  match.resolutionNote = resolutionNote;
  match.resolvedBy = userId;
  match.resolvedAt = new Date();

  invoice.validationResults = validateInvoice(invoice);
  await invoice.save();

  await logAudit({
    invoiceId: invoice._id,
    userId,
    action: AUDIT_ACTIONS.DUPLICATE_RESOLVED,
    newValue: { matchId, matchLevel: match.matchLevel, resolutionNote },
    notes: `Duplicate resolved: ${resolutionNote}`,
  });

  return invoice;
}

module.exports = {
  createUploadedInvoice,
  runExtractionAndValidation,
  updateInvoiceFields,
  revalidateInvoice,
  submitForApproval,
  approveInvoice,
  rejectInvoice,
  resolveDuplicate,
};

