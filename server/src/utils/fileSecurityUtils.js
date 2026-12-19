const fs = require('fs');
const crypto = require('crypto');

function computeFileHash(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', (err) => reject(err));
  });
}

function validateFileMagicBytes(filePath, mimeType) {
  const fd = fs.openSync(filePath, 'r');
  const buffer = Buffer.alloc(8);
  fs.readSync(fd, buffer, 0, 8, 0);
  fs.closeSync(fd);

  const hex = buffer.toString('hex').toUpperCase();

  if (mimeType === 'application/pdf') {
    // %PDF -> 25 50 44 46
    return hex.startsWith('25504446');
  }
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    // JPEG -> FF D8 FF
    return hex.startsWith('FFD8FF');
  }
  if (mimeType === 'image/png') {
    // PNG -> 89 50 4E 47 0D 0A 1A 0A
    return hex.startsWith('89504E470D0A1A0A');
  }
  return false;
}

module.exports = {
  computeFileHash,
  validateFileMagicBytes,
};

