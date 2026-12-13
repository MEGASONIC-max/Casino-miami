const express = require('express');
const router = express.Router();
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const config = require('../config');
const auth = require('../controllers/authController');
const wallet = require('../controllers/walletController');
const games = require('../controllers/gameController');
const sports = require('../controllers/sportsController');
const admin = require('../controllers/adminController');
const { protect, adminOnly } = require('../middleware/auth');

const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.payments.upload.maxBytes }
});

router.post('/auth/register', authLimit, auth.registerRules, auth.register);
router.post('/auth/login', authLimit, auth.login);
router.post('/auth/logout', auth.logout);
router.post('/auth/recover', authLimit, auth.recover);

router.get('/wallet', protect, wallet.getWallet);
router.post('/wallet/deposit', protect, upload.single('proof'), wallet.submitDeposit);
router.post('/wallet/withdraw', protect, wallet.requestWithdrawal);

router.get('/games', protect, games.listGames);
router.get('/games/launch', protect, games.launch);

router.get('/sports', protect, sports.listSports);
router.get('/sports/events', protect, sports.listEvents);
router.post('/sports/bet', protect, sports.placeBet);

router.get('/admin/users', protect, adminOnly, admin.listUsers);
router.post('/admin/users/:id/suspend', protect, adminOnly, admin.suspendUser);

router.get('/admin/deposits', protect, adminOnly, admin.listDeposits);
router.post('/admin/deposits/:id/approve', protect, adminOnly, admin.approveDeposit);
router.post('/admin/deposits/:id/reject', protect, adminOnly, admin.rejectDeposit);

router.get('/admin/withdrawals', protect, adminOnly, admin.listWithdrawals);
router.post('/admin/withdrawals/:id/start', protect, adminOnly, admin.startWithdrawal);
router.post('/admin/withdrawals/:id/complete', protect, adminOnly, admin.completeWithdrawal);
router.post('/admin/withdrawals/:id/reject', protect, adminOnly, admin.rejectWithdrawal);

module.exports = router;
