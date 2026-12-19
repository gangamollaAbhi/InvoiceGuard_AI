const express = require('express');
const upload = require('../middleware/uploadMiddleware');
const { protect, authorize } = require('../middleware/authMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const {
  updateInvoiceSchema,
  rejectInvoiceSchema,
  resolveDuplicateSchema,
} = require('../validators/invoiceValidators');
const { USER_ROLES } = require('../constants/invoiceConstants');
const invoiceController = require('../controllers/invoiceController');

const router = express.Router();

router.use(protect);

router.get('/audit/all', authorize(USER_ROLES.ADMIN), invoiceController.listAllAuditLogs);
router.delete('/all', authorize(USER_ROLES.ADMIN), invoiceController.deleteAllInvoices);

router.post('/upload', upload.single('file'), invoiceController.uploadInvoice);
router.get('/', invoiceController.listInvoices);
router.get('/:id', invoiceController.getInvoiceById);
router.patch('/:id', validateBody(updateInvoiceSchema), invoiceController.updateInvoice);
router.delete('/:id', invoiceController.deleteInvoice);

router.post('/:id/extract', invoiceController.extractInvoice);
router.post('/:id/revalidate', invoiceController.revalidateInvoice);
router.get('/:id/preview', invoiceController.previewInvoiceFile);

router.get('/:id/validation', invoiceController.getValidationResults);
router.get('/:id/duplicates', invoiceController.getDuplicates);
router.get('/:id/audit', invoiceController.getInvoiceAudit);

router.post('/:id/submit-review', invoiceController.submitForReview);
router.post('/:id/approve', authorize(USER_ROLES.ADMIN), invoiceController.approveInvoice);
router.post(
  '/:id/reject',
  authorize(USER_ROLES.ADMIN),
  validateBody(rejectInvoiceSchema),
  invoiceController.rejectInvoice
);
router.post(
  '/:id/resolve-duplicate',
  authorize(USER_ROLES.ADMIN),
  validateBody(resolveDuplicateSchema),
  invoiceController.resolveDuplicate
);

module.exports = router;

