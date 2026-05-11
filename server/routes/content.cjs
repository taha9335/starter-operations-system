const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { authenticateToken, requireAdmin } = require('../middleware/auth.cjs');

const UPLOADS_DIR = path.join(__dirname, '..', '..', 'uploads');
['videos', 'images', 'documents'].forEach(dir => {
  const dirPath = path.join(UPLOADS_DIR, dir);
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
});

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    let subdir = 'documents';
    if (file.mimetype.startsWith('video/')) subdir = 'videos';
    else if (file.mimetype.startsWith('image/')) subdir = 'images';
    cb(null, path.join(UPLOADS_DIR, subdir));
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, uuidv4() + ext);
  }
});

const upload = multer({ storage, limits: { fileSize: 100 * 1024 * 1024 } });

function createContentRoutes(db) {
  const router = express.Router();
  router.use(authenticateToken);

  router.get('/', (req, res) => {
    try {
      const { category, file_type } = req.query;
      let query = 'SELECT ci.*, u.display_name as uploaded_by_name FROM content_items ci LEFT JOIN users u ON ci.uploaded_by = u.id WHERE 1=1';
      const params = [];
      if (category) { query += ' AND ci.category = ?'; params.push(category); }
      if (file_type) { query += ' AND ci.file_type LIKE ?'; params.push(file_type + '%'); }
      query += ' ORDER BY ci.created_at DESC';
      res.json(db.prepare(query).all(...params));
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.get('/categories', (req, res) => {
    try {
      const categories = db.prepare('SELECT DISTINCT category FROM content_items ORDER BY category').all();
      res.json(categories.map(c => c.category));
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  router.post('/upload', requireAdmin, upload.single('file'), (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
      const { category } = req.body;
      let subdir = 'documents';
      if (req.file.mimetype.startsWith('video/')) subdir = 'videos';
      else if (req.file.mimetype.startsWith('image/')) subdir = 'images';
      const filePath = '/uploads/' + subdir + '/' + req.file.filename;
      const result = db.prepare('INSERT INTO content_items (filename, original_name, category, file_type, file_size, file_path, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
        req.file.filename, req.file.originalname, category || 'General', req.file.mimetype, req.file.size, filePath, req.user.id
      );
      res.status(201).json(db.prepare('SELECT * FROM content_items WHERE id = ?').get(result.lastInsertRowid));
    } catch (err) { console.error('Upload error:', err); res.status(500).json({ error: 'Server error' }); }
  });

  router.delete('/:id', requireAdmin, (req, res) => {
    try {
      const item = db.prepare('SELECT * FROM content_items WHERE id = ?').get(req.params.id);
      if (!item) return res.status(404).json({ error: 'Not found' });
      const fullPath = path.join(__dirname, '..', '..', item.file_path);
      if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      db.prepare('DELETE FROM content_items WHERE id = ?').run(req.params.id);
      res.json({ success: true });
    } catch (err) { res.status(500).json({ error: 'Server error' }); }
  });

  return router;
}
module.exports = createContentRoutes;
