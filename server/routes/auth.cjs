const express = require('express');
const bcrypt = require('bcryptjs');
const { generateToken } = require('../middleware/auth.cjs');

function createAuthRoutes(db) {
  const router = express.Router();

  router.post('/login', (req, res) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) {
        return res.status(400).json({ error: 'Username and password required' });
      }

      const user = db.prepare('SELECT * FROM users WHERE username = ? AND is_active = 1').get(username);
      if (!user) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const validPassword = bcrypt.compareSync(password, user.password_hash);
      if (!validPassword) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      db.prepare(`UPDATE users SET last_login = datetime('now') WHERE id = ?`).run(user.id);

      const token = generateToken(user);
      res.json({
        token,
        user: { id: user.id, username: user.username, displayName: user.display_name, role: user.role }
      });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Server error' });
    }
  });

  router.get('/me', (req, res) => {
    try {
      const authHeader = req.headers['authorization'];
      const token = authHeader && authHeader.split(' ')[1];
      if (!token) return res.status(401).json({ error: 'No token' });

      const jwt = require('jsonwebtoken');
      const { JWT_SECRET } = require('../middleware/auth.cjs');
      const decoded = jwt.verify(token, JWT_SECRET);

      const user = db.prepare('SELECT id, username, display_name, role FROM users WHERE id = ? AND is_active = 1').get(decoded.id);
      if (!user) return res.status(404).json({ error: 'User not found' });

      res.json({ id: user.id, username: user.username, displayName: user.display_name, role: user.role });
    } catch (err) {
      res.status(403).json({ error: 'Invalid token' });
    }
  });

  return router;
}

module.exports = createAuthRoutes;
