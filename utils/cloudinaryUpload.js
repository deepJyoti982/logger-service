import cloudinary from '../config/cloudinaryConfig.js';

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

export async function uploadToCloudinary(file, folder = 'getRide_app/users/uploads') {
  if (!file) throw new Error('No file provided for upload.');

  if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    throw new Error(`Invalid file type: ${file.mimetype}. Only images and PDFs are allowed.`);
  }

  return new Promise((resolve, reject) => {
    cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: file.mimetype === 'application/pdf' ? 'raw' : 'image',
      },
      (err, result) => {
        if (err) return reject(err);
        resolve({
          url: result.secure_url,
          public_id: result.public_id,
          mimetype: file.mimetype,
          size: file.size,
          originalname: file.originalname,
        });
      }
    ).end(file.buffer); // ✅ use buffer from multer.memoryStorage
  });
}
