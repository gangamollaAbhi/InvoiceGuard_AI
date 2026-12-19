const jwt = require('jsonwebtoken');
const User = require('../models/User');
const env = require('../config/env');
const { USER_ROLES } = require('../constants/invoiceConstants');
const { sendSuccess, AppError } = require('../utils/apiResponse');

function signToken(userId) {
  return jwt.sign({ id: userId }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

async function register(req, res, next) {
  try {
    const { name, email, password, role } = req.body;
    const existing = await User.findOne({ email });
    if (existing) {
      return next(new AppError('An account with this email already exists.', 409));
    }

    // Only allow ADMIN role if there are no users yet (initial setup) or if requested by an ADMIN
    const userCount = await User.countDocuments();
    let assignedRole = USER_ROLES.CLERK;
    if (userCount === 0 && role === USER_ROLES.ADMIN) {
      assignedRole = USER_ROLES.ADMIN;
    }

    const user = await User.create({
      name,
      email,
      password,
      role: assignedRole,
    });

    const token = signToken(user._id);
    sendSuccess(res, { user, token }, 'User registered successfully', 201);
  } catch (error) {
    next(error);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email }).select('+password');

    if (!user || !(await user.comparePassword(password))) {
      return next(new AppError('Invalid email or password.', 401));
    }

    if (!user.isActive) {
      return next(new AppError('Your account has been deactivated. Contact an administrator.', 403));
    }

    const token = signToken(user._id);
    sendSuccess(res, { user: user.toJSON(), token }, 'Login successful');
  } catch (error) {
    next(error);
  }
}

async function getMe(req, res) {
  sendSuccess(res, { user: req.user }, 'Current user retrieved');
}

async function listUsers(req, res, next) {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    sendSuccess(res, { users }, 'Users retrieved');
  } catch (error) {
    next(error);
  }
}

async function createUserByAdmin(req, res, next) {
  try {
    const { name, email, password, role } = req.body;
    const existing = await User.findOne({ email });
    if (existing) {
      return next(new AppError('An account with this email already exists.', 409));
    }

    const user = await User.create({
      name,
      email,
      password,
      role: role || USER_ROLES.CLERK,
    });

    sendSuccess(res, { user }, 'User account created', 201);
  } catch (error) {
    next(error);
  }
}

async function toggleUserStatus(req, res, next) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return next(new AppError('User not found.', 404));
    }
    if (user._id.toString() === req.user._id.toString()) {
      return next(new AppError('You cannot deactivate your own account.', 400));
    }
    user.isActive = !user.isActive;
    await user.save();
    sendSuccess(res, { user }, `User ${user.isActive ? 'activated' : 'deactivated'}`);
  } catch (error) {
    next(error);
  }
}

async function deleteUser(req, res, next) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return next(new AppError('User not found.', 404));
    }
    if (user._id.toString() === req.user._id.toString()) {
      return next(new AppError('You cannot delete your own account.', 400));
    }
    await User.deleteOne({ _id: user._id });
    sendSuccess(res, null, 'User deleted successfully');
  } catch (error) {
    next(error);
  }
}

module.exports = {
  register,
  login,
  getMe,
  listUsers,
  createUserByAdmin,
  toggleUserStatus,
  deleteUser,
};

