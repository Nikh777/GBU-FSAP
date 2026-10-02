export const errorHandler = (err, req, res, next) => {
  console.error('[Unhandled Error]:', err);

  // Multer Errors
  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        error: 'FILE_TOO_LARGE',
        message: 'File size exceeds maximum permitted limit (5MB for screenshots, 15MB for Excel).',
      });
    }
    return res.status(400).json({
      success: false,
      error: 'UPLOAD_ERROR',
      message: err.message,
    });
  }

  // Zod Validation Errors
  if (err.name === 'ZodError') {
    const errorDetails = err.errors.map((e) => ({
      field: e.path.join('.'),
      message: e.message,
    }));
    return res.status(400).json({
      success: false,
      error: 'VALIDATION_ERROR',
      message: errorDetails[0]?.message || 'Validation failed. Please verify input data.',
      details: errorDetails,
    });
  }

  const statusCode = err.statusCode || 500;
  const message = err.message || 'An unexpected error occurred while processing the request.';

  res.status(statusCode).json({
    success: false,
    error: err.error || 'SERVER_ERROR',
    message,
  });
};
