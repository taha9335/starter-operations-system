const express = require('express');
const { authenticateToken } = require('../middleware/auth.cjs');

function createNotificationRoutes(db) {
  const router = express.Router();
  router.use(authenticateToken);

  router.get('/', (req, res) => {
    try {
      const { unread_only } = req.query;
      let query = 'SELECT * FROM notifications WHERE (user_id = ? OR user_id IS NULL)';
      const params = [req.user.id];
      if (unread_only === '1') { query += ' AND is_read = 0'; }
      query += ' ORDER BY created_at DESC LIMIT 50';
      res.json(db.prepare(query).all(...params));
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.get('/count', (req, res) => {
    try {
      const result = db.prepare('SELECT COUNT(*) as count FROM notifications WHERE (user_id = ? OR user_id IS NULL) AND is_read = 0').get(req.user.id);
      res.json({ count: result.count });
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.put('/:id/read', (req, res) => {
    try {
      db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(req.params.id);
      res.json({ success: true });
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.put('/read-all', (req, res) => {
    try {
      db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? OR user_id IS NULL').run(req.user.id);
      res.json({ success: true });
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  return router;
}
module.exports = createNotificationRoutes;
