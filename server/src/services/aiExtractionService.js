const OpenAI = require('openai');
const env = require('../config/env');
const { aiExtractionResponseSchema } = require('../validators/invoiceValidators');
const { AppError } = require('../utils/apiResponse');

const EXTRACTION_SYSTEM_PROMPT = `You are an invoice data extraction assistant for a city council accounts department.
Extract structured invoice data from the provided raw document text and return ONLY valid JSON matching the exact schema below.

STRICT RULES:
1. Never guess or invent invoice numbers, dates, tax rates, or amounts.
2. If a field cannot be found in the text, return null.
3. Preserve the original currency code (e.g. USD, GBP, EUR, INR).
4. Do NOT calculate or fix totals; extract the exact numbers printed on the document.
5. Include short verbatim evidence snippets from the source text for each line item and key fields in fieldEvidence.
6. Provide field-level confidence in "confidence" using only: "High", "Medium", "Low", or "Unavailable".

JSON SCHEMA:
{
  "vendor": {
    "name": string | null,
    "address": string | null,
    "email": string | null,
    "phone": string | null,
    "taxId": string | null
  },
  "invoiceNumber": string | null,
  "invoiceDate": "YYYY-MM-DD" | null,
  "dueDate": "YYYY-MM-DD" | null,
  "purchaseOrderNumber": string | null,
  "currency": string | null,
  "paymentTerms": string | null,
  "lineItems": [
    {
      "description": string,
      "quantity": number | null,
      "unitPrice": number | null,
      "taxRate": number | null,
      "taxAmount": number | null,
      "lineTotal": number | null,
      "evidence": string | null
    }
  ],
  "subtotal": number | null,
  "discount": number | null,
  "taxAmount": number | null,
  "shippingCharges": number | null,
  "grandTotal": number | null,
  "amountDue": number | null,
  "confidence": {
    "vendorName": "High" | "Medium" | "Low" | "Unavailable",
    "invoiceNumber": "High" | "Medium" | "Low" | "Unavailable",
    "invoiceDate": "High" | "Medium" | "Low" | "Unavailable",
    "dueDate": "High" | "Medium" | "Low" | "Unavailable",
    "grandTotal": "High" | "Medium" | "Low" | "Unavailable",
    "lineItems": "High" | "Medium" | "Low" | "Unavailable"
  },
  "fieldEvidence": {
    "vendorName": string | null,
    "invoiceNumber": string | null,
    "invoiceDate": string | null,
    "dueDate": string | null,
    "grandTotal": string | null
  }
}`;

function parseDevFixtureFromText(rawText) {
  const text = rawText || '';
  const match = (regex) => {
    const m = text.match(regex);
    return m ? m[1].trim() : null;
  };
  const parseNum = (val) => {
    if (!val) return null;
    const cleaned = val.replace(/[^0-9.-]/g, '');
    const num = Number(cleaned);
    return Number.isNaN(num) ? null : num;
  };
  const parseDateStr = (val) => {
    if (!val) return null;
    const d = new Date(val.trim());
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString().split('T')[0];
  };

  const vendorName = match(/(?:Vendor\s*Name|Vendor|From|Supplier)\s*:\s*(.+)/i);
  const vendorAddress = match(/(?:Vendor\s*Address|Address)\s*:\s*(.+)/i);
  const vendorEmail = match(/(?:Vendor\s*Email|Email)\s*:\s*([^\s]+@[^\s]+)/i);
  const vendorPhone = match(/(?:Vendor\s*Phone|Phone)\s*:\s*(.+)/i);
  const taxId = match(/(?:Tax\s*ID|GSTIN|VAT|GST|TIN)\s*:\s*(.+)/i);

  const rawInvNum = match(/Invoice\s*(?:Number|No|#)(?:\s*:\s*|\s+)([A-Za-z0-9\-_/]+?)(?=INVOICE|DUE|$|\s)/i);
  const invoiceNumber = rawInvNum || match(/Invoice\s*(?:Number|No|#)(?:\s*:\s*|\s+)([A-Za-z0-9\-_/]+)/i);
  const invoiceDate = parseDateStr(
    match(/Invoice\s*Date(?:\s*:\s*|\s+)(\d{4}-\d{2}-\d{2}|\d{1,2}-[A-Za-z]{3}-\d{4}|\d{1,2}\/\d{1,2}\/\d{4})/i)
  );
  const dueDate = parseDateStr(
    match(/Due\s*Date(?:\s*:\s*|\s+)(\d{4}-\d{2}-\d{2}|\d{1,2}-[A-Za-z]{3}-\d{4}|\d{1,2}\/\d{1,2}\/\d{4})/i)
  );
  const purchaseOrderNumber = match(/(?:PO|Purchase\s*Order)(?:\s*(?:Number|No|#))?(?:\s*:\s*|\s+)([A-Za-z0-9\-_/]+)/i);
  const currency =
    match(/Currency(?:\s*:\s*|\s+)([A-Z]{3})/i) ||
    match(/\b(USD|EUR|GBP|INR|AUD|CAD)\b/) ||
    (text.includes('$') ? 'USD' : null);
  const paymentTerms = match(/Payment\s*Terms(?:\s*:\s*|\s+)(.+)/i);

  const amountPattern = '(?:[A-Z]{3}\\s*|[$£€₹]\\s*)?([0-9,]+(?:\\.[0-9]{1,2})?)';
  const sep = '(?:\\s*:\\s*|\\s+)';
  const subtotal = parseNum(match(new RegExp(`Subtotal${sep}${amountPattern}`, 'i')));
  const discount = parseNum(match(new RegExp(`Discount${sep}${amountPattern}`, 'i'))) ?? 0;
  let taxAmount = parseNum(match(new RegExp(`Tax(?:\\s*Amount)?${sep}${amountPattern}`, 'i')));
  if (taxAmount === null) {
    const cgst = parseNum(match(new RegExp(`CGST\\s*(?:\\([^)]*\\))?${sep}${amountPattern}`, 'i'))) ?? 0;
    const sgst = parseNum(match(new RegExp(`SGST\\s*(?:\\([^)]*\\))?${sep}${amountPattern}`, 'i'))) ?? 0;
    const igst = parseNum(match(new RegExp(`IGST\\s*(?:\\([^)]*\\))?${sep}${amountPattern}`, 'i'))) ?? 0;
    if (cgst + sgst + igst > 0) taxAmount = cgst + sgst + igst;
  }
  const shippingCharges = parseNum(match(new RegExp(`Shipping(?:\\s*Charges)?${sep}${amountPattern}`, 'i'))) ?? 0;
  const grandTotal =
    parseNum(match(new RegExp(`(?:Grand\\s*Total|Total\\s*Amount)${sep}${amountPattern}`, 'i'))) ??
    parseNum(match(new RegExp(`(?:^|\\n)\\s*Total${sep}${amountPattern}`, 'i')));
  const amountDue = parseNum(match(new RegExp(`(?:Amount\\s*Due|Balance\\s*Due)${sep}${amountPattern}`, 'i'))) ?? grandTotal;

  // Parse line items formatted like: "ITEM: Description | Qty: 2 | UnitPrice: 500.00 | Total: 1000.00"
  const lineItems = [];
  const itemRegex = /ITEM:\s*([^|]+)\|\s*Qty:\s*([0-9.]+)\s*\|\s*UnitPrice:\s*([0-9.,]+)\s*\|\s*Total:\s*([0-9.,]+)/gi;
  let itemMatch;
  while ((itemMatch = itemRegex.exec(text)) !== null) {
    lineItems.push({
      description: itemMatch[1].trim(),
      quantity: parseNum(itemMatch[2]),
      unitPrice: parseNum(itemMatch[3]),
      taxRate: null,
      taxAmount: null,
      lineTotal: parseNum(itemMatch[4]),
      evidence: itemMatch[0].trim(),
    });
  }

  // Fallback: parse numbered table rows like "1 Laptop docking station - USB-C 3 4,000.00 12,000.00"
  if (lineItems.length === 0) {
    const rowRegex = /^\s*\d+\s+(.+?)\s+(\d+(?:\.\d+)?)\s+([0-9,]+\.\d{2})\s+([0-9,]+\.\d{2})\s*$/gm;
    let rowMatch;
    while ((rowMatch = rowRegex.exec(text)) !== null) {
      lineItems.push({
        description: rowMatch[1].trim(),
        quantity: parseNum(rowMatch[2]),
        unitPrice: parseNum(rowMatch[3]),
        taxRate: null,
        taxAmount: null,
        lineTotal: parseNum(rowMatch[4]),
        evidence: rowMatch[0].trim(),
      });
    }
  }

  const conf = (val) => (val !== null && val !== undefined && val !== '' ? 'Medium' : 'Unavailable');

  return {
    vendor: {
      name: vendorName,
      address: vendorAddress,
      email: vendorEmail,
      phone: vendorPhone,
      taxId,
    },
    invoiceNumber,
    invoiceDate,
    dueDate,
    purchaseOrderNumber,
    currency,
    paymentTerms,
    lineItems,
    subtotal,
    discount,
    taxAmount,
    shippingCharges,
    grandTotal,
    amountDue,
    confidence: {
      vendorName: conf(vendorName),
      invoiceNumber: conf(invoiceNumber),
      invoiceDate: conf(invoiceDate),
      dueDate: conf(dueDate),
      grandTotal: conf(grandTotal),
      lineItems: lineItems.length > 0 ? 'Medium' : 'Unavailable',
    },
    fieldEvidence: {
      vendorName: vendorName ? `Vendor: ${vendorName}` : null,
      invoiceNumber: invoiceNumber ? `Invoice Number: ${invoiceNumber}` : null,
      invoiceDate: invoiceDate ? `Invoice Date: ${invoiceDate}` : null,
      dueDate: dueDate ? `Due Date: ${dueDate}` : null,
      grandTotal: grandTotal !== null ? `Grand Total: ${grandTotal}` : null,
    },
  };
}

async function extractInvoiceData(rawText) {
  if (!rawText || rawText.trim().length < 5) {
    throw new AppError('Document contains no readable text for AI extraction.', 422);
  }

  if (env.aiProvider === 'gemini' && env.geminiApiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.geminiModel}:generateContent?key=${env.geminiApiKey}`;
    const payload = JSON.stringify({
      contents: [
        {
          parts: [
            {
              text: `${EXTRACTION_SYSTEM_PROMPT}\n\nExtract invoice data from this text:\n\n${rawText}`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
      },
    });

    let response;
    let lastErr;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          signal: AbortSignal.timeout(15000),
        });
        if (response.ok || (response.status !== 503 && response.status !== 429) || attempt === 2) {
          break;
        }
        await new Promise((r) => setTimeout(r, 1000));
      } catch (err) {
        lastErr = err;
        if (attempt === 2) break;
      }
    }

    if (!response || !response.ok) {
      if (env.enableDevExtractionFixture && env.nodeEnv !== 'production') {
        const fixtureData = parseDevFixtureFromText(rawText);
        const validated = aiExtractionResponseSchema.safeParse(fixtureData);
        if (validated.success) {
          return { extracted: validated.data, source: 'DEV_FIXTURE' };
        }
      }
      if (lastErr) {
        throw new AppError(`Gemini API timeout/error: ${lastErr.message}`, 504);
      }
      const errText = await response.text();
      throw new AppError(`Gemini API error (${response.status}): ${errText}`, 502);
    }

    const data = await response.json();
    const content = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!content) {
      throw new AppError('Gemini API returned an empty response.', 502);
    }

    let parsedJson;
    try {
      parsedJson = JSON.parse(content);
    } catch {
      throw new AppError('Gemini API returned invalid JSON.', 502);
    }

    const validated = aiExtractionResponseSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new AppError('Gemini response failed schema validation.', 502, validated.error.issues);
    }

    return {
      extracted: validated.data,
      source: 'GEMINI',
    };
  }

  if (env.aiProvider === 'openai' && env.openaiApiKey) {
    const client = new OpenAI({ apiKey: env.openaiApiKey });
    const completion = await client.chat.completions.create({
      model: env.openaiModel,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: EXTRACTION_SYSTEM_PROMPT },
        { role: 'user', content: `Extract invoice data from this text:\n\n${rawText}` },
      ],
    });

    const content = completion.choices?.[0]?.message?.content;
    if (!content) {
      throw new AppError('AI provider returned an empty response.', 502);
    }

    let parsedJson;
    try {
      parsedJson = JSON.parse(content);
    } catch {
      throw new AppError('AI provider returned invalid JSON.', 502);
    }

    const validated = aiExtractionResponseSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new AppError('AI response failed schema validation.', 502, validated.error.issues);
    }

    return {
      extracted: validated.data,
      source: 'OPENAI',
    };
  }

  if (env.enableDevExtractionFixture && env.nodeEnv !== 'production') {
    const fixtureData = parseDevFixtureFromText(rawText);
    const validated = aiExtractionResponseSchema.safeParse(fixtureData);
    if (!validated.success) {
      throw new AppError('Development fixture failed schema validation.', 500, validated.error.issues);
    }
    return {
      extracted: validated.data,
      source: 'DEV_FIXTURE',
    };
  }

  throw new AppError(
    'AI provider is not configured. Please set OPENAI_API_KEY in environment variables.',
    503
  );
}

module.exports = {
  extractInvoiceData,
};

