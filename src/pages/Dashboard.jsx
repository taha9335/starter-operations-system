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
    socket.on('conversation:created', handler)
    socket.on('conversation:updated', handler)
    socket.on('conversation:stage_changed', handler)
    return () => { socket.off('conversation:created', handler); socket.off('conversation:updated', handler); socket.off('conversation:stage_changed', handler) }
  }, [socket])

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
          <div className="modal" onClick={e => e.stopPropagation()} style={{maxWidth:620}}>
            <div className="modal-header">
              <h3 className="modal-title">{showDetail.customer_nickname}</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowDetail(null)}><X size={18} /></button>
            </div>
            <div className="modal-body">
              <div style={{display:'flex',gap:8,marginBottom:16,flexWrap:'wrap'}}>
                <span className="wa-badge" style={{background:(showDetail.account_color||'#25D366')+'22',color:showDetail.account_color}}>{showDetail.account_label}</span>
                <span className={`badge-stage stage-${showDetail.stage}`}>{STAGES.find(s=>s.key===showDetail.stage)?.label}</span>
              </div>
              {showDetail.notes && <div style={{fontSize:14,color:'var(--text-secondary)',marginBottom:20,lineHeight:1.6,whiteSpace:'pre-wrap'}}>{showDetail.notes}</div>}
              <div className="form-group" style={{marginBottom:16}}>
                <label className="form-label">Move to Stage</label>
                <select value={showDetail.stage} onChange={e => { moveStage(showDetail.id, e.target.value); setShowDetail({...showDetail, stage: e.target.value}) }}>
                  {STAGES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </div>
              <div style={{fontSize:12,color:'var(--text-muted)'}}>
                Created: {new Date(showDetail.created_at).toLocaleString()}<br/>
                Updated: {new Date(showDetail.updated_at).toLocaleString()}
                {showDetail.worker_name && <><br/>Assigned to: {showDetail.worker_name}</>}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowDetail(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
