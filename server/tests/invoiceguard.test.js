process.env.NODE_ENV = 'test';
process.env.AI_PROVIDER = 'dev_fixture';
process.env.ENABLE_DEV_EXTRACTION_FIXTURE = 'true';

const path = require('path');
const fs = require('fs');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');

let mongoServer;
let adminToken;
let clerkToken;

const SAMPLE_DIR = path.resolve(__dirname, '../../sample-invoices');

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.ENABLE_DEV_EXTRACTION_FIXTURE = 'true';
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('InvoiceGuard AI End-to-End API Tests', () => {
  test('1. Auth: Register first user as ADMIN and second user as CLERK, then login', async () => {
    const adminRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Council Admin',
      email: 'admin@council.gov',
      password: 'Password123!',
      role: 'ADMIN',
    });
    expect(adminRes.status).toBe(201);
    expect(adminRes.body.data.user.role).toBe('ADMIN');
    adminToken = adminRes.body.data.token;

    const clerkRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Accounts Clerk',
      email: 'clerk@council.gov',
      password: 'Password123!',
      role: 'ADMIN', // Should be forced to CLERK since admin already exists
    });
    expect(clerkRes.status).toBe(201);
    expect(clerkRes.body.data.user.role).toBe('CLERK');
    clerkToken = clerkRes.body.data.token;

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'clerk@council.gov',
      password: 'Password123!',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.token).toBeTruthy();

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${clerkToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('clerk@council.gov');
  });

  test('2. Upload: Reject unsupported file format', async () => {
    const tmpTxt = path.join(__dirname, 'invalid.txt');
    fs.writeFileSync(tmpTxt, 'not an invoice');
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .attach('file', tmpTxt);
    fs.unlinkSync(tmpTxt);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  let normalInvoiceId;

  test('3. Upload & Extract: Normal digital PDF -> READY_FOR_REVIEW', async () => {
    const filePath = path.join(SAMPLE_DIR, '01_normal_digital_invoice.pdf');
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .attach('file', filePath);

    expect(res.status).toBe(201);
    const inv = res.body.data.invoice;
    normalInvoiceId = inv._id;
    expect(inv.vendor.name).toBe('Civic Roadworks Ltd');
    expect(inv.invoiceNumber).toBe('INV-2026-101');
    expect(inv.grandTotal).toBe(2750);
    expect(inv.validationResults.status).toBe('READY_FOR_REVIEW');
  });

  test('4. Duplicate Detection: Level 1 Exact File (SHA-256) -> BLOCKED', async () => {
    const filePath = path.join(SAMPLE_DIR, '07_identical_invoice_copy.pdf');
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .attach('file', filePath);

    expect(res.status).toBe(201);
    const inv = res.body.data.invoice;
    expect(inv.validationResults.status).toBe('BLOCKED');
    expect(inv.duplicateMatches.some((m) => m.matchLevel === 'EXACT_FILE')).toBe(true);

    // Blocked invoice cannot be approved
    const approveRes = await request(app)
      .post(`/api/v1/invoices/${inv._id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(approveRes.status).toBe(400);
  });

  test('5. Financial Validation: Incorrect grand total -> BLOCKED, then manual edit fixes it', async () => {
    const filePath = path.join(SAMPLE_DIR, '04_incorrect_grand_total.pdf');
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .attach('file', filePath);

    expect(res.status).toBe(201);
    const inv = res.body.data.invoice;
    expect(inv.validationResults.status).toBe('BLOCKED');
    expect(inv.validationResults.issues.some((i) => i.code === 'GRAND_TOTAL_MISMATCH')).toBe(true);

    // Clerk corrects grandTotal to 1650 (1500 + 150)
    const patchRes = await request(app)
      .patch(`/api/v1/invoices/${inv._id}`)
      .set('Authorization', `Bearer ${clerkToken}`)
      .send({ grandTotal: 1650, amountDue: 1650 });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.invoice.validationResults.status).toBe('READY_FOR_REVIEW');
  });

  test('6. Missing Due Date -> NEEDS_ATTENTION', async () => {
    const filePath = path.join(SAMPLE_DIR, '05_missing_due_date.pdf');
    const res = await request(app)
      .post('/api/v1/invoices/upload')
      .set('Authorization', `Bearer ${clerkToken}`)
      .attach('file', filePath);

    expect(res.status).toBe(201);
    const inv = res.body.data.invoice;
    expect(inv.validationResults.status).toBe('NEEDS_ATTENTION');
    expect(inv.validationResults.issues.some((i) => i.code === 'MISSING_DUE_DATE')).toBe(true);
  });

  test('7. Approval Workflow & RBAC & Audit Trail', async () => {
    // Clerk cannot approve
    const clerkApprove = await request(app)
      .post(`/api/v1/invoices/${normalInvoiceId}/approve`)
      .set('Authorization', `Bearer ${clerkToken}`);
    expect(clerkApprove.status).toBe(403);

    // Clerk submits for approval
    const submitRes = await request(app)
      .post(`/api/v1/invoices/${normalInvoiceId}/submit-review`)
      .set('Authorization', `Bearer ${clerkToken}`);
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.invoice.reviewStatus).toBe('PENDING_APPROVAL');

    // Admin approves
    const adminApprove = await request(app)
      .post(`/api/v1/invoices/${normalInvoiceId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminApprove.status).toBe(200);
    expect(adminApprove.body.data.invoice.reviewStatus).toBe('APPROVED');

    // Audit trail recorded
    const auditRes = await request(app)
      .get(`/api/v1/invoices/${normalInvoiceId}/audit`)
      .set('Authorization', `Bearer ${clerkToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.logs.length).toBeGreaterThanOrEqual(4);
  });

  test('8. Dashboard Stats API', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.stats.totalInvoices).toBeGreaterThanOrEqual(4);
  });
});

