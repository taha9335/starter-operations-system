const express = require('express');
const { authenticateToken } = require('../middleware/auth.cjs');

function createPaymentRoutes(db, io) {
  const router = express.Router();
  router.use(authenticateToken);

  router.get('/', (req, res) => {
    try {
      const { status } = req.query;
      let query = `SELECT p.*, c.customer_nickname, c.stage as conversation_stage, wa.label as account_label, wa.color as account_color, u.display_name as confirmed_by_name FROM payments p JOIN conversations c ON p.conversation_id = c.id LEFT JOIN whatsapp_accounts wa ON c.account_id = wa.id LEFT JOIN users u ON p.confirmed_by = u.id`;
      const params = [];
      if (status) { query += ' WHERE p.status = ?'; params.push(status); }
      query += ' ORDER BY p.created_at DESC';
      res.json(db.prepare(query).all(...params));
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.post('/', (req, res) => {
    try {
      const { conversation_id, amount, currency, notes } = req.body;
      if (!conversation_id) return res.status(400).json({ error: 'Conversation ID required' });
      const result = db.prepare(`INSERT INTO payments (conversation_id, amount, currency, notes) VALUES (?, ?, ?, ?)`).run(conversation_id, amount || null, currency || 'GBP', notes || '');
      const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(result.lastInsertRowid);
      io.emit('payment:created', payment);
      res.status(201).json(payment);
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.put('/:id/confirm', (req, res) => {
    try {
      const { id } = req.params;
      const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(id);
      if (!payment) return res.status(404).json({ error: 'Payment not found' });
      db.prepare(`UPDATE payments SET status = 'confirmed', confirmed_by = ?, confirmed_at = datetime('now') WHERE id = ?`).run(req.user.id, id);
      const convo = db.prepare('SELECT * FROM conversations WHERE id = ?').get(payment.conversation_id);
      if (convo) {
        db.prepare(`UPDATE conversations SET stage = ?, updated_at = datetime('now') WHERE id = ?`).run('verified', convo.id);
        db.prepare(`INSERT INTO conversation_history (conversation_id, action, old_value, new_value, user_id) VALUES (?, 'payment_confirmed', ?, 'verified', ?)`).run(convo.id, convo.stage, req.user.id);
        db.prepare(`INSERT INTO notifications (type, title, message, link) VALUES ('payment', 'Payment Confirmed', ?, ?)`).run('Payment confirmed for ' + convo.customer_nickname, '/dashboard?id=' + convo.id);
        io.emit('conversation:updated', { id: convo.id, stage: 'verified' });
        io.emit('notification:new', { type: 'payment', message: 'Payment confirmed for ' + convo.customer_nickname });
      }
      const updated = db.prepare(`SELECT p.*, c.customer_nickname, u.display_name as confirmed_by_name FROM payments p JOIN conversations c ON p.conversation_id = c.id LEFT JOIN users u ON p.confirmed_by = u.id WHERE p.id = ?`).get(id);
      res.json(updated);
    } catch (err) { console.error('Error confirming payment:', err); res.status(500).json({ error: 'Server error' }); }
  });

  router.put('/:id/reject', (req, res) => {
    try {
      db.prepare(`UPDATE payments SET status = 'failed', confirmed_by = ?, confirmed_at = datetime('now') WHERE id = ?`).run(req.user.id, req.params.id);
      const updated = db.prepare('SELECT * FROM payments WHERE id = ?').get(req.params.id);
      io.emit('payment:updated', updated);
      res.json(updated);
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  return router;
}

module.exports = createPaymentRoutes;
