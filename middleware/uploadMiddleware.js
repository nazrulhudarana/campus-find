const fs = require('fs');
const path = require('path');
const multer = require('multer');
const appConfig = require('../config/appConfig');

const uploadDir = appConfig.paths.uploads;
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const itemDiskStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    cb(null, safeName);
  }
});

const imageFileFilter = (_req, file, cb) => {
  if (file.mimetype && file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed'), false);
  }
};

const uploadItemPhotos = multer({
  storage: itemDiskStorage,
  fileFilter: imageFileFilter,
  limits: { fileSize: appConfig.maxUploadBytes }
});

const uploadProfileAsset = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: appConfig.maxUploadBytes }
});

module.exports = {
  uploadItemPhotos,
  uploadProfileAsset
};
