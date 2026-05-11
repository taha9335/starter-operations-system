const express = require('express');
const { authenticateToken, requireAdmin } = require('../middleware/auth.cjs');

function createQuickReplyRoutes(db) {
  const router = express.Router();
  router.use(authenticateToken);

  router.get('/', (req, res) => {
    try {
      const replies = db.prepare('SELECT * FROM quick_replies ORDER BY category, sort_order').all();
      res.json(replies);
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.post('/', requireAdmin, (req, res) => {
    try {
      const { title, category, message_text } = req.body;
      if (!title || !message_text) return res.status(400).json({ error: 'Title and message required' });
      const maxOrder = db.prepare('SELECT MAX(sort_order) as max FROM quick_replies').get();
      const result = db.prepare('INSERT INTO quick_replies (title, category, message_text, sort_order) VALUES (?, ?, ?, ?)').run(title, category || 'General', message_text, (maxOrder.max || 0) + 1);
      res.status(201).json(db.prepare('SELECT * FROM quick_replies WHERE id = ?').get(result.lastInsertRowid));
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.put('/:id', requireAdmin, (req, res) => {
    try {
      const { title, category, message_text } = req.body;
      db.prepare('UPDATE quick_replies SET title = COALESCE(?, title), category = COALESCE(?, category), message_text = COALESCE(?, message_text) WHERE id = ?').run(title, category, message_text, req.params.id);
      res.json(db.prepare('SELECT * FROM quick_replies WHERE id = ?').get(req.params.id));
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.delete('/:id', requireAdmin, (req, res) => {
    try {
      db.prepare('DELETE FROM quick_replies WHERE id = ?').run(req.params.id);
      res.json({ success: true });
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  return router;
}
module.exports = createQuickReplyRoutes;
