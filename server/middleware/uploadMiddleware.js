const multer = require('multer');
const path = require('path');

// Use Memory Storage for serverless persistence directly in PostgreSQL BYTEA
const storage = multer.memoryStorage();

const ALLOWED_EXTENSIONS_BY_MIME = {
  'application/pdf': ['.pdf'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png']
};

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
  const allowedExtensions = ['.pdf', '.jpg', '.jpeg', '.png'];
  const ext = path.extname(file.originalname).toLowerCase();

  if (allowedTypes.includes(file.mimetype) && allowedExtensions.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF and image files (JPG, JPEG, PNG) under 150 KB are allowed.'), false);
  }
};

/**
 * Inspect file buffer magic bytes to verify actual file signature.
 * Returns detected MIME type or null if unsupported.
 */
function detectMimeFromMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 5) {
    return null;
  }

  // PDF: "%PDF-" (25 50 44 46 2D)
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  return null;
}

/**
 * Validates an uploaded multer file by magic bytes and extension consistency.
 */
function validateUploadedFileMagicBytes(file) {
  if (!file) return { valid: true };

  const detectedMime = detectMimeFromMagicBytes(file.buffer);
  if (!detectedMime) {
    return {
      valid: false,
      message: 'Uploaded file failed signature verification. Only genuine PDF, JPG, JPEG, or PNG files are allowed.'
    };
  }

  const ext = path.extname(file.originalname || '').toLowerCase();
  const validExts = ALLOWED_EXTENSIONS_BY_MIME[detectedMime] || [];
  if (!validExts.includes(ext)) {
    return {
      valid: false,
      message: `File extension (${ext || 'unknown'}) does not match actual file content (${detectedMime}).`
    };
  }

  file.detectedMimetype = detectedMime;
  return { valid: true, detectedMime };
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 150 * 1024 } // Strict 150 KB limit
});

function handleCertificateUpload(req, res, next) {
  upload.single('certificate')(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        error: err.message || 'File upload failed. Ensure file size is within 150 KB (PDF, JPG, JPEG, PNG).',
        errors: [{ param: 'certificate', msg: err.message || 'Invalid certificate file.' }]
      });
    }

    if (req.file) {
      const magicCheck = validateUploadedFileMagicBytes(req.file);
      if (!magicCheck.valid) {
        return res.status(400).json({
          success: false,
          error: magicCheck.message,
          errors: [{ param: 'certificate', msg: magicCheck.message }]
        });
      }
      req.file.mimetype = magicCheck.detectedMime;
    }

    next();
  });
}

upload.detectMimeFromMagicBytes = detectMimeFromMagicBytes;
upload.validateUploadedFileMagicBytes = validateUploadedFileMagicBytes;
upload.handleCertificateUpload = handleCertificateUpload;

module.exports = upload;
