import React, { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext.jsx'
import { useSocket } from '../contexts/SocketContext.jsx'
import { Plus, X, Trash2, Edit } from 'lucide-react'

export default function OBSControl() {
  const { apiFetch, isAdmin } = useAuth()
  const { obsStatus } = useSocket()
  const [scenes, setScenes] = useState([])
  const [logs, setLogs] = useState([])
  const [showAdd, setShowAdd] = useState(false)
  const [editScene, setEditScene] = useState(null)
  const [form, setForm] = useState({ scene_name: '', button_label: '', button_color: '#00d4aa', scene_type: 'scene', button_icon: 'play' })
  const [sending, setSending] = useState(null)

  const load = async () => {
    try {
      const [sRes, lRes] = await Promise.all([apiFetch('/obs/scenes'), apiFetch('/obs/log')])
      setScenes(await sRes.json())
      setLogs(await lRes.json())
    } catch {}
  }
  useEffect(() => { load() }, [])

  const sendCommand = async (scene) => {
    setSending(scene.id)
    try {
      const command = scene.scene_type === 'media' ? 'TriggerMediaInput' : 'SetCurrentProgramScene'
      await apiFetch('/obs/command', { method: 'POST', body: JSON.stringify({ command, sceneName: scene.scene_name }) })
    } catch {}
    setTimeout(() => setSending(null), 1000)
    setTimeout(load, 500)
  }

  const stopMedia = async () => {
    await apiFetch('/obs/command', { method: 'POST', body: JSON.stringify({ command: 'StopMedia', sceneName: '' }) })
  }

  const addScene = async (e) => {
    e.preventDefault()
    if (editScene) {
      await apiFetch(`/obs/scenes/${editScene.id}`, { method: 'PUT', body: JSON.stringify(form) })
    } else {
      await apiFetch('/obs/scenes', { method: 'POST', body: JSON.stringify(form) })
    }
    setShowAdd(false); setEditScene(null)
    setForm({ scene_name: '', button_label: '', button_color: '#00d4aa', scene_type: 'scene', button_icon: 'play' })
    load()
  }

  const deleteScene = async (id) => {
    if (confirm('Delete this scene button?')) {
      await apiFetch(`/obs/scenes/${id}`, { method: 'DELETE' })
      load()
    }
  }

  const startEdit = (s) => {
    setEditScene(s)
    setForm({ scene_name: s.scene_name, button_label: s.button_label, button_color: s.button_color, scene_type: s.scene_type, button_icon: s.button_icon })
    setShowAdd(true)
  }

  return (
    <div>
      <h2 style={{fontSize:22,fontWeight:700,marginBottom:20}}>OBS Control Panel</h2>

      <div className={`obs-status ${obsStatus.connected ? 'connected' : 'disconnected'}`}>
        <div className={`status-dot ${obsStatus.connected ? 'online' : 'offline'}`} />
        <div>
          <div style={{fontWeight:600}}>{obsStatus.connected ? 'OBS Connected' : 'OBS Disconnected'}</div>
          <div style={{fontSize:12,color:'var(--text-muted)'}}>
            {obsStatus.connected
              ? `Current scene: ${obsStatus.currentScene || 'Unknown'}`
              : 'Start the OBS Relay Agent on the OBS machine to connect'}
          </div>
        </div>
      </div>

      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
        <h3 style={{fontSize:16,fontWeight:600}}>Scene Controls</h3>
        <div style={{display:'flex',gap:8}}>
          <button className="btn btn-danger btn-sm" onClick={stopMedia}>⏹ Stop All</button>
          {isAdmin && <button className="btn btn-secondary btn-sm" onClick={() => { setEditScene(null); setForm({scene_name:'',button_label:'',button_color:'#00d4aa',scene_type:'scene',button_icon:'play'}); setShowAdd(true) }}><Plus size={14}/> Add Scene</button>}
        </div>
      </div>

      <div className="obs-grid">
        {scenes.map(s => (
          <div key={s.id} style={{position:'relative'}}>
            <button className={`scene-btn ${obsStatus.currentScene === s.scene_name ? 'active-scene' : ''}`}
              style={{borderColor: sending === s.id ? s.button_color : undefined, width:'100%'}}
              onClick={() => sendCommand(s)} disabled={!obsStatus.connected}>
              <span className="scene-btn-icon">{s.button_label.split(' ')[0]}</span>
              <span>{s.button_label.split(' ').slice(1).join(' ') || s.button_label}</span>
              <span style={{fontSize:11,color:'var(--text-muted)'}}>{s.scene_type === 'media' ? 'Media' : 'Scene'}</span>
            </button>
            {isAdmin && (
              <div style={{position:'absolute',top:6,right:6,display:'flex',gap:4}}>
                <button className="btn btn-ghost btn-icon btn-sm" onClick={() => startEdit(s)}><Edit size={12}/></button>
                <button className="btn btn-ghost btn-icon btn-sm" onClick={() => deleteScene(s.id)}><Trash2 size={12}/></button>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="obs-log">
        <h3 style={{fontSize:16,fontWeight:600,marginBottom:12}}>Recent Activity</h3>
        {logs.slice(0, 15).map(l => (
          <div key={l.id} className="log-entry">
            <span className="log-time">{new Date(l.timestamp).toLocaleTimeString()}</span>
            <span style={{fontWeight:600}}>{l.command}</span>
            {l.scene_name && <span style={{color:'var(--primary)'}}>{l.scene_name}</span>}
            <span style={{color:'var(--text-muted)',marginLeft:'auto',fontSize:12}}>by {l.triggered_by_name}</span>
          </div>
        ))}
        {logs.length === 0 && <div style={{color:'var(--text-muted)',fontSize:13}}>No activity yet</div>}
      </div>

      {showAdd && (
        <div className="modal-overlay" onClick={() => { setShowAdd(false); setEditScene(null) }}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{editScene ? 'Edit Scene' : 'Add Scene Button'}</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => { setShowAdd(false); setEditScene(null) }}><X size={18}/></button>
            </div>
            <form onSubmit={addScene}>
              <div className="modal-body" style={{display:'flex',flexDirection:'column',gap:16}}>
                <div className="form-group">
                  <label className="form-label">OBS Scene/Source Name (exact match)</label>
                  <input value={form.scene_name} onChange={e => setForm({...form, scene_name: e.target.value})} required placeholder="e.g. Verify Scene" />
                </div>
                <div className="form-group">
                  <label className="form-label">Button Label</label>
                  <input value={form.button_label} onChange={e => setForm({...form, button_label: e.target.value})} required placeholder="e.g. 🔍 Start Verify" />
                </div>
                <div style={{display:'flex',gap:16}}>
                  <div className="form-group" style={{flex:1}}>
                    <label className="form-label">Type</label>
                    <select value={form.scene_type} onChange={e => setForm({...form, scene_type: e.target.value})}>
                      <option value="scene">Scene Switch</option>
                      <option value="media">Media Playback</option>
                      <option value="action">Action</option>
                    </select>
                  </div>
                  <div className="form-group" style={{flex:1}}>
                    <label className="form-label">Button Color</label>
                    <input type="color" value={form.button_color} onChange={e => setForm({...form, button_color: e.target.value})} style={{height:42,padding:4}} />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => { setShowAdd(false); setEditScene(null) }}>Cancel</button>
                <button type="submit" className="btn btn-primary">{editScene ? 'Update' : 'Add Scene'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
