import { cloudinary, isCloudinaryConfigured } from '../config/cloudinary.js';
import { validateImageSignatures } from '../middleware/upload.middleware.js';
import { ApiError } from '../utils/ApiError.js';

function uploadSingleBuffer(file) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'resolvex/incidents',
        resource_type: 'image',
      },
      (error, result) => {
        if (error || !result?.secure_url) {
          return reject(
            new ApiError(502, error?.message || 'Failed to upload image evidence to Cloudinary')
          );
        }
        return resolve({
          url: result.secure_url,
          publicId: result.public_id,
          originalName: file.originalname || '',
          mimeType: file.mimetype || '',
          sizeBytes: file.size || 0,
        });
      }
    );

    stream.end(file.buffer);
  });
}

export async function uploadIncidentEvidence(files = []) {
  if (!files || files.length === 0) {
    return [];
  }

  validateImageSignatures(files);

  if (!isCloudinaryConfigured() && process.env.NODE_ENV !== 'test') {
    throw new ApiError(
      503,
      'Cloudinary image storage is not configured. Set CLOUDINARY_* in server/.env.'
    );
  }

  const uploaded = [];
  try {
    for (const file of files) {
      const asset = await uploadSingleBuffer(file);
      uploaded.push(asset);
    }
    return uploaded;
  } catch (error) {
    // Best-effort cleanup of already uploaded images if a later upload fails
    await Promise.allSettled(
      uploaded.map((item) => cloudinary.uploader.destroy(item.publicId, { resource_type: 'image' }))
    );
    throw error;
  }
}
