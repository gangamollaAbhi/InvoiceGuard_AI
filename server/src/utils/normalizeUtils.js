function normalizeVendorName(name) {
  if (!name || typeof name !== 'string') return null;
  return name
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, ' ')
    .replace(/\b(ltd|limited|inc|incorporated|llc|llp|pvt|private|corp|corporation|co)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeInvoiceNumber(invoiceNumber) {
  if (!invoiceNumber || typeof invoiceNumber !== 'string') return null;
  return invoiceNumber
    .toUpperCase()
    .replace(/[\s\-_./]/g, '')
    .trim();
}

module.exports = {
  normalizeVendorName,
  normalizeInvoiceNumber,
};

