const mongoose = require('mongoose');
const {
  PROCESSING_STATUS,
  VALIDATION_STATUS,
  REVIEW_STATUS,
} = require('../constants/invoiceConstants');

const lineItemSchema = new mongoose.Schema(
  {
    description: { type: String, trim: true, default: '' },
    quantity: { type: Number, default: null },
    unitPrice: { type: Number, default: null },
    taxRate: { type: Number, default: null },
    taxAmount: { type: Number, default: null },
    lineTotal: { type: Number, default: null },
    evidence: { type: String, default: null },
  },
  { _id: true }
);

const duplicateMatchSchema = new mongoose.Schema(
  {
    matchedInvoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      required: true,
    },
    matchLevel: {
      type: String,
      enum: ['EXACT_FILE', 'INVOICE_NUMBER', 'POSSIBLE_DUPLICATE'],
      required: true,
    },
    matchedInvoiceNumber: { type: String, default: null },
    matchedVendorName: { type: String, default: null },
    matchedGrandTotal: { type: Number, default: null },
    matchedCurrency: { type: String, default: null },
    matchedCreatedAt: { type: Date, default: null },
    resolved: { type: Boolean, default: false },
    resolutionNote: { type: String, default: null },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null },
  },
  { _id: true }
);

const validationIssueSchema = new mongoose.Schema(
  {
    code: { type: String, required: true },
    severity: { type: String, enum: ['ERROR', 'WARNING', 'INFO'], required: true },
    field: { type: String, default: null },
    message: { type: String, required: true },
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    originalFileName: { type: String, required: true },
    storedFileLocation: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    fileHash: { type: String, required: true, index: true },

    extractedText: { type: String, default: '' },
    extractionMethod: {
      type: String,
      enum: ['PDF_TEXT', 'OCR', 'HYBRID', 'NONE'],
      default: 'NONE',
    },
    extractionSource: {
      type: String,
      enum: ['OPENAI', 'GEMINI', 'DEV_FIXTURE', 'NONE'],
      default: 'NONE',
    },
    extractionError: { type: String, default: null },

    vendor: {
      name: { type: String, default: null, trim: true },
      normalizedName: { type: String, default: null, index: true },
      address: { type: String, default: null, trim: true },
      email: { type: String, default: null, trim: true },
      phone: { type: String, default: null, trim: true },
      taxId: { type: String, default: null, trim: true },
    },

    invoiceNumber: { type: String, default: null, trim: true },
    normalizedInvoiceNumber: { type: String, default: null, index: true },
    invoiceDate: { type: Date, default: null, index: true },
    dueDate: { type: Date, default: null },
    purchaseOrderNumber: { type: String, default: null, trim: true },
    currency: { type: String, default: null, trim: true, uppercase: true },
    paymentTerms: { type: String, default: null, trim: true },

    lineItems: { type: [lineItemSchema], default: [] },

    subtotal: { type: Number, default: null },
    discount: { type: Number, default: 0 },
    taxAmount: { type: Number, default: null },
    shippingCharges: { type: Number, default: 0 },
    grandTotal: { type: Number, default: null, index: true },
    amountDue: { type: Number, default: null },

    extractionConfidence: {
      type: Map,
      of: String,
      default: {},
    },
    fieldEvidence: {
      type: Map,
      of: String,
      default: {},
    },

    validationResults: {
      status: {
        type: String,
        enum: Object.values(VALIDATION_STATUS),
        default: VALIDATION_STATUS.NEEDS_ATTENTION,
        index: true,
      },
      issues: { type: [validationIssueSchema], default: [] },
      calculatedSubtotal: { type: Number, default: null },
      calculatedTotal: { type: Number, default: null },
      lastValidatedAt: { type: Date, default: null },
    },

    duplicateMatches: { type: [duplicateMatchSchema], default: [] },

    processingStatus: {
      type: String,
      enum: Object.values(PROCESSING_STATUS),
      default: PROCESSING_STATUS.UPLOADED,
      index: true,
    },
    reviewStatus: {
      type: String,
      enum: Object.values(REVIEW_STATUS),
      default: REVIEW_STATUS.PENDING_REVIEW,
      index: true,
    },

    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rejectedAt: { type: Date, default: null },
    rejectionReason: { type: String, default: null },
  },
  {
    timestamps: true,
  }
);

invoiceSchema.index({ 'vendor.normalizedName': 1, normalizedInvoiceNumber: 1 });
invoiceSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Invoice', invoiceSchema);

