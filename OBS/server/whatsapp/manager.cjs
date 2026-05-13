const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode');
const path = require('path');

class WhatsAppManager {
  constructor(db, io) {
    this.db = db;
    this.io = io;
    this.clients = new Map(); // account_id -> client instance
  }

  async initialize() {
    console.log('📱 Initializing WhatsApp Manager...');
    const accounts = this.db.prepare('SELECT * FROM whatsapp_accounts WHERE is_active = 1').all();
    
    for (const account of accounts) {
      this.setupClient(account);
    }
  }

  setupClient(account) {
    console.log(`🔌 Setting up WhatsApp client for: ${account.name} (ID: ${account.id})`);
    
    const client = new Client({
      authStrategy: new LocalAuth({
        clientId: `account_${account.id}`,
        dataPath: path.join(__dirname, '..', '..', '.wwebjs_auth')
      }),
      puppeteer: {
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--disable-gpu'
        ]
      }
    });

    client.on('qr', async (qr) => {
      console.log(`📸 QR Code received for account ${account.id}`);
      try {
        const qrImage = await qrcode.toDataURL(qr);
        this.db.prepare('UPDATE whatsapp_accounts SET qr_code = ?, connection_status = ? WHERE id = ?')
          .run(qrImage, 'qr_ready', account.id);
        
        this.io.emit('whatsapp:qr', { accountId: account.id, qr: qrImage });
      } catch (err) {
        console.error('Error generating QR code:', err);
      }
    });

    client.on('ready', () => {
      console.log(`✅ WhatsApp account ${account.id} is ready!`);
      this.db.prepare('UPDATE whatsapp_accounts SET connection_status = ?, qr_code = NULL WHERE id = ?')
        .run('connected', account.id);
      
      this.io.emit('whatsapp:status', { accountId: account.id, status: 'connected' });
    });

    client.on('authenticated', () => {
      console.log(`🔓 WhatsApp account ${account.id} authenticated`);
      this.db.prepare('UPDATE whatsapp_accounts SET connection_status = ? WHERE id = ?')
        .run('connecting', account.id);
    });

    client.on('auth_failure', (msg) => {
      console.error(`❌ Auth failure for account ${account.id}:`, msg);
      this.db.prepare('UPDATE whatsapp_accounts SET connection_status = ? WHERE id = ?')
        .run('disconnected', account.id);
      this.io.emit('whatsapp:status', { accountId: account.id, status: 'disconnected', error: msg });
    });

    client.on('message', async (msg) => {
      // Ignore group messages for now
      if (msg.from.includes('@g.us')) return;

      const phone = msg.from.split('@')[0];
      const content = msg.body;

      console.log(`📩 New message from ${phone}: ${content.substring(0, 50)}...`);

      try {
        // Find or create conversation
        let conversation = this.db.prepare('SELECT id FROM conversations WHERE customer_phone = ? AND is_archived = 0')
          .get(phone);

        if (!conversation) {
          console.log(`🆕 Creating new enquiry for ${phone}`);
          const contact = await msg.getContact();
          const nickname = contact.pushname || contact.name || `User ${phone.substring(phone.length - 4)}`;
          
          const result = this.db.prepare(`
            INSERT INTO conversations (account_id, customer_nickname, customer_phone, stage)
            VALUES (?, ?, ?, 'new_enquiry')
          `).run(account.id, nickname, phone);
          
          conversation = { id: result.lastInsertRowid };
          
          // Notify dashboard of new enquiry
          this.io.emit('conversation:new', {
            id: conversation.id,
            account_id: account.id,
            customer_nickname: nickname,
            customer_phone: phone,
            stage: 'new_enquiry',
            created_at: new Date().toISOString()
          });

          // Create system notification
          this.db.prepare(`
            INSERT INTO notifications (type, title, message, link)
            VALUES (?, ?, ?, ?)
          `).run('enquiry', 'New Enquiry', `New message from ${nickname}`, `/dashboard`);
          this.io.emit('notification:new');
        }

        // Save message to history
        this.db.prepare(`
          INSERT INTO messages (conversation_id, sender_type, content, message_id)
          VALUES (?, 'customer', ?, ?)
        `).run(conversation.id, content, msg.id.id);

        // Emit message to UI
        this.io.emit('whatsapp:message', {
          conversationId: conversation.id,
          message: {
            id: Date.now(), // Local temporary ID
            sender_type: 'customer',
            content,
            timestamp: new Date().toISOString()
          }
        });

      } catch (err) {
        console.error('Error handling incoming message:', err);
      }
    });

    client.on('disconnected', (reason) => {
      console.log(`🔌 WhatsApp account ${account.id} disconnected:`, reason);
      this.db.prepare('UPDATE whatsapp_accounts SET connection_status = ?, qr_code = NULL WHERE id = ?')
        .run('disconnected', account.id);
      this.io.emit('whatsapp:status', { accountId: account.id, status: 'disconnected' });
    });

    client.initialize();
    this.clients.set(account.id, client);
  }

  async sendMessage(accountId, conversationId, content) {
    const client = this.clients.get(accountId);
    if (!client) throw new Error('WhatsApp client not initialized');

    const conversation = this.db.prepare('SELECT customer_phone FROM conversations WHERE id = ?').get(conversationId);
    if (!conversation || !conversation.customer_phone) throw new Error('Customer phone not found');

    const chatId = `${conversation.customer_phone}@c.us`;
    const msg = await client.sendMessage(chatId, content);

    // Save to history
    this.db.prepare(`
      INSERT INTO messages (conversation_id, sender_type, content, message_id)
      VALUES (?, 'staff', ?, ?)
    `).run(conversationId, content, msg.id.id);

    // Emit back to UI
    this.io.emit('whatsapp:message', {
      conversationId,
      message: {
        id: Date.now(),
        sender_type: 'staff',
        content,
        timestamp: new Date().toISOString()
      }
    });

    return msg;
  }

  async syncHistory(accountId, conversationId, limit = 20) {
    const client = this.clients.get(accountId);
    if (!client) return;

    const conversation = this.db.prepare('SELECT customer_phone FROM conversations WHERE id = ?').get(conversationId);
    if (!conversation || !conversation.customer_phone) return;

    try {
      const chatId = `${conversation.customer_phone}@c.us`;
      const chat = await client.getChatById(chatId);
      const messages = await chat.fetchMessages({ limit });

      for (const m of messages) {
        // Only save if not exists
        const exists = this.db.prepare('SELECT id FROM messages WHERE message_id = ?').get(m.id.id);
        if (!exists) {
          this.db.prepare(`
            INSERT INTO messages (conversation_id, sender_type, content, message_id, timestamp)
            VALUES (?, ?, ?, ?, ?)
          `).run(
            conversationId, 
            m.fromMe ? 'staff' : 'customer', 
            m.body, 
            m.id.id, 
            new Date(m.timestamp * 1000).toISOString()
          );
        }
      }
    } catch (err) {
      console.error('History sync error:', err);
    }
  }

  async restartClient(accountId) {
    const existing = this.clients.get(accountId);
    if (existing) {
      try { await existing.destroy(); } catch (e) {}
    }
    
    const account = this.db.prepare('SELECT * FROM whatsapp_accounts WHERE id = ?').get(accountId);
    if (account) {
      this.setupClient(account);
    }
  }
}

module.exports = WhatsAppManager;
