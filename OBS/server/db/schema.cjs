const Database = require('better-sqlite3');
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, 'operations.db');

function initializeDatabase() {
  const db = new Database(DB_PATH);

  // Enable WAL mode for better concurrent read performance
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // Users table
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'worker' CHECK(role IN ('admin', 'worker')),
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // WhatsApp accounts (flexible - can add/remove)
  db.exec(`
    CREATE TABLE IF NOT EXISTS whatsapp_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      label TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#25D366',
      is_active INTEGER NOT NULL DEFAULT 1,
      connection_status TEXT NOT NULL DEFAULT 'disconnected', -- 'disconnected', 'qr_ready', 'connecting', 'connected'
      qr_code TEXT,
      session_data TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // WhatsApp Messages (Chat History)
  db.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL,
      sender_type TEXT NOT NULL CHECK(sender_type IN ('customer', 'staff', 'system')),
      content TEXT NOT NULL,
      message_id TEXT, -- WhatsApp message ID
      timestamp TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
    )
  `);

  // Conversations
  db.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL,
      customer_nickname TEXT,
      customer_phone TEXT,
      stage TEXT NOT NULL DEFAULT 'new_enquiry' CHECK(stage IN (
        'new_enquiry', 'interested', 'payment_pending', 'verified',
        'ready_for_call', 'active_call', 'finished', 'time_waster'
      )),
      assigned_worker_id INTEGER,
      notes TEXT DEFAULT '',
      is_archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (account_id) REFERENCES whatsapp_accounts(id),
      FOREIGN KEY (assigned_worker_id) REFERENCES users(id)
    )
  `);

  // Conversation history / audit log
  db.exec(`
    CREATE TABLE IF NOT EXISTS conversation_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      old_value TEXT,
      new_value TEXT,
      user_id INTEGER,
      timestamp TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (conversation_id) REFERENCES conversations(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // Quick replies
  db.exec(`
    CREATE TABLE IF NOT EXISTS quick_replies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      message_text TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // Payments
  db.exec(`
    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL,
      amount REAL,
      currency TEXT DEFAULT 'GBP',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'confirmed', 'failed', 'refunded')),
      confirmed_by INTEGER,
      confirmed_at TEXT,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (conversation_id) REFERENCES conversations(id),
      FOREIGN KEY (confirmed_by) REFERENCES users(id)
    )
  `);

  // Notifications
  db.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      type TEXT NOT NULL CHECK(type IN ('enquiry', 'payment', 'stuck', 'system', 'obs')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      link TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // Content library
  db.exec(`
    CREATE TABLE IF NOT EXISTS content_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      original_name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      file_type TEXT NOT NULL,
      file_size INTEGER,
      file_path TEXT NOT NULL,
      uploaded_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (uploaded_by) REFERENCES users(id)
    )
  `);

  // OBS scenes (dynamic - can add/edit/remove)
  db.exec(`
    CREATE TABLE IF NOT EXISTS obs_scenes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scene_name TEXT NOT NULL,
      button_label TEXT NOT NULL,
      button_icon TEXT DEFAULT 'play',
      button_color TEXT DEFAULT '#00d4aa',
      scene_type TEXT NOT NULL DEFAULT 'scene' CHECK(scene_type IN ('scene', 'media', 'action')),
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // OBS command log
  db.exec(`
    CREATE TABLE IF NOT EXISTS obs_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      command TEXT NOT NULL,
      scene_name TEXT,
      triggered_by INTEGER,
      status TEXT NOT NULL DEFAULT 'sent',
      timestamp TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (triggered_by) REFERENCES users(id)
    )
  `);

  // Seed default admin user if no users exist
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get();
  if (userCount.count === 0) {
    const hash = bcrypt.hashSync('admin123', 10);
    db.prepare(`
      INSERT INTO users (username, password_hash, display_name, role)
      VALUES (?, ?, ?, ?)
    `).run('admin', hash, 'Administrator', 'admin');

    // Seed default WhatsApp accounts
    db.prepare(`INSERT INTO whatsapp_accounts (name, label, color) VALUES (?, ?, ?)`).run('WhatsApp Business 1', 'WA1', '#25D366');
    db.prepare(`INSERT INTO whatsapp_accounts (name, label, color) VALUES (?, ?, ?)`).run('WhatsApp Business 2', 'WA2', '#7c3aed');

    // Seed default quick replies
    const quickReplies = [
      { title: 'Welcome Message', category: 'Greeting', message: 'Hello! Welcome to our service. How can I help you today?' },
      { title: 'Pricing Info', category: 'FAQ', message: 'Our pricing starts from £XX. Would you like more details about our packages?' },
      { title: 'Availability Check', category: 'FAQ', message: 'Let me check our availability for you. What date and time works best?' },
      { title: 'Payment Instructions', category: 'Payment', message: 'To proceed, please send your payment to the following details:\n\nOnce paid, please send confirmation and we will verify it shortly.' },
      { title: 'Payment Received', category: 'Payment', message: 'Thank you! Your payment has been received and verified. We are now preparing everything for your session.' },
      { title: 'Call Ready', category: 'Operations', message: 'Everything is set! We are ready to start your session. Please join the call when you are ready.' },
      { title: 'Follow Up', category: 'General', message: 'Hi! Just following up on our conversation. Are you still interested in our service?' },
      { title: 'Not Available', category: 'General', message: 'Unfortunately that slot is not available. Would you like to try a different time?' },
    ];

    const insertReply = db.prepare('INSERT INTO quick_replies (title, category, message_text, sort_order) VALUES (?, ?, ?, ?)');
    quickReplies.forEach((r, i) => insertReply.run(r.title, r.category, r.message, i));

    // Seed default OBS scenes
    const scenes = [
      { name: 'Verify Scene', label: '🔍 Start Verify', icon: 'search', color: '#6366f1', type: 'scene' },
      { name: 'Video 3min', label: '▶️ 3 Min Video', icon: 'play', color: '#00d4aa', type: 'media' },
      { name: 'Video 5min', label: '▶️ 5 Min Video', icon: 'play', color: '#22c55e', type: 'media' },
      { name: 'Call Layout', label: '📞 Call Layout', icon: 'phone', color: '#3b82f6', type: 'scene' },
      { name: 'Standby', label: '⏸️ Standby', icon: 'pause', color: '#f59e0b', type: 'scene' },
    ];

    const insertScene = db.prepare('INSERT INTO obs_scenes (scene_name, button_label, button_icon, button_color, scene_type, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
    scenes.forEach((s, i) => insertScene.run(s.name, s.label, s.icon, s.color, s.type, i));

    // Seed sample conversations for demo
    const sampleConversations = [
      { account: 1, nickname: 'Customer 1', stage: 'new_enquiry' },
      { account: 1, nickname: 'Customer 2', stage: 'interested' },
      { account: 2, nickname: 'Customer 3', stage: 'payment_pending' },
      { account: 1, nickname: 'Customer 4', stage: 'verified' },
      { account: 2, nickname: 'Customer 5', stage: 'ready_for_call' },
    ];

    const insertConvo = db.prepare('INSERT INTO conversations (account_id, customer_nickname, stage, assigned_worker_id) VALUES (?, ?, ?, ?)');
    sampleConversations.forEach(c => insertConvo.run(c.account, c.nickname, c.stage, 1));
  }

  return db;
}

module.exports = { initializeDatabase, DB_PATH };

