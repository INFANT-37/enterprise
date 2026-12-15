const fs = require('fs');
const path = require('path');

let cloudinary = null;
function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function getCloudinary() {
  if (!cloudinary && isCloudinaryConfigured()) {
    cloudinary = require('cloudinary').v2;
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });
  }
  return cloudinary;
}

async function storeUploadedFile(file, folder = 'proflow') {
  if (!file) return null;

  if (isCloudinaryConfigured()) {
    const cld = getCloudinary();
    const result = await cld.uploader.upload(file.path, {
      folder,
      resource_type: 'auto',
    });
    // Remove local temp file after cloud upload
    if (fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }
    return {
      storedFileName: file.filename,
      filePath: '',
      fileUrl: result.secure_url,
      cloudinaryPublicId: result.public_id,
    };
  }

  return {
    storedFileName: file.filename,
    filePath: path.resolve(file.path),
    fileUrl: '',
    cloudinaryPublicId: '',
  };
}

module.exports = {
  isCloudinaryConfigured,
  storeUploadedFile,
};
