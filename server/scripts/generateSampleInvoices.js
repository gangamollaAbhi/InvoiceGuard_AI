const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const OUT_DIR = path.resolve(__dirname, '../../sample-invoices');
if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

function createPdfInvoice(fileName, lines) {
  return new Promise((resolve, reject) => {
    const filePath = path.join(OUT_DIR, fileName);
    const doc = new PDFDocument({ margin: 50 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    doc.fontSize(18).text('SUPPLIER INVOICE', { align: 'left' });
    doc.moveDown(0.5);
    doc.fontSize(11);
    for (const line of lines) {
      doc.text(line);
    }

    doc.end();
    stream.on('finish', () => resolve(filePath));
    stream.on('error', reject);
  });
}

// Minimal valid 1x1 PNG generator (or simple raster) for test image
function createSamplePng(fileName) {
  const filePath = path.join(OUT_DIR, fileName);
  // Valid 1x1 white PNG
  const pngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
  fs.writeFileSync(filePath, Buffer.from(pngBase64, 'base64'));
  return filePath;
}

async function generateAll() {
  const inv1Path = await createPdfInvoice('01_normal_digital_invoice.pdf', [
    'Vendor: Civic Roadworks Ltd',
    'Address: 42 Council Way, Springfield',
    'Email: billing@civicroadworks.example',
    'Tax ID: TAX-998877',
    'Invoice Number: INV-2026-101',
    'Invoice Date: 2026-11-10',
    'Due Date: 2026-12-10',
    'PO Number: PO-2026-500',
    'Currency: USD',
    'Payment Terms: Net 30',
    'ITEM: Asphalt resurfacing | Qty: 10 | UnitPrice: 200.00 | Total: 2000.00',
    'ITEM: Traffic cones | Qty: 20 | UnitPrice: 25.00 | Total: 500.00',
    'Subtotal: 2500.00',
    'Discount: 0.00',
    'Tax Amount: 250.00',
    'Shipping Charges: 0.00',
    'Grand Total: 2750.00',
    'Amount Due: 2750.00',
  ]);

  createSamplePng('02_blurry_scanned_invoice.png');

  await createPdfInvoice('03_duplicate_invoice_number.pdf', [
    'Vendor: Civic Roadworks Ltd',
    'Invoice Number: INV-2026-101',
    'Invoice Date: 2026-11-12',
    'Due Date: 2026-12-12',
    'Currency: USD',
    'ITEM: Asphalt resurfacing | Qty: 10 | UnitPrice: 200.00 | Total: 2000.00',
    'Subtotal: 2000.00',
    'Tax Amount: 200.00',
    'Grand Total: 2200.00',
  ]);

  await createPdfInvoice('04_incorrect_grand_total.pdf', [
    'Vendor: Metro Office Supplies Inc',
    'Invoice Number: INV-2026-204',
    'Invoice Date: 2026-11-15',
    'Due Date: 2026-12-15',
    'Currency: USD',
    'ITEM: Ergonomic Chairs | Qty: 5 | UnitPrice: 300.00 | Total: 1500.00',
    'Subtotal: 1500.00',
    'Tax Amount: 150.00',
    'Grand Total: 1999.00',
  ]);

  await createPdfInvoice('05_missing_due_date.pdf', [
    'Vendor: GreenPark Landscaping Co',
    'Invoice Number: INV-2026-305',
    'Invoice Date: 2026-11-18',
    'Currency: USD',
    'ITEM: Park maintenance | Qty: 1 | UnitPrice: 800.00 | Total: 800.00',
    'Subtotal: 800.00',
    'Tax Amount: 80.00',
    'Grand Total: 880.00',
  ]);

  await createPdfInvoice('06_unusual_layout_invoice.pdf', [
    'From: Apex Water Systems',
    'Invoice #: AWS-889',
    'Invoice Date: 2026-11-20',
    'Due Date: 2026-12-20',
    'Currency: EUR',
    'ITEM: Pump inspection | Qty: 2 | UnitPrice: 450.00 | Total: 900.00',
    'Subtotal: 900.00',
    'Tax Amount: 0.00',
    'Grand Total: 900.00',
  ]);

  // 07: Identical byte-for-byte copy of 01
  fs.copyFileSync(inv1Path, path.join(OUT_DIR, '07_identical_invoice_copy.pdf'));

  console.log('Generated 7 synthetic sample invoices in sample-invoices/');
}

generateAll().catch((err) => {
  console.error(err);
  process.exit(1);
});

