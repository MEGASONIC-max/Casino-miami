async function holdStars(userId, amount, idempotencyKey) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT * FROM wallets WHERE user_id = $1 FOR UPDATE',
      [userId]
    );
    if (rows.length === 0) throw Object.assign(new Error('wallet_missing'), { status: 409 });
    const w = rows[0];
    if (Number(w.available_stars) < amount) {
      throw Object.assign(new Error('insufficient_funds'), { status: 409 });
    }
    await client.query(
      'UPDATE wallets SET available_stars = available_stars - $1, held_stars = held_stars + $1, updated_at = now() WHERE user_id = $2',
      [amount, userId]
    );
    await client.query(
      'INSERT INTO ledger_entries (user_id, type, amount, reference, meta) VALUES ($1,$2,$3,$4,$5)',
      [userId, 'withdrawal', -amount, idempotencyKey, JSON.stringify({ stage: 'hold' })]
    );
    await client.query('COMMIT');
    return true;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally { client.release(); }
}

async function releaseHold(userId, amount, idempotencyKey) {
  // releases held back to available (admin rejected the withdrawal)
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    await client.query(
      'UPDATE wallets SET available_stars = available_stars + $1, held_stars = held_stars - $1, updated_at = now() WHERE user_id = $2',
      [amount, userId]
    );
    await client.query(
      'INSERT INTO ledger_entries (user_id, type, amount, reference, meta) VALUES ($1,$2,$3,$4,$5)',
      [userId, 'adjustment', amount, idempotencyKey + ':release', JSON.stringify({ stage: 'release' })]
    );
    await client.query('COMMIT');
    return true;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally { client.release(); }
}

async function settlePayout(userId, amount, idempotencyKey) {
  // permanently removes held stars after admin confirms real money was sent
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    await client.query(
      'UPDATE wallets SET held_stars = held_stars - $1, updated_at = now() WHERE user_id = $2',
      [amount, userId]
    );
    await client.query(
      'INSERT INTO ledger_entries (user_id, type, amount, reference, meta) VALUES ($1,$2,$3,$4,$5)',
      [userId, 'withdrawal', 0, idempotencyKey + ':settle', JSON.stringify({ stage: 'settled' })]
    );
    await client.query('COMMIT');
    return true;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally { client.release(); }
}

module.exports = { applyEntries, holdStars, releaseHold, settlePayout };
