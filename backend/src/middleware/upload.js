const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { ALL_ALLOWED_EXTENSIONS, ALLOWED_FILE_EXTENSIONS } = require('../config/constants');

const uploadDir = path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeBase = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 60);
    const uniqueSuffix = `${Date.now()}_${Math.round(Math.random() * 1e6)}`;
    cb(null, `${safeBase}_${uniqueSuffix}${ext}`);
  },
});

function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALL_ALLOWED_EXTENSIONS.includes(ext)) {
    return cb(
      new Error(
        `Unsupported file extension '${ext}'. Allowed types: Images, Videos, PDFs, 3D Models, ZIP archives, and Design files.`
      ),
      false
    );
  }
  cb(null, true);
}

const maxSizeMB = Number(process.env.MAX_FILE_SIZE_MB || 50);

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: maxSizeMB * 1024 * 1024,
  },
});

function detectFileCategory(filename) {
  const ext = path.extname(filename).toLowerCase();
  for (const [category, exts] of Object.entries(ALLOWED_FILE_EXTENSIONS)) {
    if (exts.includes(ext)) return category;
  }
  return 'other';
}

module.exports = {
  upload,
  uploadDir,
  detectFileCategory,
};
