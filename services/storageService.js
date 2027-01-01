const fs = require('fs');
const path = require('path');
const appConfig = require('../config/appConfig');

const saveUploadedAsset = (file, folderName) => {
  if (!file) return '';
  const targetDir = path.join(appConfig.paths.publicUploads, folderName);
  fs.mkdirSync(targetDir, { recursive: true });

  const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
  const safeName = `${folderName}-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
  const destPath = path.join(targetDir, safeName);

  if (file.buffer) {
    fs.writeFileSync(destPath, file.buffer);
  } else if (file.path && fs.existsSync(file.path)) {
    fs.copyFileSync(file.path, destPath);
  }

  return `/uploads/${folderName}/${safeName}`;
};

const saveCompressedDataUrl = (dataUrl) => {
  const match = String(dataUrl || '').match(/^data:image\/(webp|jpeg|jpg|png);base64,(.+)$/i);
  if (!match) return '';

  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');

  if (buffer.length > appConfig.maxCompressedChatImageBytes) {
    throw new Error('Compressed image exceeds 600KB limit');
  }

  const uploadsDir = path.join(appConfig.paths.publicUploads, 'chat');
  fs.mkdirSync(uploadsDir, { recursive: true });

  const filename = `chat-${Date.now()}-${Math.round(Math.random() * 1e6)}.${ext}`;
  fs.writeFileSync(path.join(uploadsDir, filename), buffer);
  return `/uploads/chat/${filename}`;
};

module.exports = {
  saveUploadedAsset,
  saveCompressedDataUrl
};
