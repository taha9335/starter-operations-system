const express = require('express');
const bcrypt = require('bcryptjs');
const { authenticateToken, requireAdmin } = require('../middleware/auth.cjs');

function createAdminRoutes(db, io) {
  const router = express.Router();
  router.use(authenticateToken);
  router.use(requireAdmin);

  router.get('/users', (req, res) => {
    try {
      res.json(db.prepare('SELECT id, username, display_name, role, is_active, last_login, created_at FROM users ORDER BY created_at').all());
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.post('/users', (req, res) => {
    try {
      const { username, password, display_name, role } = req.body;
      if (!username || !password || !display_name) return res.status(400).json({ error: 'Username, password, and display name required' });
      const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
      if (exists) return res.status(409).json({ error: 'Username already exists' });
      const hash = bcrypt.hashSync(password, 10);
      const result = db.prepare('INSERT INTO users (username, password_hash, display_name, role) VALUES (?, ?, ?, ?)').run(username, hash, display_name, role || 'worker');
      res.status(201).json(db.prepare('SELECT id, username, display_name, role, is_active, created_at FROM users WHERE id = ?').get(result.lastInsertRowid));
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.put('/users/:id', (req, res) => {
    try {
      const { display_name, role, is_active, password } = req.body;
      if (password) {
        const hash = bcrypt.hashSync(password, 10);
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.params.id);
      }
      db.prepare('UPDATE users SET display_name = COALESCE(?, display_name), role = COALESCE(?, role), is_active = COALESCE(?, is_active) WHERE id = ?').run(display_name, role, is_active, req.params.id);
      res.json(db.prepare('SELECT id, username, display_name, role, is_active, last_login, created_at FROM users WHERE id = ?').get(req.params.id));
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.delete('/users/:id', (req, res) => {
    try {
      if (parseInt(req.params.id) === req.user.id) return res.status(400).json({ error: 'Cannot deactivate your own account' });
      db.prepare('UPDATE users SET is_active = 0 WHERE id = ?').run(req.params.id);
      res.json({ success: true });
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.get('/whatsapp-accounts', (req, res) => {
    try { res.json(db.prepare('SELECT * FROM whatsapp_accounts ORDER BY created_at').all()); }
    catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.post('/whatsapp-accounts', (req, res) => {
    try {
      const { name, label, color } = req.body;
      if (!name || !label) return res.status(400).json({ error: 'Name and label required' });
      const result = db.prepare('INSERT INTO whatsapp_accounts (name, label, color) VALUES (?, ?, ?)').run(name, label, color || '#25D366');
      res.status(201).json(db.prepare('SELECT * FROM whatsapp_accounts WHERE id = ?').get(result.lastInsertRowid));
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.put('/whatsapp-accounts/:id', (req, res) => {
    try {
      const { name, label, color, is_active } = req.body;
      db.prepare('UPDATE whatsapp_accounts SET name = COALESCE(?, name), label = COALESCE(?, label), color = COALESCE(?, color), is_active = COALESCE(?, is_active) WHERE id = ?').run(name, label, color, is_active, req.params.id);
      res.json(db.prepare('SELECT * FROM whatsapp_accounts WHERE id = ?').get(req.params.id));
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.delete('/whatsapp-accounts/:id', (req, res) => {
    try {
      db.prepare('UPDATE whatsapp_accounts SET is_active = 0 WHERE id = ?').run(req.params.id);
      res.json({ success: true });
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.get('/stats', (req, res) => {
    try {
      const totalConversations = db.prepare('SELECT COUNT(*) as count FROM conversations WHERE is_archived = 0').get().count;
      const totalPayments = db.prepare("SELECT COUNT(*) as count FROM payments WHERE status = 'confirmed'").get().count;
      const pendingPayments = db.prepare("SELECT COUNT(*) as count FROM payments WHERE status = 'pending'").get().count;
      const totalUsers = db.prepare('SELECT COUNT(*) as count FROM users WHERE is_active = 1').get().count;
      const stageBreakdown = db.prepare('SELECT stage, COUNT(*) as count FROM conversations WHERE is_archived = 0 GROUP BY stage').all();
      const accountBreakdown = db.prepare('SELECT wa.label, wa.color, COUNT(c.id) as count FROM whatsapp_accounts wa LEFT JOIN conversations c ON c.account_id = wa.id AND c.is_archived = 0 WHERE wa.is_active = 1 GROUP BY wa.id').all();
      res.json({ totalConversations, totalPayments, pendingPayments, totalUsers, stageBreakdown, accountBreakdown });
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.get('/activity-log', (req, res) => {
    try {
      res.json(db.prepare('SELECT ch.*, c.customer_nickname, u.display_name as user_name FROM conversation_history ch JOIN conversations c ON ch.conversation_id = c.id LEFT JOIN users u ON ch.user_id = u.id ORDER BY ch.timestamp DESC LIMIT 100').all());
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  return router;
}
module.exports = createAdminRoutes;
