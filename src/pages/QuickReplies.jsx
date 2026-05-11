import React, { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext.jsx'
import { Copy, Plus, Trash2, Edit, X, Check } from 'lucide-react'

export default function QuickReplies() {
  const { apiFetch, isAdmin } = useAuth()
  const [replies, setReplies] = useState([])
  const [filterCat, setFilterCat] = useState('')
  const [copied, setCopied] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editItem, setEditItem] = useState(null)
  const [form, setForm] = useState({ title: '', category: 'General', message_text: '' })

  const load = async () => {
    try { const r = await apiFetch('/quick-replies'); setReplies(await r.json()) } catch {}
  }
  useEffect(() => { load() }, [])

  const categories = [...new Set(replies.map(r => r.category))]
  const filtered = filterCat ? replies.filter(r => r.category === filterCat) : replies

  const copyText = (text) => {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const save = async (e) => {
    e.preventDefault()
    if (editItem) {
      await apiFetch(`/quick-replies/${editItem.id}`, { method: 'PUT', body: JSON.stringify(form) })
    } else {
      await apiFetch('/quick-replies', { method: 'POST', body: JSON.stringify(form) })
    }
    setShowForm(false); setEditItem(null)
    setForm({ title: '', category: 'General', message_text: '' })
    load()
  }

  const del = async (id) => {
    if (confirm('Delete this quick reply?')) {
      await apiFetch(`/quick-replies/${id}`, { method: 'DELETE' })
      load()
    }
  }

  return (
    <div>
      <div className="dashboard-header">
        <div style={{flex:1}}>
          <h2 style={{fontSize:22,fontWeight:700,marginBottom:8}}>Quick Replies</h2>
          <div className="dashboard-filters">
            <button className={`filter-chip ${!filterCat?'active':''}`} onClick={() => setFilterCat('')}>All</button>
            {categories.map(c => <button key={c} className={`filter-chip ${filterCat===c?'active':''}`} onClick={() => setFilterCat(c)}>{c}</button>)}
          </div>
        </div>
        {isAdmin && <button className="btn btn-primary" onClick={() => { setEditItem(null); setForm({title:'',category:'General',message_text:''}); setShowForm(true) }}><Plus size={16}/> Add Reply</button>}
      </div>

      <div className="qr-list">
        {filtered.map(r => (
          <div key={r.id} className="qr-item" onClick={() => copyText(r.message_text)}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
              <div>
                <div className="qr-title">{r.title}</div>
                <div className="qr-category">{r.category}</div>
              </div>
              <div style={{display:'flex',gap:4}}>
                <button className="btn btn-ghost btn-icon btn-sm" title="Copy"><Copy size={14}/></button>
                {isAdmin && <>
                  <button className="btn btn-ghost btn-icon btn-sm" onClick={(e) => { e.stopPropagation(); setEditItem(r); setForm({title:r.title,category:r.category,message_text:r.message_text}); setShowForm(true) }}><Edit size={14}/></button>
                  <button className="btn btn-ghost btn-icon btn-sm" onClick={(e) => { e.stopPropagation(); del(r.id) }}><Trash2 size={14}/></button>
                </>}
              </div>
            </div>
            <div className="qr-text">{r.message_text}</div>
          </div>
        ))}
      </div>

      {copied && <div className="copy-toast"><Check size={14}/> Copied to clipboard!</div>}

      {showForm && (
        <div className="modal-overlay" onClick={() => setShowForm(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{editItem ? 'Edit Reply' : 'Add Quick Reply'}</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowForm(false)}><X size={18}/></button>
            </div>
            <form onSubmit={save}>
              <div className="modal-body" style={{display:'flex',flexDirection:'column',gap:16}}>
                <div className="form-group"><label className="form-label">Title</label><input value={form.title} onChange={e => setForm({...form, title: e.target.value})} required /></div>
                <div className="form-group"><label className="form-label">Category</label><input value={form.category} onChange={e => setForm({...form, category: e.target.value})} /></div>
                <div className="form-group"><label className="form-label">Message</label><textarea rows={5} value={form.message_text} onChange={e => setForm({...form, message_text: e.target.value})} required /></div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">{editItem ? 'Update' : 'Create'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
