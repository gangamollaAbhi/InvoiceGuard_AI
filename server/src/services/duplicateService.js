const Invoice = require('../models/Invoice');

async function detectDuplicates(invoice) {
  const matches = [];
  const seenIds = new Set();

  // Level 1: Exact file duplicate (SHA-256)
  if (invoice.fileHash) {
    const exactFileMatches = await Invoice.find({
      _id: { $ne: invoice._id },
      fileHash: invoice.fileHash,
    }).select('_id invoiceNumber vendor.name grandTotal currency createdAt');

    for (const m of exactFileMatches) {
      const idStr = m._id.toString();
      if (!seenIds.has(idStr)) {
        seenIds.add(idStr);
        matches.push({
          matchedInvoiceId: m._id,
          matchLevel: 'EXACT_FILE',
          matchedInvoiceNumber: m.invoiceNumber,
          matchedVendorName: m.vendor?.name || null,
          matchedGrandTotal: m.grandTotal,
          matchedCurrency: m.currency,
          matchedCreatedAt: m.createdAt,
        });
      }
    }
  }

  // Level 2: Normalized vendor + invoice number
  if (invoice.vendor?.normalizedName && invoice.normalizedInvoiceNumber) {
    const invNumMatches = await Invoice.find({
      _id: { $ne: invoice._id },
      'vendor.normalizedName': invoice.vendor.normalizedName,
      normalizedInvoiceNumber: invoice.normalizedInvoiceNumber,
    }).select('_id invoiceNumber vendor.name grandTotal currency createdAt');

    for (const m of invNumMatches) {
      const idStr = m._id.toString();
      if (!seenIds.has(idStr)) {
        seenIds.add(idStr);
        matches.push({
          matchedInvoiceId: m._id,
          matchLevel: 'INVOICE_NUMBER',
          matchedInvoiceNumber: m.invoiceNumber,
          matchedVendorName: m.vendor?.name || null,
          matchedGrandTotal: m.grandTotal,
          matchedCurrency: m.currency,
          matchedCreatedAt: m.createdAt,
        });
      }
    }
  }

  // Level 3: Possible duplicate (vendor + invoiceDate + currency + grandTotal)
  if (
    invoice.vendor?.normalizedName &&
    invoice.invoiceDate &&
    invoice.currency &&
    invoice.grandTotal !== null &&
    invoice.grandTotal !== undefined
  ) {
    const startOfDay = new Date(invoice.invoiceDate);
    startOfDay.setUTCHours(0, 0, 0, 0);
    const endOfDay = new Date(invoice.invoiceDate);
    endOfDay.setUTCHours(23, 59, 59, 999);

    const possibleMatches = await Invoice.find({
      _id: { $ne: invoice._id },
      'vendor.normalizedName': invoice.vendor.normalizedName,
      invoiceDate: { $gte: startOfDay, $lte: endOfDay },
      currency: invoice.currency,
      grandTotal: invoice.grandTotal,
    }).select('_id invoiceNumber vendor.name grandTotal currency createdAt');

    for (const m of possibleMatches) {
      const idStr = m._id.toString();
      if (!seenIds.has(idStr)) {
        seenIds.add(idStr);
        matches.push({
          matchedInvoiceId: m._id,
          matchLevel: 'POSSIBLE_DUPLICATE',
          matchedInvoiceNumber: m.invoiceNumber,
          matchedVendorName: m.vendor?.name || null,
          matchedGrandTotal: m.grandTotal,
          matchedCurrency: m.currency,
          matchedCreatedAt: m.createdAt,
        });
      }
    }
  }

  return matches;
}

module.exports = {
  detectDuplicates,
};

