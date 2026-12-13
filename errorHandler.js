const log = require('../utils/logger');

module.exports = (err, req, res, _next) => {
  log.error({ err: err.message, path: req.path }, 'request failed');
  const status = err.status || 500;
  res.status(status).json({ error: err.publicMessage || 'internal_error' });
};
