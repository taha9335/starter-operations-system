import React, { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext.jsx'
import { Upload, Trash2, FolderOpen, Film, Image, FileText } from 'lucide-react'

export default function ContentLibrary() {
  const { apiFetch, isAdmin } = useAuth()
  const [items, setItems] = useState([])
  const [categories, setCategories] = useState([])
  const [filter, setFilter] = useState('')
  const [showUpload, setShowUpload] = useState(false)

  const load = async () => {
    try {
      const res = await apiFetch(`/content${filter ? `?category=${filter}` : ''}`)
      setItems(await res.json())
      const cRes = await apiFetch('/content/categories')
      setCategories(await cRes.json())
    } catch {}
  }
  useEffect(() => { load() }, [filter])

  const handleUpload = async (e) => {
    e.preventDefault()
    const formData = new FormData(e.target)
    try {
      const token = localStorage.getItem('token')
      await fetch('/api/content/upload', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: formData })
      setShowUpload(false)
      load()
    } catch {}
  }

  const deleteItem = async (id) => {
    if (confirm('Delete this file?')) {
      await apiFetch(`/content/${id}`, { method: 'DELETE' })
      load()
    }
  }

  const getIcon = (type) => {
    if (type?.startsWith('video')) return <Film size={40}/>
    if (type?.startsWith('image')) return <Image size={40}/>
    return <FileText size={40}/>
  }

  return (
    <div>
      <div className="dashboard-header">
        <div style={{flex:1}}>
          <h2 style={{fontSize:22,fontWeight:700,marginBottom:8}}>Content Library</h2>
          <div className="dashboard-filters">
            <button className={`filter-chip ${!filter?'active':''}`} onClick={() => setFilter('')}>All</button>
            {categories.map(c => (
              <button key={c} className={`filter-chip ${filter===c?'active':''}`} onClick={() => setFilter(c)}>{c}</button>
            ))}
          </div>
        </div>
        {isAdmin && <button className="btn btn-primary" onClick={() => setShowUpload(true)}><Upload size={16}/> Upload</button>}
      </div>

      <div className="content-grid">
        {items.map(item => (
          <div key={item.id} className="content-card" onContextMenu={e => e.preventDefault()}>
            <div className="content-thumb">
              {item.file_type?.startsWith('image') ? <img src={item.file_path} alt={item.original_name} draggable={false}/> :
               item.file_type?.startsWith('video') ? <video src={item.file_path} /> : getIcon(item.file_type)}
            </div>
            <div className="content-meta">
              <div className="content-name" title={item.original_name}>{item.original_name}</div>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                <span className="content-category">{item.category}</span>
                {isAdmin && <button className="btn btn-ghost btn-icon btn-sm" onClick={() => deleteItem(item.id)}><Trash2 size={14}/></button>}
              </div>
            </div>
          </div>
        ))}
        {items.length === 0 && <div style={{gridColumn:'1/-1',textAlign:'center',padding:40,color:'var(--text-muted)'}}>No content uploaded yet</div>}
      </div>

      {showUpload && (
        <div className="modal-overlay" onClick={() => setShowUpload(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Upload Content</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowUpload(false)}>✕</button>
            </div>
            <form onSubmit={handleUpload}>
              <div className="modal-body" style={{display:'flex',flexDirection:'column',gap:16}}>
                <div className="form-group">
                  <label className="form-label">File</label>
                  <input type="file" name="file" required accept="image/*,video/*,.pdf,.doc,.docx" />
                </div>
                <div className="form-group">
                  <label className="form-label">Category</label>
                  <input name="category" placeholder="e.g. Videos, Images, Documents" defaultValue="General" />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowUpload(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Upload</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
