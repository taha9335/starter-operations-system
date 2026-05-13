const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
const { initializeDatabase } = require('./db/schema.cjs');

// Initialize database
const db = initializeDatabase();
console.log('✅ Database initialized');

const WhatsAppManager = require('./whatsapp/manager.cjs');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: ['http://localhost:5173', 'http://localhost:3000', 'https://bountiful-purpose-production.up.railway.app'],
    methods: ['GET', 'POST', 'PUT', 'DELETE']
  }
});

// Initialize WhatsApp Manager
const waManager = new WhatsAppManager(db, io);
waManager.initialize().catch(err => console.error('WhatsApp Init Error:', err));

// Shared OBS state
const obsState = {
  connected: false,
  currentScene: null,
  lastUpdate: null
};

// Middleware
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:3000', 'https://bountiful-purpose-production.up.railway.app'],
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve uploaded files
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// API Routes
app.use('/api/auth', require('./routes/auth.cjs')(db));
app.use('/api/conversations', require('./routes/conversations.cjs')(db, io));
app.use('/api/payments', require('./routes/payments.cjs')(db, io));
app.use('/api/quick-replies', require('./routes/quickReplies.cjs')(db));
app.use('/api/notifications', require('./routes/notifications.cjs')(db));
app.use('/api/content', require('./routes/content.cjs')(db));
app.use('/api/obs', require('./routes/obs.cjs')(db, io, obsState));
app.use('/api/admin', require('./routes/admin.cjs')(db, io));
app.use('/api/whatsapp', require('./routes/whatsapp.cjs')(db, io, waManager));

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    time: new Date().toISOString(),
    obsConnected: obsState.connected
  });
});

// WhatsApp accounts public endpoint (for login page account selector)
app.get('/api/whatsapp-accounts', (req, res) => {
  try {
    const accounts = db.prepare('SELECT id, name, label, color FROM whatsapp_accounts WHERE is_active = 1 ORDER BY created_at').all();
    res.json(accounts);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log(`🔌 Client connected: ${socket.id}`);

  // OBS Agent identification
  socket.on('obs:agent:identify', (data) => {
    console.log('🎬 OBS Agent connected:', data);
    socket.join('obs-agent');
    obsState.connected = true;
    obsState.lastUpdate = new Date().toISOString();
    io.emit('obs:status', { connected: true });
  });

  // OBS Agent reports scene change
  socket.on('obs:scene:changed', (data) => {
    obsState.currentScene = data.sceneName;
    obsState.lastUpdate = new Date().toISOString();
    io.emit('obs:scene:current', { sceneName: data.sceneName });
  });

  // OBS Agent reports command result
  socket.on('obs:command:result', (data) => {
    io.emit('obs:command:result', data);
  });

  // OBS Agent disconnected
  socket.on('disconnect', () => {
    if (socket.rooms.has('obs-agent')) {
      console.log('🎬 OBS Agent disconnected');
      obsState.connected = false;
      obsState.lastUpdate = new Date().toISOString();
      io.emit('obs:status', { connected: false });
    }
    console.log(`🔌 Client disconnected: ${socket.id}`);
  });
});

// Serve frontend in production
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '..', 'dist')));
  app.use((req, res) => {
    res.sendFile(path.join(__dirname, '..', 'dist', 'index.html'));
  });
}

const PORT = process.env.PORT || 3001;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`
  ╔═══════════════════════════════════════════════════╗
  ║     🚀 Starter Operations System — Server         ║
  ║     📡 API running on http://localhost:${PORT}        ║
  ║     💾 Database: SQLite (server/db/operations.db)  ║
  ║     🔑 Default login: admin / admin123             ║
  ╚═══════════════════════════════════════════════════╝
  `);
});

