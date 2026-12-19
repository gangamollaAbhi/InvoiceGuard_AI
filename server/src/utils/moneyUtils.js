/**
 * Decimal-safe monetary arithmetic using integer cents (minor units).
 * Avoids IEEE 754 floating-point precision errors in financial comparisons.
 */

function toCents(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return null;
  }
  return Math.round(Number(amount) * 100);
}

function fromCents(cents) {
  if (cents === null || cents === undefined || Number.isNaN(Number(cents))) {
    return null;
  }
  return Number((cents / 100).toFixed(2));
}

function addCents(...values) {
  return values.reduce((sum, val) => sum + (val || 0), 0);
}

function multiplyCents(quantity, unitPrice) {
  if (quantity === null || quantity === undefined || unitPrice === null || unitPrice === undefined) {
    return null;
  }
  const unitCents = toCents(unitPrice);
  if (unitCents === null) return null;
  return Math.round(Number(quantity) * unitCents);
}

function centsEqual(a, b, toleranceCents = 1) {
  if (a === null || b === null) return false;
  return Math.abs(a - b) <= toleranceCents;
}

module.exports = {
  toCents,
  fromCents,
  addCents,
  multiplyCents,
  centsEqual,
};

