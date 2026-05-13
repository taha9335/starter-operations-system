import React, { useState, useEffect, useRef } from 'react'
import { useAuth } from '../contexts/AuthContext.jsx'
import { useSocket } from '../contexts/SocketContext.jsx'
import { Search, Bell, Menu, MonitorPlay } from 'lucide-react'

export default function TopBar({ onMenuClick }) {
  const { apiFetch } = useAuth()
  const { obsStatus, notifications, setNotifications } = useSocket()
  const [showNotifs, setShowNotifs] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const ref = useRef()

  useEffect(() => {
    apiFetch('/notifications/count').then(r => r.json()).then(d => setUnreadCount(d.count)).catch(() => {})
  }, [])

  useEffect(() => {
    setUnreadCount(prev => prev + 1)
  }, [notifications.length])

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setShowNotifs(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const loadNotifs = async () => {
    setShowNotifs(!showNotifs)
    if (!showNotifs) {
      try {
        const res = await apiFetch('/notifications')
        const data = await res.json()
        setNotifications(data)
        setUnreadCount(0)
        await apiFetch('/notifications/read-all', { method: 'PUT' })
      } catch {}
    }
  }

  return (
    <div className="topbar">
      <button className="icon-btn" onClick={onMenuClick} style={{display:'none'}} id="menu-toggle"><Menu size={18} /></button>
      <h1 className="topbar-title">Dashboard</h1>
      <div style={{display:'flex',alignItems:'center',gap:8,marginRight:8}}>
        <div className={`status-dot ${obsStatus.connected ? 'online' : 'offline'}`} />
        <span style={{fontSize:12,color: obsStatus.connected ? 'var(--success)' : 'var(--text-muted)'}}>
          <MonitorPlay size={14} style={{verticalAlign:'middle',marginRight:4}} />
          OBS {obsStatus.connected ? 'Connected' : 'Offline'}
        </span>
      </div>
      <div className="topbar-actions" ref={ref} style={{position:'relative'}}>
        <button className="icon-btn" onClick={loadNotifs}>
          <Bell size={18} />
          {unreadCount > 0 && <span className="badge">{unreadCount > 9 ? '9+' : unreadCount}</span>}
        </button>
        {showNotifs && (
          <div className="notif-dropdown">
            <div className="notif-header">
              <span style={{fontWeight:700,fontSize:14}}>Notifications</span>
            </div>
            {notifications.length === 0 ? (
              <div style={{padding:24,textAlign:'center',color:'var(--text-muted)',fontSize:13}}>No notifications</div>
            ) : notifications.slice(0, 20).map((n, i) => (
              <div key={n.id || i} className={`notif-item ${n.is_read ? '' : 'unread'}`}>
                <div className="notif-title">{n.title || n.type}</div>
                <div className="notif-message">{n.message}</div>
                <div className="notif-time">{n.created_at ? new Date(n.created_at).toLocaleString() : ''}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
