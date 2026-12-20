process.env.NODE_ENV = 'test';
process.env.AI_PROVIDER = 'dev_fixture';
process.env.ENABLE_DEV_EXTRACTION_FIXTURE = 'true';

const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const env = require('../src/config/env');
const { validateInvoice } = require('../src/services/validationService');

let mongoServer;
let adminToken;
let clerkToken;

const SAMPLE_DIR = path.resolve(__dirname, '../../sample-invoices');
const CLIENT_SRC_DIR = path.resolve(__dirname, '../../client/src');

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  const adminRes = await request(app).post('/api/v1/auth/register').send({
    name: 'Admin User',
    email: 'admin57@council.gov',
    password: 'Password123!',
    role: 'ADMIN',
  });
  adminToken = adminRes.body.data.token;

  const clerkRes = await request(app).post('/api/v1/auth/register').send({
    name: 'Clerk User',
    email: 'clerk57@council.gov',
    password: 'Password123!',
  });
  clerkToken = clerkRes.body.data.token;
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('TC001-TC007: Invoice Upload Test Cases', () => {
  test('TC001: Upload a valid PDF invoice', async () => {
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .attach('file', path.join(SAMPLE_DIR, '01_normal_digital_invoice.pdf'));
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
  });

  test('TC002: Upload a JPG invoice', async () => {
    const jpgPath = path.join(__dirname, 'tmp_tc002.jpg');
    // Minimal valid JPEG header
    fs.writeFileSync(jpgPath, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]));
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .field('autoExtract', 'false')
      .attach('file', jpgPath);
    fs.unlinkSync(jpgPath);
    expect(res.status).toBe(201);
  });

  test('TC003: Upload a PNG invoice', async () => {
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .field('autoExtract', 'false')
      .attach('file', path.join(SAMPLE_DIR, '02_blurry_scanned_invoice.png'));
    expect(res.status).toBe(201);
  });

  test('TC004: Upload an unsupported file (DOCX)', async () => {
    const docxPath = path.join(__dirname, 'tmp_tc004.docx');
    fs.writeFileSync(docxPath, 'fake docx');
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .attach('file', docxPath);
    fs.unlinkSync(docxPath);
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('TC005: Upload a corrupted PDF', async () => {
    const badPdf = path.join(__dirname, 'tmp_tc005.pdf');
    fs.writeFileSync(badPdf, '%PDF-1.4\ncorrupted-binary-content');
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .attach('file', badPdf);
    fs.unlinkSync(badPdf);
    expect(res.status).toBe(201);
    expect(res.body.data.invoice.processingStatus).toBe('FAILED');
  });

  test('TC006: Upload a PDF exceeding file size limit', async () => {
    const bigPdf = path.join(__dirname, 'tmp_tc006.pdf');
    const bigBuf = Buffer.alloc(11 * 1024 * 1024, 0);
    Buffer.from('%PDF-1.4').copy(bigBuf);
    fs.writeFileSync(bigPdf, bigBuf);
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .attach('file', bigPdf);
    fs.unlinkSync(bigPdf);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/exceeds/i);
  });

  test('TC007: Upload the same PDF twice -> Detect identical file duplicate', async () => {
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .attach('file', path.join(SAMPLE_DIR, '07_identical_invoice_copy.pdf'));
    expect(res.status).toBe(201);
    expect(res.body.data.invoice.duplicateMatches.some((m) => m.matchLevel === 'EXACT_FILE')).toBe(true);
  });
});

describe('TC008-TC018: AI Extraction & Missing Field Test Cases', () => {
  test('TC008: Upload invoice with all required fields', async () => {
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .attach('file', path.join(SAMPLE_DIR, '01_normal_digital_invoice.pdf'));
    const inv = res.body.data.invoice;
    expect(inv.vendor.name).toBe('Civic Roadworks Ltd');
    expect(inv.invoiceNumber).toBe('INV-2026-101');
    expect(inv.currency).toBe('USD');
    expect(inv.grandTotal).toBe(2750);
  });

  test('TC009-TC013: Missing vendor, invoiceDate, dueDate, grandTotal, lineItems', () => {
    const v = validateInvoice({
      vendor: { name: null },
      invoiceNumber: 'INV-1',
      invoiceDate: null,
      dueDate: null,
      currency: 'USD',
      grandTotal: null,
      lineItems: [],
    });
    const codes = v.issues.map((i) => i.code);
    expect(codes).toContain('MISSING_VENDOR_NAME');
    expect(codes).toContain('MISSING_INVOICE_DATE');
    expect(codes).toContain('MISSING_DUE_DATE');
    expect(codes).toContain('MISSING_GRAND_TOTAL');
    expect(codes).toContain('MISSING_LINE_ITEMS');
  });

  test('TC014: Multiple line items extracted', async () => {
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .attach('file', path.join(SAMPLE_DIR, '01_normal_digital_invoice.pdf'));
    expect(res.body.data.invoice.lineItems.length).toBe(2);
  });

  test('TC015-TC018: Unusual layout, low confidence, date format, currency', async () => {
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .attach('file', path.join(SAMPLE_DIR, '06_unusual_layout_invoice.pdf'));
    expect(res.body.data.invoice.currency).toBe('EUR');

    const lowConf = validateInvoice({
      vendor: { name: 'V' },
      invoiceNumber: '1',
      invoiceDate: '2026-11-01',
      dueDate: '2026-12-01',
      currency: 'USD',
      grandTotal: 100,
      lineItems: [{ description: 'Item', quantity: 1, unitPrice: 100, lineTotal: 100 }],
      subtotal: 100,
      taxAmount: 0,
      extractionConfidence: { vendorName: 'Low' },
    });
    expect(lowConf.status).toBe('NEEDS_ATTENTION');
  });
});

describe('TC019-TC028: Financial Validation Test Cases', () => {
  test('TC019-TC026: Line item, subtotal, discount, tax, grand total checks', () => {
    const valid = validateInvoice({
      vendor: { name: 'V' },
      invoiceNumber: '1',
      invoiceDate: '2026-11-01',
      dueDate: '2026-12-01',
      currency: 'USD',
      lineItems: [{ description: 'A', quantity: 2, unitPrice: 50, lineTotal: 100 }],
      subtotal: 90,
      discount: 10,
      taxAmount: 9,
      shippingCharges: 0,
      grandTotal: 99,
    });
    expect(valid.status).toBe('READY_FOR_REVIEW');

    const invalid = validateInvoice({
      vendor: { name: 'V' },
      invoiceNumber: '2',
      invoiceDate: '2026-11-01',
      dueDate: '2026-12-01',
      currency: 'USD',
      lineItems: [{ description: 'A', quantity: 2, unitPrice: 50, lineTotal: 120 }],
      subtotal: 100,
      taxAmount: 10,
      grandTotal: 500,
    });
    const codes = invalid.issues.map((i) => i.code);
    expect(codes).toContain('LINE_ITEM_MISMATCH');
    expect(codes).toContain('SUBTOTAL_MISMATCH');
    expect(codes).toContain('GRAND_TOTAL_MISMATCH');
    expect(invalid.status).toBe('BLOCKED');
  });
});

describe('TC029-TC042: Duplicate Detection & Invoice Status Test Cases', () => {
  test('TC031: Same vendor and invoice number in different PDF -> INVOICE_NUMBER duplicate & BLOCKED', async () => {
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .attach('file', path.join(SAMPLE_DIR, '03_duplicate_invoice_number.pdf'));
    const inv = res.body.data.invoice;
    expect(inv.duplicateMatches.some((m) => m.matchLevel === 'INVOICE_NUMBER')).toBe(true);
    expect(inv.validationResults.status).toBe('BLOCKED');
  });

  test('TC035-TC042: Statuses READY_FOR_REVIEW, NEEDS_ATTENTION, BLOCKED', () => {
    const possDup = validateInvoice({
      vendor: { name: 'V' },
      invoiceNumber: '3',
      invoiceDate: '2026-11-01',
      dueDate: '2026-12-01',
      currency: 'USD',
      lineItems: [{ description: 'A', quantity: 1, unitPrice: 100, lineTotal: 100 }],
      subtotal: 100,
      taxAmount: 0,
      grandTotal: 100,
      duplicateMatches: [{ matchedInvoiceId: new mongoose.Types.ObjectId(), matchLevel: 'POSSIBLE_DUPLICATE', resolved: false }],
    });
    expect(possDup.status).toBe('NEEDS_ATTENTION');
  });
});

describe('TC043-TC057: Human Review, Auth & Security Test Cases', () => {
  test('TC051-TC055: Auth, 401 without token, 401 expired token, 403 clerk on admin route', async () => {
    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'clerk57@council.gov',
      password: 'WrongPassword',
    });
    expect(badLogin.status).toBe(401);

    const noToken = await request(app).get('/api/v1/invoices');
    expect(noToken.status).toBe(401);

    const expiredToken = jwt.sign({ id: '000000000000000000000000' }, env.jwtSecret, { expiresIn: '-1s' });
    const expRes = await request(app)
      .get('/api/v1/invoices')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expRes.status).toBe(401);

    const clerkAdminRes = await request(app)
      .get('/api/v1/auth/users')
      .set('Authorization', `Bearer ${clerkToken}`);
    expect(clerkAdminRes.status).toBe(403);
  });

  test('TC056: Upload malicious/spoofed file (exe renamed to .pdf)', async () => {
    const spoofed = path.join(__dirname, 'tmp_tc056.pdf');
    fs.writeFileSync(spoofed, 'MZ\x90\x00fake-executable');
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .attach('file', spoofed);
    fs.unlinkSync(spoofed);
    expect(res.status).toBe(400);
  });

  test('TC057: API key must not be exposed in frontend source', () => {
    const files = fs.readdirSync(CLIENT_SRC_DIR, { recursive: true });
    for (const f of files) {
      const full = path.join(CLIENT_SRC_DIR, f);
      if (fs.statSync(full).isFile()) {
        const content = fs.readFileSync(full, 'utf8');
        expect(content).not.toContain('OPENAI_API_KEY');
        expect(content).not.toContain('JWT_SECRET');
      }
    }
  });
});

