const db = require('../models/db');
const ledger = require('../services/ledgerService');

async function listUsers(_req, res, next) {
  try {
    const { rows } = await db.query(
      'SELECT id, email, username, role, suspended, created_at FROM users ORDER BY created_at DESC LIMIT 200'
    );
    res.json({ users: rows });
  } catch (e) { next(e); }
}

async function suspendUser(req, res, next) {
  try {
    await db.query('UPDATE users SET suspended = $1 WHERE id = $2', [req.body.suspend, req.params.id]);
    await db.query('INSERT INTO audit_log (actor_id, action, target) VALUES ($1,$2,$3)',
      [req.user.id, req.body.suspend ? 'suspend_user' : 'reactivate_user', req.params.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
}

async function listDeposits(req, res, next) {
  try {
    const status = req.query.status || 'pending';
    const { rows } = await db.query(
      `SELECT d.*, u.email, u.username
       FROM deposits d JOIN users u ON u.id = d.user_id
       WHERE d.status = $1 ORDER BY d.created_at ASC LIMIT 100`,
      [status]
    );
    res.json({ deposits: rows });
  } catch (e) { next(e); }
}

async function approveDeposit(req, res, next) {
  try {
    const client = await db.getClient();
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT * FROM deposits WHERE id = $1 AND status = $2 FOR UPDATE',
      [req.params.id, 'pending']
    );
    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'not_pending' });
    }
    const d = rows[0];
    await client.query(
      `UPDATE deposits SET status='approved', reviewed_by=$1, reviewed_at=now() WHERE id=$2`,
      [req.user.id, d.id]
    );
    await client.query('COMMIT');
    client.release();

    await ledger.applyEntries(
      [{ user_id: d.user_id, type: 'deposit', amount: Number(d.stars_amount) }],
      'deposit:' + d.id,
      { deposit_id: d.id }
    );
    await db.query('INSERT INTO audit_log (actor_id, action, target) VALUES ($1,$2,$3)',
      [req.user.id, 'approve_deposit', d.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
}

async function rejectDeposit(req, res, next) {
  try {
    const reason = (req.body.reason || 'rejected').slice(0, 500);
    const { rows } = await db.query(
      `UPDATE deposits SET status='rejected', rejection_reason=$1, reviewed_by=$2, reviewed_at=now()
       WHERE id=$3 AND status='pending' RETURNING id`,
      [reason, req.user.id, req.params.id]
    );
    if (rows.length === 0) return res.status(409).json({ error: 'not_pending' });
    await db.query('INSERT INTO audit_log (actor_id, action, target) VALUES ($1,$2,$3)',
      [req.user.id, 'reject_deposit', req.params.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
}

async function listWithdrawals(req, res, next) {
  try {
    const status = req.query.status || 'pending';
    const { rows } = await db.query(
      `SELECT w.*, u.email, u.username
       FROM withdrawals w JOIN users u ON u.id = w.user_id
       WHERE w.status = $1 ORDER BY w.created_at ASC LIMIT 100`,
      [status]
    );
    res.json({ withdrawals: rows });
  } catch (e) { next(e); }
}

async function startWithdrawal(req, res, next) {
  try {
    const { rows } = await db.query(
      `UPDATE withdrawals SET status='processing', processed_by=$1, processed_at=now()
       WHERE id=$2 AND status='pending' RETURNING id`,
      [req.user.id, req.params.id]
    );
    if (rows.length === 0) return res.status(409).json({ error: 'not_pending' });
    await db.query('INSERT INTO audit_log (actor_id, action, target) VALUES ($1,$2,$3)',
      [req.user.id, 'start_withdrawal', req.params.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
}

async function completeWithdrawal(req, res, next) {
  try {
    const client = await db.getClient();
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT * FROM withdrawals WHERE id=$1 AND status='processing' FOR UPDATE`,
      [req.params.id]
    );
    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'not_processing' });
    }
    const w = rows[0];
    await client.query(
      `UPDATE withdrawals SET status='completed', processed_by=$1, processed_at=now(), admin_notes=$2
       WHERE id=$3`,
      [req.user.id, req.body.notes || null, w.id]
    );
    await client.query('COMMIT');
    client.release();

    await ledger.settlePayout(w.user_id, Number(w.stars_amount), 'withdraw:' + w.id);
    await db.query('INSERT INTO audit_log (actor_id, action, target) VALUES ($1,$2,$3)',
      [req.user.id, 'complete_withdrawal', w.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
}

async function rejectWithdrawal(req, res, next) {
  try {
    const client = await db.getClient();
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT * FROM withdrawals WHERE id=$1 AND status IN ('pending','processing') FOR UPDATE`,
      [req.params.id]
    );
    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'not_cancellable' });
    }
    const w = rows[0];
    await client.query(
      `UPDATE withdrawals SET status='rejected', processed_by=$1, processed_at=now(), admin_notes=$2
       WHERE id=$3`,
      [req.user.id, (req.body.reason || 'rejected').slice(0, 500), w.id]
    );
    await client.query('COMMIT');
    client.release();

    await ledger.releaseHold(w.user_id, Number(w.stars_amount), 'withdraw:' + w.id);
    await db.query('INSERT INTO audit_log (actor_id, action, target) VALUES ($1,$2,$3)',
      [req.user.id, 'reject_withdrawal', w.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
}

module.exports = {
  listUsers, suspendUser,
  listDeposits, approveDeposit, rejectDeposit,
  listWithdrawals, startWithdrawal, completeWithdrawal, rejectWithdrawal
};
