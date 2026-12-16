import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

export const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES_PER_INCIDENT = 5;

const storage = multer.memoryStorage();

const uploader = multer({
  storage,
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: MAX_IMAGES_PER_INCIDENT,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      return cb(
        new ApiError(
          400,
          `Unsupported file type (${file.mimetype}). Only JPEG, PNG, and WebP images are allowed.`
        )
      );
    }
    return cb(null, true);
  },
});

export function uploadIncidentImages(req, res, next) {
  const middleware = uploader.array('images', MAX_IMAGES_PER_INCIDENT);

  middleware(req, res, (error) => {
    if (!error) {
      return next();
    }

    if (error instanceof ApiError) {
      return next(error);
    }

    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return next(new ApiError(400, 'Each uploaded image must be 5 MB or smaller.'));
      }
      if (error.code === 'LIMIT_FILE_COUNT') {
        return next(
          new ApiError(400, `You can upload at most ${MAX_IMAGES_PER_INCIDENT} images per report.`)
        );
      }
      if (error.code === 'LIMIT_UNEXPECTED_FILE') {
        return next(new ApiError(400, 'Unexpected upload field. Use the "images" field.'));
      }
      return next(new ApiError(400, error.message));
    }

    return next(error);
  });
}

function hasValidImageMagicBytes(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return false;
  }

  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }

  if (mimeType === 'image/webp') {
    const riffHeader = buffer.subarray(0, 4).toString('ascii') === 'RIFF';
    const webpSignature = buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    return riffHeader && webpSignature;
  }

  return false;
}

export function validateImageSignatures(files = []) {
  for (const file of files) {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      throw new ApiError(400, `Unsupported image type: ${file.mimetype}`);
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      throw new ApiError(400, 'Each uploaded image must be 5 MB or smaller.');
    }
    if (!hasValidImageMagicBytes(file.buffer, file.mimetype)) {
      throw new ApiError(
        400,
        `Invalid image file "${file.originalname}". File content does not match ${file.mimetype}.`
      );
    }
  }
}
