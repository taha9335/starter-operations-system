import React, { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext.jsx'
import { CheckCircle, XCircle, Plus, X } from 'lucide-react'

export default function Payments() {
  const { apiFetch } = useAuth()
  const [payments, setPayments] = useState([])
  const [conversations, setConversations] = useState([])
  const [filter, setFilter] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [form, setForm] = useState({ conversation_id: '', amount: '', notes: '' })

  const load = async () => {
    try {
      const [pRes, cRes] = await Promise.all([apiFetch('/payments'), apiFetch('/conversations')])
      setPayments(await pRes.json())
      setConversations(await cRes.json())
    } catch {}
  }
  useEffect(() => { load() }, [])

  const confirm = async (id) => {
    await apiFetch(`/payments/${id}/confirm`, { method: 'PUT' })
    load()
  }
  const reject = async (id) => {
    await apiFetch(`/payments/${id}/reject`, { method: 'PUT' })
    load()
  }
  const create = async (e) => {
    e.preventDefault()
    await apiFetch('/payments', { method: 'POST', body: JSON.stringify(form) })
    setShowNew(false)
    setForm({ conversation_id: '', amount: '', notes: '' })
    load()
  }

  const filtered = filter ? payments.filter(p => p.status === filter) : payments
  const pendingConvos = conversations.filter(c => ['payment_pending','interested','new_enquiry'].includes(c.stage))

  return (
    <div>
      <div className="dashboard-header">
        <div style={{flex:1}}>
          <h2 style={{fontSize:22,fontWeight:700,marginBottom:8}}>Payment Tracking</h2>
          <div className="dashboard-filters">
            <button className={`filter-chip ${!filter?'active':''}`} onClick={() => setFilter('')}>All</button>
            <button className={`filter-chip ${filter==='pending'?'active':''}`} onClick={() => setFilter('pending')}>Pending</button>
            <button className={`filter-chip ${filter==='confirmed'?'active':''}`} onClick={() => setFilter('confirmed')}>Confirmed</button>
            <button className={`filter-chip ${filter==='failed'?'active':''}`} onClick={() => setFilter('failed')}>Failed</button>
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => setShowNew(true)}><Plus size={16}/> New Payment</button>
      </div>

      <div style={{display:'flex',flexDirection:'column',gap:10}}>
        {filtered.length === 0 && <div style={{textAlign:'center',padding:40,color:'var(--text-muted)'}}>No payments found</div>}
        {filtered.map(p => (
          <div key={p.id} className="payment-card">
            <div className="payment-info">
              <div className="payment-customer">{p.customer_nickname || `Conversation #${p.conversation_id}`}</div>
              <div style={{fontSize:12,color:'var(--text-muted)',marginTop:2}}>
                {new Date(p.created_at).toLocaleString()}
                {p.confirmed_by_name && <span> · Confirmed by {p.confirmed_by_name}</span>}
              </div>
            </div>
            {p.amount && <div className="payment-amount">£{p.amount}</div>}
            <span className={`badge-stage stage-${p.status === 'confirmed' ? 'verified' : p.status === 'pending' ? 'payment_pending' : 'time_waster'}`}>
              {p.status}
            </span>
            {p.status === 'pending' && (
              <div className="payment-actions">
                <button className="btn btn-primary btn-sm" onClick={() => confirm(p.id)}><CheckCircle size={14}/> Confirm</button>
                <button className="btn btn-danger btn-sm" onClick={() => reject(p.id)}><XCircle size={14}/> Reject</button>
              </div>
            )}
          </div>
        ))}
      </div>

      {showNew && (
        <div className="modal-overlay" onClick={() => setShowNew(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">New Payment</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowNew(false)}><X size={18}/></button>
            </div>
            <form onSubmit={create}>
              <div className="modal-body" style={{display:'flex',flexDirection:'column',gap:16}}>
                <div className="form-group">
                  <label className="form-label">Conversation</label>
                  <select value={form.conversation_id} onChange={e => setForm({...form, conversation_id: e.target.value})} required>
                    <option value="">Select customer</option>
                    {pendingConvos.map(c => <option key={c.id} value={c.id}>{c.customer_nickname} ({c.account_label})</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Amount (£)</label>
                  <input type="number" step="0.01" value={form.amount} onChange={e => setForm({...form, amount: e.target.value})} placeholder="0.00" />
                </div>
                <div className="form-group">
                  <label className="form-label">Notes</label>
                  <textarea value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} placeholder="Optional..." />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowNew(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Create Payment</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
