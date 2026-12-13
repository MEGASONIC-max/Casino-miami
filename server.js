require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const pinoHttp = require('pino-http');

const config = require('./config');
const log = require('./utils/logger');
const errorHandler = require('./middleware/errorHandler');
const apiRoutes = require('./routes/api');

const app = express();

// Ensure upload dir exists at boot
if (!fs.existsSync(config.payments.upload.dir)) {
  fs.mkdirSync(config.payments.upload.dir, { recursive: true });
}

// Security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      frameAncestors: ["'none'"]
    }
  },
  crossOriginEmbedderPolicy: false
}));

// CORS — only the configured origin
app.use(cors({
  origin: config.appOrigin,
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Body parsers
app.use(express.json({ limit: '256kb' }));
app.use(express.urlencoded({ extended: false, limit: '256kb' }));
app.use(cookieParser(config.jwt.cookieSecret));

// Structured request logging
app.use(pinoHttp({ logger: log }));

// Global rate limit
app.use(rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false
}));

// Serve uploaded proof files (admin views these)
app.use('/uploads', express.static(config.payments.upload.dir, {
  dotfiles: 'deny',
  maxAge: '1h',
  setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff')
}));

// API
app.use('/api', apiRoutes);

// Static frontend
app.use(express.static(path.join(__dirname, '../frontend'), {
  extensions: ['html'],
  index: 'index.html'
}));

// SPA fallback
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// Central error handler — never leaks stack traces to the client
app.use(errorHandler);

// Boot
const server = app.listen(config.port, () => {
  log.info({ port: config.port, env: config.env }, 'casinomiami listening');
});

// Graceful shutdown
function shutdown(sig) {
  log.info({ sig }, 'shutting down');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (err) => log.error({ err: err?.message }, 'unhandled rejection'));
