const express = require('express');
const { authenticateToken, requireAdmin } = require('../middleware/auth.cjs');

function createOBSRoutes(db, io, obsState) {
  const router = express.Router();
  router.use(authenticateToken);

  router.get('/status', (req, res) => {
    res.json({ connected: obsState.connected, currentScene: obsState.currentScene, lastUpdate: obsState.lastUpdate });
  });

  router.get('/scenes', (req, res) => {
    try {
      res.json(db.prepare('SELECT * FROM obs_scenes WHERE is_active = 1 ORDER BY sort_order').all());
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.post('/scenes', requireAdmin, (req, res) => {
    try {
      const { scene_name, button_label, button_icon, button_color, scene_type } = req.body;
      if (!scene_name || !button_label) return res.status(400).json({ error: 'Scene name and label required' });
      const maxOrder = db.prepare('SELECT MAX(sort_order) as max FROM obs_scenes').get();
      const result = db.prepare('INSERT INTO obs_scenes (scene_name, button_label, button_icon, button_color, scene_type, sort_order) VALUES (?, ?, ?, ?, ?, ?)').run(scene_name, button_label, button_icon || 'play', button_color || '#00d4aa', scene_type || 'scene', (maxOrder.max || 0) + 1);
      io.emit('obs:scenes_updated');
      res.status(201).json(db.prepare('SELECT * FROM obs_scenes WHERE id = ?').get(result.lastInsertRowid));
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.put('/scenes/:id', requireAdmin, (req, res) => {
    try {
      const { scene_name, button_label, button_icon, button_color, scene_type, sort_order, is_active } = req.body;
      db.prepare('UPDATE obs_scenes SET scene_name = COALESCE(?, scene_name), button_label = COALESCE(?, button_label), button_icon = COALESCE(?, button_icon), button_color = COALESCE(?, button_color), scene_type = COALESCE(?, scene_type), sort_order = COALESCE(?, sort_order), is_active = COALESCE(?, is_active) WHERE id = ?').run(scene_name, button_label, button_icon, button_color, scene_type, sort_order, is_active, req.params.id);
      io.emit('obs:scenes_updated');
      res.json(db.prepare('SELECT * FROM obs_scenes WHERE id = ?').get(req.params.id));
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.delete('/scenes/:id', requireAdmin, (req, res) => {
    try {
      db.prepare('DELETE FROM obs_scenes WHERE id = ?').run(req.params.id);
      io.emit('obs:scenes_updated');
      res.json({ success: true });
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.post('/command', (req, res) => {
    try {
      const { command, sceneName, params } = req.body;
      if (!obsState.connected) return res.status(503).json({ error: 'OBS is not connected' });
      db.prepare('INSERT INTO obs_log (command, scene_name, triggered_by) VALUES (?, ?, ?)').run(command, sceneName || null, req.user.id);
      io.to('obs-agent').emit('obs:command', { command, sceneName, params });
      io.emit('obs:command_sent', { command, sceneName, triggeredBy: req.user.displayName, timestamp: new Date().toISOString() });
      res.json({ success: true, message: 'Command sent to OBS' });
    } catch (err) { console.error('OBS command error:', err); res.status(500).json({ error: 'Server error' }); }
  });

  router.get('/log', (req, res) => {
    try {
      res.json(db.prepare('SELECT ol.*, u.display_name as triggered_by_name FROM obs_log ol LEFT JOIN users u ON ol.triggered_by = u.id ORDER BY ol.timestamp DESC LIMIT 50').all());
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  return router;
}
module.exports = createOBSRoutes;
