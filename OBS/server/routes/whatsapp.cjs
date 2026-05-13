const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth.cjs');

module.exports = (db, io, waManager) => {
  // Get all accounts with connection status
  router.get('/accounts', authenticateToken, (req, res) => {
    try {
      const accounts = db.prepare('SELECT id, name, label, color, connection_status, qr_code FROM whatsapp_accounts WHERE is_active = 1').all();
      res.json(accounts);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Restart/Reconnect an account
  router.post('/accounts/:id/reconnect', authenticateToken, async (req, res) => {
    try {
      await waManager.restartClient(parseInt(req.params.id));
      res.json({ success: true, message: 'Restarting WhatsApp client...' });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Get message history for a conversation
  router.get('/messages/:conversationId', authenticateToken, async (req, res) => {
    try {
      const convoId = req.params.conversationId;
      const convo = db.prepare('SELECT account_id FROM conversations WHERE id = ?').get(convoId);
      
      if (convo) {
        // Sync recent history from WhatsApp first
        await waManager.syncHistory(convo.account_id, convoId);
      }

      const messages = db.prepare(`
        SELECT * FROM messages 
        WHERE conversation_id = ? 
        ORDER BY timestamp ASC
      `).all(convoId);
      res.json(messages);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Send a WhatsApp message
  router.post('/send', authenticateToken, async (req, res) => {
    const { conversationId, content } = req.body;
    
    try {
      // Find account associated with conversation
      const convo = db.prepare('SELECT account_id FROM conversations WHERE id = ?').get(conversationId);
      if (!convo) return res.status(404).json({ error: 'Conversation not found' });

      await waManager.sendMessage(convo.account_id, conversationId, content);
      
      res.json({ success: true });
    } catch (err) {
      console.error('Send message error:', err);
      res.status(500).json({ error: err.message });
    }
  });

  return router;
};
