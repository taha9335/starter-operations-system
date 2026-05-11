import React from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext.jsx'
import { LayoutDashboard, CreditCard, MonitorPlay, FolderOpen, MessageSquare, Shield, LogOut } from 'lucide-react'

const navItems = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/payments', icon: CreditCard, label: 'Payments' },
  { path: '/obs', icon: MonitorPlay, label: 'OBS Control' },
  { path: '/content', icon: FolderOpen, label: 'Content Library' },
  { path: '/quick-replies', icon: MessageSquare, label: 'Quick Replies' },
]

export default function Sidebar({ open, onClose }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, logout, isAdmin } = useAuth()

  const go = (path) => { navigate(path); onClose() }

  return (
    <>
      {open && <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.5)',zIndex:150}} onClick={onClose} />}
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="sidebar-header">
          <div className="sidebar-logo">S</div>
          <div>
            <div className="sidebar-title">Starter Ops</div>
            <div className="sidebar-subtitle">Operations System</div>
          </div>
        </div>
        <nav className="sidebar-nav">
          <div className="nav-section-label">Main</div>
          {navItems.map(item => (
            <button key={item.path} className={`nav-item ${location.pathname === item.path ? 'active' : ''}`} onClick={() => go(item.path)}>
              <item.icon /> {item.label}
            </button>
          ))}
          {isAdmin && (
            <>
              <div className="nav-section-label">Admin</div>
              <button className={`nav-item ${location.pathname === '/admin' ? 'active' : ''}`} onClick={() => go('/admin')}>
                <Shield /> Admin Panel
              </button>
            </>
          )}
        </nav>
        <div className="sidebar-footer">
          <div className="user-avatar">{user?.displayName?.[0] || 'U'}</div>
          <div className="user-info">
            <div className="user-name">{user?.displayName}</div>
            <div className="user-role">{user?.role}</div>
          </div>
          <button className="icon-btn" onClick={logout} title="Logout"><LogOut size={16} /></button>
        </div>
      </aside>
    </>
  )
}
