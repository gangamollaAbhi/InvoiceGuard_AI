const { sendError } = require('../utils/apiResponse');
const env = require('../config/env');

function notFoundHandler(req, res, next) {
  sendError(res, `Route not found: ${req.method} ${req.originalUrl}`, 404);
}

function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';
  let errors = err.errors || null;

  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}`;
  } else if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    message = `Duplicate value for ${field}`;
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation failed';
    errors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  } else if (err.code === 'LIMIT_FILE_SIZE') {
    statusCode = 400;
    message = `File size exceeds the maximum limit of ${Math.round(env.maxFileSizeBytes / (1024 * 1024))}MB`;
  } else if (err.name === 'MulterError') {
    statusCode = 400;
    message = err.message;
  }

  if (env.nodeEnv === 'development' && statusCode >= 500) {
    console.error('Server Error:', err);
  }

  sendError(res, message, statusCode, errors);
}

module.exports = {
  notFoundHandler,
  errorHandler,
};

