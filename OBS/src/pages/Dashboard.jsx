import React, { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext.jsx'
import { useSocket } from '../contexts/SocketContext.jsx'
import { Plus, X, ChevronDown } from 'lucide-react'

const STAGES = [
  { key: 'new_enquiry', label: 'New Enquiry' },
  { key: 'interested', label: 'Interested' },
  { key: 'payment_pending', label: 'Payment Pending' },
  { key: 'verified', label: 'Verified' },
  { key: 'ready_for_call', label: 'Ready for Call' },
  { key: 'active_call', label: 'Active Call' },
  { key: 'finished', label: 'Finished' },
  { key: 'time_waster', label: 'Time Waster' },
]

export default function Dashboard() {
  const { apiFetch, isAdmin } = useAuth()
  const { socket } = useSocket()
  const [conversations, setConversations] = useState([])
  const [accounts, setAccounts] = useState([])
  const [filterAccount, setFilterAccount] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [showDetail, setShowDetail] = useState(null)
  const [messages, setMessages] = useState([])
  const [newMessage, setNewMessage] = useState('')
  const [form, setForm] = useState({ account_id: '', customer_nickname: '', notes: '' })

  const load = async () => {
    try {
      const [cRes, aRes] = await Promise.all([apiFetch('/conversations'), apiFetch('/whatsapp-accounts')])
      setConversations(await cRes.json())
      setAccounts(await aRes.json())
    } catch {}
  }

  useEffect(() => { load() }, [])
  useEffect(() => {
    if (!socket) return
    const handler = () => load()
    const msgHandler = (data) => {
      if (showDetail && data.conversationId === showDetail.id) {
        setMessages(prev => [...prev, data.message])
        // Auto scroll
        setTimeout(() => {
          const container = document.getElementById('chat-container')
          if (container) container.scrollTop = container.scrollHeight
        }, 100)
      }
    }
    
    socket.on('conversation:created', handler)
    socket.on('conversation:updated', handler)
    socket.on('conversation:stage_changed', handler)
    socket.on('whatsapp:message', msgHandler)
    
    return () => { 
      socket.off('conversation:created', handler)
      socket.off('conversation:updated', handler)
      socket.off('conversation:stage_changed', handler)
      socket.off('whatsapp:message', msgHandler)
    }
  }, [socket, showDetail])

  useEffect(() => {
    if (showDetail) {
      loadMessages(showDetail.id)
    }
  }, [showDetail])

  const loadMessages = async (id) => {
    try {
      const res = await apiFetch(`/whatsapp/messages/${id}`)
      setMessages(await res.json())
      setTimeout(() => {
        const container = document.getElementById('chat-container')
        if (container) container.scrollTop = container.scrollHeight
      }, 100)
    } catch {}
  }

  const createConvo = async (e) => {
    e.preventDefault()
    try {
      await apiFetch('/conversations', { method: 'POST', body: JSON.stringify(form) })
      setShowNew(false)
      setForm({ account_id: '', customer_nickname: '', notes: '' })
      load()
    } catch {}
  }

  const moveStage = async (id, stage) => {
    try {
      await apiFetch(`/conversations/${id}/stage`, { method: 'PUT', body: JSON.stringify({ stage }) })
      load()
    } catch {}
  }

  const sendMessage = async (e) => {
    e.preventDefault()
    if (!newMessage.trim()) return
    const content = newMessage
    setNewMessage('')
    
    try {
      await apiFetch('/whatsapp/send', { 
        method: 'POST', 
        body: JSON.stringify({ conversationId: showDetail.id, content }) 
      })
      // The message will appear via socket or we can optimistically add it
      setMessages(prev => [...prev, {
        id: Date.now(),
        sender_type: 'staff',
        content,
        timestamp: new Date().toISOString()
      }])
      setTimeout(() => {
        const container = document.getElementById('chat-container')
        if (container) container.scrollTop = container.scrollHeight
      }, 100)
    } catch {
      alert('Failed to send message. Make sure WhatsApp is connected.')
    }
  }

  const filtered = filterAccount ? conversations.filter(c => c.account_id == filterAccount) : conversations

  return (
    <div>
      <div className="dashboard-header">
        <div style={{flex:1}}>
          <h2 style={{fontSize:22,fontWeight:700,marginBottom:8}}>Chat Workflow</h2>
          <div className="dashboard-filters">
            <button className={`filter-chip ${!filterAccount ? 'active' : ''}`} onClick={() => setFilterAccount('')}>All</button>
            {accounts.map(a => (
              <button key={a.id} className={`filter-chip ${filterAccount == a.id ? 'active' : ''}`}
                onClick={() => setFilterAccount(a.id)} style={filterAccount == a.id ? {borderColor: a.color, color: a.color} : {}}>
                {a.label}
              </button>
            ))}
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => setShowNew(true)}><Plus size={16} /> New Chat</button>
      </div>

      <div className="kanban">
        {STAGES.map(stage => {
          const items = filtered.filter(c => c.stage === stage.key)
          return (
            <div className="kanban-column" key={stage.key}>
              <div className="kanban-header">
                <span className="kanban-header-title">{stage.label}</span>
                <span className="kanban-count">{items.length}</span>
              </div>
              <div className="kanban-cards">
                {items.map(c => (
                  <div key={c.id} className="convo-card" style={{borderLeftColor: c.account_color || '#25D366'}} onClick={() => setShowDetail(c)}>
                    <div className="convo-card-header">
                      <span className="convo-nickname">{c.customer_nickname}</span>
                      <span className="wa-badge" style={{background: (c.account_color || '#25D366') + '22', color: c.account_color}}>{c.account_label || 'WA'}</span>
                    </div>
                    {c.notes && <div style={{fontSize:12,color:'var(--text-secondary)',marginBottom:6,lineHeight:1.4}}>{c.notes.substring(0,60)}{c.notes.length > 60 ? '...' : ''}</div>}
                    <div className="convo-card-footer">
                      <span className={`badge-stage stage-${c.stage}`}>{stage.label}</span>
                      <span className="convo-time">{c.updated_at ? new Date(c.updated_at).toLocaleDateString() : ''}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      {/* New Conversation Modal */}
      {showNew && (
        <div className="modal-overlay" onClick={() => setShowNew(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">New Conversation</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowNew(false)}><X size={18} /></button>
            </div>
            <form onSubmit={createConvo}>
              <div className="modal-body" style={{display:'flex',flexDirection:'column',gap:16}}>
                <div className="form-group">
                  <label className="form-label">WhatsApp Account</label>
                  <select value={form.account_id} onChange={e => setForm({...form, account_id: e.target.value})} required>
                    <option value="">Select account</option>
                    {accounts.map(a => <option key={a.id} value={a.id}>{a.name} ({a.label})</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Customer Nickname</label>
                  <input value={form.customer_nickname} onChange={e => setForm({...form, customer_nickname: e.target.value})} placeholder="e.g. Customer 1" required />
                </div>
                <div className="form-group">
                  <label className="form-label">Notes</label>
                  <textarea value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} placeholder="Optional notes..." />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowNew(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Conversation Detail Modal */}
      {showDetail && (
        <div className="modal-overlay" onClick={() => setShowDetail(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{maxWidth:700, height: '80vh', display: 'flex', flexDirection: 'column'}}>
            <div className="modal-header">
              <h3 className="modal-title">{showDetail.customer_nickname} {showDetail.customer_phone ? `(${showDetail.customer_phone})` : ''}</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowDetail(null)}><X size={18} /></button>
            </div>
            <div className="modal-body" style={{flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0}}>
              {/* Top info bar */}
              <div style={{display:'flex',gap:8,padding: '12px 20px', background: 'rgba(255,255,255,0.05)', borderBottom: '1px solid rgba(255,255,255,0.1)'}}>
                <span className="wa-badge" style={{background:(showDetail.account_color||'#25D366')+'22',color:showDetail.account_color}}>{showDetail.account_label}</span>
                <span className={`badge-stage stage-${showDetail.stage}`}>{STAGES.find(s=>s.key===showDetail.stage)?.label}</span>
                <div style={{marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8}}>
                  <span style={{fontSize: 12, color: 'var(--text-muted)'}}>Stage:</span>
                  <select 
                    value={showDetail.stage} 
                    onChange={e => { moveStage(showDetail.id, e.target.value); setShowDetail({...showDetail, stage: e.target.value}) }}
                    style={{padding: '2px 8px', fontSize: 12, background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: 4, color: 'white'}}
                  >
                    {STAGES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                </div>
              </div>

              {/* Chat messages */}
              <div id="chat-container" style={{flex: 1, overflowY: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 12}}>
                {showDetail.notes && (
                  <div style={{alignSelf: 'center', background: 'rgba(255,255,255,0.05)', padding: '10px 15px', borderRadius: 8, fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10, maxWidth: '80%'}}>
                    <strong>Notes:</strong> {showDetail.notes}
                  </div>
                )}
                
                {messages.length === 0 ? (
                  <div style={{textAlign: 'center', color: 'var(--text-muted)', marginTop: 40, fontSize: 14}}>No messages yet</div>
                ) : (
                  messages.map(m => (
                    <div key={m.id} style={{
                      maxWidth: '80%',
                      padding: '10px 14px',
                      borderRadius: 12,
                      fontSize: 14,
                      lineHeight: 1.5,
                      alignSelf: m.sender_type === 'customer' ? 'flex-start' : 'flex-end',
                      background: m.sender_type === 'customer' ? 'rgba(255,255,255,0.1)' : 'var(--primary)',
                      color: 'white',
                      borderBottomLeftRadius: m.sender_type === 'customer' ? 2 : 12,
                      borderBottomRightRadius: m.sender_type === 'staff' ? 2 : 12,
                    }}>
                      <div style={{whiteSpace: 'pre-wrap'}}>{m.content}</div>
                      <div style={{fontSize: 10, opacity: 0.7, marginTop: 4, textAlign: 'right'}}>
                        {new Date(m.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Chat Input */}
              <form onSubmit={sendMessage} style={{padding: 20, borderTop: '1px solid rgba(255,255,255,0.1)', display: 'flex', gap: 10}}>
                <input 
                  value={newMessage} 
                  onChange={e => setNewMessage(e.target.value)}
                  placeholder="Type a message..." 
                  style={{flex: 1, padding: '10px 16px', borderRadius: 8, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'white'}}
                />
                <button type="submit" className="btn btn-primary" disabled={!newMessage.trim()}>Send</button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
