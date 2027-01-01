const path = require('path');

const ROOT_DIR = path.join(__dirname, '..');

const appConfig = {
  port: process.env.PORT || 5050,
  host: '0.0.0.0',
  jsonLimit: '2mb',
  otpTtlMs: 5 * 60 * 1000,
  maxUploadBytes: 5 * 1024 * 1024,
  maxCompressedChatImageBytes: 600 * 1024,
  defaultCoordinates: {
    lat: 23.7689,
    lng: 90.4067
  },
  paths: {
    root: ROOT_DIR,
    uploads: path.join(ROOT_DIR, 'uploads'),
    publicDir: path.join(ROOT_DIR, 'public'),
    publicUploads: path.join(ROOT_DIR, 'public', 'uploads'),
    logo: path.join(ROOT_DIR, 'uploads', 'logo.png')
  }
};

module.exports = appConfig;
