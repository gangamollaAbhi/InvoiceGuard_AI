const { z } = require('zod');

const nullableNumber = z.union([z.number(), z.null()]).optional();
const nullableString = z.union([z.string().trim(), z.null()]).optional();

const lineItemSchema = z.object({
  description: z.string().trim().default(''),
  quantity: nullableNumber,
  unitPrice: nullableNumber,
  taxRate: nullableNumber,
  taxAmount: nullableNumber,
  lineTotal: nullableNumber,
  evidence: nullableString,
});

const updateInvoiceSchema = z.object({
  vendor: z
    .object({
      name: nullableString,
      address: nullableString,
      email: nullableString,
      phone: nullableString,
      taxId: nullableString,
    })
    .optional(),
  invoiceNumber: nullableString,
  invoiceDate: z.union([z.string(), z.date(), z.null()]).optional(),
  dueDate: z.union([z.string(), z.date(), z.null()]).optional(),
  purchaseOrderNumber: nullableString,
  currency: nullableString,
  paymentTerms: nullableString,
  lineItems: z.array(lineItemSchema).optional(),
  subtotal: nullableNumber,
  discount: nullableNumber,
  taxAmount: nullableNumber,
  shippingCharges: nullableNumber,
  grandTotal: nullableNumber,
  amountDue: nullableNumber,
});

const rejectInvoiceSchema = z.object({
  reason: z.string().trim().min(3, 'Rejection reason is required (min 3 characters)').max(500),
});

const resolveDuplicateSchema = z.object({
  matchId: z.string().min(1, 'Match ID is required'),
  resolutionNote: z
    .string()
    .trim()
    .min(5, 'Resolution note is required (min 5 characters)')
    .max(500),
});

const aiExtractionResponseSchema = z.object({
  vendor: z.object({
    name: z.string().nullable().default(null),
    address: z.string().nullable().default(null),
    email: z.string().nullable().default(null),
    phone: z.string().nullable().default(null),
    taxId: z.string().nullable().default(null),
  }),
  invoiceNumber: z.string().nullable().default(null),
  invoiceDate: z.string().nullable().default(null),
  dueDate: z.string().nullable().default(null),
  purchaseOrderNumber: z.string().nullable().default(null),
  currency: z.string().nullable().default(null),
  paymentTerms: z.string().nullable().default(null),
  lineItems: z
    .array(
      z.object({
        description: z.string().default(''),
        quantity: z.number().nullable().default(null),
        unitPrice: z.number().nullable().default(null),
        taxRate: z.number().nullable().default(null),
        taxAmount: z.number().nullable().default(null),
        lineTotal: z.number().nullable().default(null),
        evidence: z.string().nullable().default(null),
      })
    )
    .default([]),
  subtotal: z.number().nullable().default(null),
  discount: z.number().nullable().default(0),
  taxAmount: z.number().nullable().default(null),
  shippingCharges: z.number().nullable().default(0),
  grandTotal: z.number().nullable().default(null),
  amountDue: z.number().nullable().default(null),
  confidence: z.record(z.enum(['High', 'Medium', 'Low', 'Unavailable'])).optional().default({}),
  fieldEvidence: z.record(z.string().nullable()).optional().default({}),
});

module.exports = {
  updateInvoiceSchema,
  rejectInvoiceSchema,
  resolveDuplicateSchema,
  aiExtractionResponseSchema,
};

