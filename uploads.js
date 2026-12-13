const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');

if (!fs.existsSync(config.payments.upload.dir)) {
  fs.mkdirSync(config.payments.upload.dir, { recursive: true });
}

function saveProof(buffer, originalName) {
  const ext = (path.extname(originalName || '').toLowerCase() || '.jpg').replace(/[^a-z0-9.]/g, '');
  const name = crypto.randomBytes(16).toString('hex') + ext;
  const full = path.join(config.payments.upload.dir, name);
  fs.writeFileSync(full, buffer, { mode: 0o644 });
  return name;
}

module.exports = { saveProof };
