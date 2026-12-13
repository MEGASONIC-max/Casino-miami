const jwt = require('jsonwebtoken');
const config = require('../config');

function protect(req, res, next) {
  const token = req.cookies?.session || (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'unauthenticated' });
  try {
    req.user = jwt.verify(token, config.jwt.secret);
    next();
  } catch {
    res.status(401).json({ error: 'invalid_token' });
  }
}

function adminOnly(req, res, next) {
  if (req.user?.role === 'admin') return next();
  res.status(403).json({ error: 'forbidden' });
}

module.exports = { protect, adminOnly };
