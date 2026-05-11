# Starter Operations System

A cloud-based web dashboard for managing WhatsApp workflows, payment tracking, OBS remote control, content library, and team operations.

## Features

- 🔐 **Secure Login** — JWT auth with admin/worker roles
- 💬 **Chat Dashboard** — Kanban board with 8 workflow stages
- 💳 **Payment Tracking** — Confirm/reject payments with auto stage transitions
- 🎬 **OBS Control** — Remote scene switching via relay agent
- 📁 **Content Library** — Upload and organize media files
- ⚡ **Quick Replies** — Pre-written message templates
- 👥 **Admin Panel** — User management, stats, activity logs
- 🔔 **Real-time Notifications** — Payment alerts, enquiry alerts
- 📱 **Multi-WhatsApp** — Flexible account management (add unlimited)

## Quick Start

```bash
# Install dependencies
npm install

# Start development (frontend + backend)
npm run dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:3001
- Default login: `admin` / `admin123`

## OBS Relay Agent

Run on the machine with OBS Studio:

```bash
cd obs-agent
npm install
SERVER_URL=http://your-server:3001 npm start
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React + Vite |
| Styling | Vanilla CSS (dark glassmorphic theme) |
| Backend | Node.js + Express |
| Real-time | Socket.io |
| Database | SQLite (better-sqlite3) |
| Auth | JWT + bcrypt |
| OBS | obs-websocket-js v5 |

## Deployment

```bash
npm run build
NODE_ENV=production node server/index.cjs
```

## License

Private — All rights reserved.
