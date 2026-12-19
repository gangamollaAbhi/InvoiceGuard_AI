const { VALIDATION_STATUS, CONFIDENCE_LEVELS } = require('../constants/invoiceConstants');
const { toCents, fromCents, addCents, multiplyCents, centsEqual } = require('../utils/moneyUtils');

function validateInvoice(invoice) {
  const issues = [];
  let hasBlockingError = false;
  let hasAttentionWarning = false;

  const addIssue = (code, severity, field, message) => {
    issues.push({ code, severity, field, message });
    if (severity === 'ERROR') hasBlockingError = true;
    if (severity === 'WARNING') hasAttentionWarning = true;
  };

  // 1. Required fields
  if (!invoice.vendor?.name || !invoice.vendor.name.trim()) {
    addIssue('MISSING_VENDOR_NAME', 'ERROR', 'vendor.name', 'Vendor name is required.');
  }
  if (!invoice.invoiceNumber || !invoice.invoiceNumber.trim()) {
    addIssue('MISSING_INVOICE_NUMBER', 'ERROR', 'invoiceNumber', 'Invoice number is required.');
  }
  if (!invoice.invoiceDate) {
    addIssue('MISSING_INVOICE_DATE', 'ERROR', 'invoiceDate', 'Invoice date is required.');
  }
  if (!invoice.currency || !invoice.currency.trim()) {
    addIssue('MISSING_CURRENCY', 'ERROR', 'currency', 'Currency is required.');
  }
  if (invoice.grandTotal === null || invoice.grandTotal === undefined || Number.isNaN(invoice.grandTotal)) {
    addIssue('MISSING_GRAND_TOTAL', 'ERROR', 'grandTotal', 'Grand total is required.');
  }
  if (!invoice.lineItems || invoice.lineItems.length === 0) {
    addIssue('MISSING_LINE_ITEMS', 'WARNING', 'lineItems', 'No line items were extracted.');
  }
  if (!invoice.dueDate) {
    addIssue('MISSING_DUE_DATE', 'WARNING', 'dueDate', 'Due date is missing.');
  }

  // 2. Date validation
  const now = new Date();
  if (invoice.invoiceDate) {
    const invDate = new Date(invoice.invoiceDate);
    if (Number.isNaN(invDate.getTime())) {
      addIssue('INVALID_INVOICE_DATE', 'ERROR', 'invoiceDate', 'Invoice date is invalid.');
    } else if (invDate > now) {
      addIssue('FUTURE_INVOICE_DATE', 'WARNING', 'invoiceDate', 'Invoice date is in the future.');
    }

    if (invoice.dueDate) {
      const due = new Date(invoice.dueDate);
      if (Number.isNaN(due.getTime())) {
        addIssue('INVALID_DUE_DATE', 'ERROR', 'dueDate', 'Due date is invalid.');
      } else if (due < invDate) {
        addIssue('DUE_BEFORE_INVOICE_DATE', 'ERROR', 'dueDate', 'Due date cannot be earlier than invoice date.');
      }
    }
  }

  // 3. Financial validation (decimal-safe integer cents)
  let calculatedLineSumCents = 0;
  let hasValidLineTotals = false;

  if (Array.isArray(invoice.lineItems) && invoice.lineItems.length > 0) {
    invoice.lineItems.forEach((item, idx) => {
      const qty = item.quantity;
      const unitPrice = item.unitPrice;
      const lineTotalCents = toCents(item.lineTotal);

      if (qty !== null && qty !== undefined && unitPrice !== null && unitPrice !== undefined) {
        const expectedLineCents = multiplyCents(qty, unitPrice);
        if (lineTotalCents !== null && !centsEqual(expectedLineCents, lineTotalCents, 2)) {
          addIssue(
            'LINE_ITEM_MISMATCH',
            'WARNING',
            `lineItems.${idx}.lineTotal`,
            `Line item #${idx + 1} (${item.description || 'Unnamed'}): expected ${fromCents(expectedLineCents)}, found ${item.lineTotal}.`
          );
        }
        if (lineTotalCents !== null) {
          calculatedLineSumCents += lineTotalCents;
          hasValidLineTotals = true;
        } else if (expectedLineCents !== null) {
          calculatedLineSumCents += expectedLineCents;
          hasValidLineTotals = true;
        }
      } else if (lineTotalCents !== null) {
        calculatedLineSumCents += lineTotalCents;
        hasValidLineTotals = true;
      }
    });
  }

  const discountCents = toCents(invoice.discount ?? 0) || 0;
  const taxCents = toCents(invoice.taxAmount ?? 0) || 0;
  const shippingCents = toCents(invoice.shippingCharges ?? 0) || 0;
  const extractedSubtotalCents = toCents(invoice.subtotal);
  const extractedGrandTotalCents = toCents(invoice.grandTotal);

  const calculatedSubtotalCents = hasValidLineTotals
    ? Math.max(0, calculatedLineSumCents - discountCents)
    : extractedSubtotalCents;

  if (
    hasValidLineTotals &&
    extractedSubtotalCents !== null &&
    !centsEqual(calculatedSubtotalCents, extractedSubtotalCents, 2)
  ) {
    addIssue(
      'SUBTOTAL_MISMATCH',
      'WARNING',
      'subtotal',
      `Extracted subtotal (${invoice.subtotal}) does not match sum of line items minus discount (${fromCents(calculatedSubtotalCents)}).`
    );
  }

  let calculatedTotalCents = null;
  if (calculatedSubtotalCents !== null) {
    calculatedTotalCents = addCents(calculatedSubtotalCents, taxCents, shippingCents);
    if (extractedGrandTotalCents !== null && !centsEqual(calculatedTotalCents, extractedGrandTotalCents, 2)) {
      // Check if it might be tax-inclusive (subtotal + shipping == grandTotal)
      const taxInclusiveTotalCents = addCents(calculatedSubtotalCents, shippingCents);
      if (taxCents > 0 && centsEqual(taxInclusiveTotalCents, extractedGrandTotalCents, 2)) {
        addIssue(
          'TAX_INCLUSIVE_AMBIGUITY',
          'WARNING',
          'grandTotal',
          'Grand total matches subtotal + shipping without adding tax; invoice may be tax-inclusive. Please verify.'
        );
      } else {
        addIssue(
          'GRAND_TOTAL_MISMATCH',
          'ERROR',
          'grandTotal',
          `Grand total (${invoice.grandTotal}) does not match expected total (${fromCents(calculatedTotalCents)}).`
        );
      }
    }
  }

  // 4. Confidence checks
  if (invoice.extractionConfidence) {
    const confEntries =
      invoice.extractionConfidence instanceof Map
        ? Array.from(invoice.extractionConfidence.entries())
        : Object.entries(invoice.extractionConfidence);

    for (const [field, level] of confEntries) {
      if (level === CONFIDENCE_LEVELS.LOW) {
        addIssue(
          'LOW_CONFIDENCE_FIELD',
          'WARNING',
          field,
          `Field "${field}" was extracted with Low confidence and requires manual verification.`
        );
      }
    }
  }

  // 5. Duplicate checks
  const unresolvedDuplicates = (invoice.duplicateMatches || []).filter((m) => !m.resolved);
  for (const dup of unresolvedDuplicates) {
    if (dup.matchLevel === 'EXACT_FILE' || dup.matchLevel === 'INVOICE_NUMBER') {
      addIssue(
        'CONFIRMED_DUPLICATE',
        'ERROR',
        'duplicateMatches',
        `Confirmed duplicate (${dup.matchLevel}) with invoice ${dup.matchedInvoiceNumber || dup.matchedInvoiceId}.`
      );
    } else if (dup.matchLevel === 'POSSIBLE_DUPLICATE') {
      addIssue(
        'POSSIBLE_DUPLICATE',
        'WARNING',
        'duplicateMatches',
        `Possible duplicate with invoice ${dup.matchedInvoiceNumber || dup.matchedInvoiceId} (same vendor, date, currency, and total).`
      );
    }
  }

  let status = VALIDATION_STATUS.READY_FOR_REVIEW;
  if (hasBlockingError) {
    status = VALIDATION_STATUS.BLOCKED;
  } else if (hasAttentionWarning) {
    status = VALIDATION_STATUS.NEEDS_ATTENTION;
  }

  return {
    status,
    issues,
    calculatedSubtotal: fromCents(calculatedSubtotalCents),
    calculatedTotal: fromCents(calculatedTotalCents),
    lastValidatedAt: new Date(),
  };
}

module.exports = {
  validateInvoice,
};

