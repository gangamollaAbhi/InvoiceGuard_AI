const express = require('express');
const {
  register,
  login,
  getMe,
  listUsers,
  createUserByAdmin,
  toggleUserStatus,
  deleteUser,
} = require('../controllers/authController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { validateBody } = require('../middleware/validateMiddleware');
const { registerSchema, loginSchema } = require('../validators/authValidators');
const { USER_ROLES } = require('../constants/invoiceConstants');

const router = express.Router();

router.post('/register', validateBody(registerSchema), register);
router.post('/login', validateBody(loginSchema), login);
router.get('/me', protect, getMe);

// Admin user management
router.get('/users', protect, authorize(USER_ROLES.ADMIN), listUsers);
router.post('/users', protect, authorize(USER_ROLES.ADMIN), validateBody(registerSchema), createUserByAdmin);
router.patch('/users/:id/toggle-status', protect, authorize(USER_ROLES.ADMIN), toggleUserStatus);
router.delete('/users/:id', protect, authorize(USER_ROLES.ADMIN), deleteUser);

module.exports = router;

