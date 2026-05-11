const express = require('express');
const { authenticateToken } = require('../middleware/auth.cjs');

function createConversationRoutes(db, io) {
  const router = express.Router();
  router.use(authenticateToken);

  router.get('/', (req, res) => {
    try {
      const { stage, account_id, assigned_to, search, archived } = req.query;
      let query = `SELECT c.*, wa.name as account_name, wa.label as account_label, wa.color as account_color, u.display_name as worker_name FROM conversations c LEFT JOIN whatsapp_accounts wa ON c.account_id = wa.id LEFT JOIN users u ON c.assigned_worker_id = u.id WHERE 1=1`;
      const params = [];
      if (stage) { query += ' AND c.stage = ?'; params.push(stage); }
      if (account_id) { query += ' AND c.account_id = ?'; params.push(account_id); }
      if (assigned_to) { query += ' AND c.assigned_worker_id = ?'; params.push(assigned_to); }
      if (search) { query += ' AND (c.customer_nickname LIKE ? OR c.notes LIKE ?)'; params.push('%' + search + '%', '%' + search + '%'); }
      if (archived === '1') { query += ' AND c.is_archived = 1'; } else { query += ' AND c.is_archived = 0'; }
      query += ' ORDER BY c.updated_at DESC';
      res.json(db.prepare(query).all(...params));
    } catch (err) { console.error('Error:', err); res.status(500).json({ error: 'Server error' }); }
  });

  router.post('/', (req, res) => {
    try {
      const { account_id, customer_nickname, customer_phone, notes } = req.body;
      if (!account_id || !customer_nickname) return res.status(400).json({ error: 'Account and nickname required' });
      const result = db.prepare(`INSERT INTO conversations (account_id, customer_nickname, customer_phone, notes, assigned_worker_id) VALUES (?, ?, ?, ?, ?)`).run(account_id, customer_nickname, customer_phone || null, notes || '', req.user.id);
      db.prepare(`INSERT INTO conversation_history (conversation_id, action, new_value, user_id) VALUES (?, 'created', 'new_enquiry', ?)`).run(result.lastInsertRowid, req.user.id);
      db.prepare(`INSERT INTO notifications (type, title, message, link) VALUES ('enquiry', 'New Enquiry', ?, ?)`).run('New enquiry from ' + customer_nickname, '/dashboard?id=' + result.lastInsertRowid);
      io.emit('conversation:created', { id: result.lastInsertRowid });
      io.emit('notification:new', { type: 'enquiry', message: 'New enquiry from ' + customer_nickname });
      const conversation = db.prepare(`SELECT c.*, wa.name as account_name, wa.label as account_label, wa.color as account_color FROM conversations c LEFT JOIN whatsapp_accounts wa ON c.account_id = wa.id WHERE c.id = ?`).get(result.lastInsertRowid);
      res.status(201).json(conversation);
    } catch (err) { console.error('Error:', err); res.status(500).json({ error: 'Server error' }); }
  });

  router.put('/:id', (req, res) => {
    try {
      const { id } = req.params;
      const { customer_nickname, customer_phone, notes, assigned_worker_id, account_id } = req.body;
      const existing = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
      if (!existing) return res.status(404).json({ error: 'Not found' });
      db.prepare(`UPDATE conversations SET customer_nickname = COALESCE(?, customer_nickname), customer_phone = COALESCE(?, customer_phone), notes = COALESCE(?, notes), assigned_worker_id = COALESCE(?, assigned_worker_id), account_id = COALESCE(?, account_id), updated_at = datetime('now') WHERE id = ?`).run(customer_nickname, customer_phone, notes, assigned_worker_id, account_id, id);
      const updated = db.prepare(`SELECT c.*, wa.name as account_name, wa.label as account_label, wa.color as account_color, u.display_name as worker_name FROM conversations c LEFT JOIN whatsapp_accounts wa ON c.account_id = wa.id LEFT JOIN users u ON c.assigned_worker_id = u.id WHERE c.id = ?`).get(id);
      io.emit('conversation:updated', updated);
      res.json(updated);
    } catch (err) { console.error('Error:', err); res.status(500).json({ error: 'Server error' }); }
  });

  router.put('/:id/stage', (req, res) => {
    try {
      const { id } = req.params;
      const { stage } = req.body;
      const validStages = ['new_enquiry','interested','payment_pending','verified','ready_for_call','active_call','finished','time_waster'];
      if (!validStages.includes(stage)) return res.status(400).json({ error: 'Invalid stage' });
      const existing = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
      if (!existing) return res.status(404).json({ error: 'Not found' });
      const oldStage = existing.stage;
      db.prepare(`UPDATE conversations SET stage = ?, updated_at = datetime('now') WHERE id = ?`).run(stage, id);
      db.prepare(`INSERT INTO conversation_history (conversation_id, action, old_value, new_value, user_id) VALUES (?, 'stage_change', ?, ?, ?)`).run(id, oldStage, stage, req.user.id);
      const updated = db.prepare(`SELECT c.*, wa.name as account_name, wa.label as account_label, wa.color as account_color, u.display_name as worker_name FROM conversations c LEFT JOIN whatsapp_accounts wa ON c.account_id = wa.id LEFT JOIN users u ON c.assigned_worker_id = u.id WHERE c.id = ?`).get(id);
      io.emit('conversation:updated', updated);
      io.emit('conversation:stage_changed', { id, oldStage, newStage: stage });
      res.json(updated);
    } catch (err) { console.error('Error:', err); res.status(500).json({ error: 'Server error' }); }
  });

  router.delete('/:id', (req, res) => {
    try {
      db.prepare(`UPDATE conversations SET is_archived = 1, updated_at = datetime('now') WHERE id = ?`).run(req.params.id);
      io.emit('conversation:archived', { id: req.params.id });
      res.json({ success: true });
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.get('/:id/history', (req, res) => {
    try {
      const history = db.prepare(`SELECT ch.*, u.display_name as user_name FROM conversation_history ch LEFT JOIN users u ON ch.user_id = u.id WHERE ch.conversation_id = ? ORDER BY ch.timestamp DESC`).all(req.params.id);
      res.json(history);
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.get('/stats/overview', (req, res) => {
    try {
      const stages = db.prepare(`SELECT stage, COUNT(*) as count FROM conversations WHERE is_archived = 0 GROUP BY stage`).all();
      const total = db.prepare('SELECT COUNT(*) as count FROM conversations WHERE is_archived = 0').get();
      const today = db.prepare(`SELECT COUNT(*) as count FROM conversations WHERE date(created_at) = date('now') AND is_archived = 0`).get();
      res.json({ stages, total: total.count, today: today.count });
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  return router;
}

module.exports = createConversationRoutes;
