const crypto = require('crypto');
const db = require('../models/db');
const config = require('../config');
const ledger = require('../services/ledgerService');
const { saveProof } = require('../utils/uploads');

async function getWallet(req, res, next) {
  try {
    const { rows } = await db.query('SELECT * FROM wallets WHERE user_id = $1', [req.user.id]);
    const { rows: entries } = await db.query(
      'SELECT id, type, amount, reference, created_at FROM ledger_entries WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50',
      [req.user.id]
    );
    const { rows: deposits } = await db.query(
      'SELECT id, stars_amount, fiat_amount, currency, payment_reference, status, rejection_reason, created_at FROM deposits WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20',
      [req.user.id]
    );
    const { rows: withdrawals } = await db.query(
      'SELECT id, stars_amount, fiat_amount, currency, payout_method, status, admin_notes, created_at FROM withdrawals WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20',
      [req.user.id]
    );
    res.json({ wallet: rows[0], ledger: entries, deposits, withdrawals });
  } catch (e) { next(e); }
}

async function submitDeposit(req, res, next) {
  try {
    const { stars, reference } = req.body;
    const starsAmount = parseInt(stars, 10);
    if (!Number.isFinite(starsAmount) || starsAmount < config.payments.deposit.minDepositStars) {
      return res.status(400).json({ error: 'amount_too_low', min: config.payments.deposit.minDepositStars });
    }
    if (starsAmount > config.payments.deposit.maxDepositStars) {
      return res.status(400).json({ error: 'amount_too_high', max: config.payments.deposit.maxDepositStars });
    }
    if (!reference || reference.length < 4) return res.status(400).json({ error: 'reference_required' });
    if (!req.file) return res.status(400).json({ error: 'proof_required' });

    const proofName = saveProof(req.file.buffer, req.file.originalname);
    const idem = crypto.randomUUID();
    const fiat = starsAmount * config.payments.deposit.starsToFiatRate;

    const { rows } = await db.query(
      `INSERT INTO deposits (user_id, stars_amount, fiat_amount, currency, payment_reference, proof_url, idempotency_key)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id, stars_amount, fiat_amount, currency, status, created_at`,
      [req.user.id, starsAmount, fiat, config.payments.deposit.currency, reference, proofName, idem]
    );
    res.status(201).json({ deposit: rows[0] });
  } catch (e) { next(e); }
}

async function requestWithdrawal(req, res, next) {
  try {
    const { stars, method, details } = req.body;
    const amount = parseInt(stars, 10);
    if (!Number.isFinite(amount) || amount < config.payments.withdrawal.minWithdrawStars) {
      return res.status(400).json({ error: 'amount_too_low', min: config.payments.withdrawal.minWithdrawStars });
    }
    if (amount > config.payments.withdrawal.maxWithdrawStars) {
      return res.status(400).json({ error: 'amount_too_high', max: config.payments.withdrawal.maxWithdrawStars });
    }
    if (!config.payments.withdrawal.methods.includes(method)) {
      return res.status(400).json({ error: 'invalid_method', methods: config.payments.withdrawal.methods });
    }
    if (!details || typeof details !== 'object') return res.status(400).json({ error: 'details_required' });

    const { rows: wRows } = await db.query('SELECT available_stars FROM wallets WHERE user_id = $1', [req.user.id]);
    if (!wRows[0] || Number(wRows[0].available_stars) < amount) {
      return res.status(409).json({ error: 'insufficient_funds' });
    }

    const idem = crypto.randomUUID();
    const fiat = amount * config.payments.deposit.starsToFiatRate;

    await ledger.holdStars(req.user.id, amount, idem);

    const { rows } = await db.query(
      `INSERT INTO withdrawals (user_id, stars_amount, fiat_amount, currency, payout_method, payout_details, idempotency_key)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id, stars_amount, fiat_amount, currency, payout_method, status, created_at`,
      [req.user.id, amount, fiat, config.payments.deposit.currency, method, details, idem]
    );
    res.status(201).json({ withdrawal: rows[0] });
  } catch (e) { next(e); }
}

module.exports = { getWallet, submitDeposit, requestWithdrawal };
