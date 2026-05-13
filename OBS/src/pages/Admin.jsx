import React, { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext.jsx'
import { Plus, X, Users, MessageSquare, CreditCard, Activity } from 'lucide-react'

export default function Admin() {
  const { apiFetch, isAdmin } = useAuth()
  const [tab, setTab] = useState('overview')
  const [stats, setStats] = useState(null)
  const [users, setUsers] = useState([])
  const [waAccounts, setWaAccounts] = useState([])
  const [activityLog, setActivityLog] = useState([])
  const [showUserForm, setShowUserForm] = useState(false)
  const [showWaForm, setShowWaForm] = useState(false)
  const [userForm, setUserForm] = useState({ username: '', password: '', display_name: '', role: 'worker' })
  const [waForm, setWaForm] = useState({ name: '', label: '', color: '#25D366' })

  const load = async () => {
    try {
      const [sR, uR, wR, aR] = await Promise.all([
        apiFetch('/admin/stats'), apiFetch('/admin/users'),
        apiFetch('/whatsapp/accounts'), apiFetch('/admin/activity-log')
      ])
      setStats(await sR.json()); setUsers(await uR.json())
      setWaAccounts(await wR.json()); setActivityLog(await aR.json())
    } catch {}
  }
  useEffect(() => { load() }, [])

  if (!isAdmin) return <div style={{textAlign:'center',padding:60,color:'var(--text-muted)'}}>Admin access required</div>

  const createUser = async (e) => {
    e.preventDefault()
    await apiFetch('/admin/users', { method: 'POST', body: JSON.stringify(userForm) })
    setShowUserForm(false); setUserForm({ username: '', password: '', display_name: '', role: 'worker' }); load()
  }

  const toggleUser = async (id, active) => {
    await apiFetch(`/admin/users/${id}`, { method: 'PUT', body: JSON.stringify({ is_active: active ? 0 : 1 }) })
    load()
  }

  const createWa = async (e) => {
    e.preventDefault()
    await apiFetch('/admin/whatsapp-accounts', { method: 'POST', body: JSON.stringify(waForm) })
    setShowWaForm(false); setWaForm({ name: '', label: '', color: '#25D366' }); load()
  }

  const deleteWa = async (id) => {
    if (confirm('Deactivate this WhatsApp account?')) {
      await apiFetch(`/admin/whatsapp-accounts/${id}`, { method: 'DELETE' }); load()
    }
  }

  const reconnectWa = async (id) => {
    await apiFetch(`/whatsapp/accounts/${id}/reconnect`, { method: 'POST' })
    load()
  }

  const tabs = [
    { key: 'overview', label: 'Overview', icon: Activity },
    { key: 'users', label: 'Users', icon: Users },
    { key: 'whatsapp', label: 'WhatsApp Accounts', icon: MessageSquare },
    { key: 'activity', label: 'Activity Log', icon: CreditCard },
  ]

  return (
    <div>
      <h2 style={{fontSize:22,fontWeight:700,marginBottom:20}}>Admin Panel</h2>
      <div className="dashboard-filters" style={{marginBottom:24}}>
        {tabs.map(t => <button key={t.key} className={`filter-chip ${tab===t.key?'active':''}`} onClick={() => setTab(t.key)}>{t.label}</button>)}
      </div>

      {tab === 'overview' && stats && (
        <div>
          <div className="stats-grid">
            <div className="stat-card"><div className="stat-value" style={{color:'var(--primary)'}}>{stats.totalConversations}</div><div className="stat-label">Total Conversations</div></div>
            <div className="stat-card"><div className="stat-value" style={{color:'var(--success)'}}>{stats.totalPayments}</div><div className="stat-label">Confirmed Payments</div></div>
            <div className="stat-card"><div className="stat-value" style={{color:'var(--accent)'}}>{stats.pendingPayments}</div><div className="stat-label">Pending Payments</div></div>
            <div className="stat-card"><div className="stat-value" style={{color:'var(--secondary)'}}>{stats.totalUsers}</div><div className="stat-label">Active Users</div></div>
          </div>
          <div className="card" style={{marginBottom:20}}>
            <h3 style={{fontSize:16,fontWeight:600,marginBottom:16}}>Conversations by Stage</h3>
            <div style={{display:'flex',flexWrap:'wrap',gap:10}}>
              {stats.stageBreakdown?.map(s => (
                <div key={s.stage} className={`badge-stage stage-${s.stage}`} style={{fontSize:13,padding:'6px 14px'}}>
                  {s.stage.replace(/_/g,' ')}: {s.count}
                </div>
              ))}
            </div>
          </div>
          <div className="card">
            <h3 style={{fontSize:16,fontWeight:600,marginBottom:16}}>Conversations by Account</h3>
            <div style={{display:'flex',gap:16}}>
              {stats.accountBreakdown?.map(a => (
                <div key={a.label} style={{display:'flex',alignItems:'center',gap:8}}>
                  <div style={{width:12,height:12,borderRadius:'50%',background:a.color}} />
                  <span style={{fontWeight:600}}>{a.label}:</span> {a.count}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div>
          <div style={{display:'flex',justifyContent:'flex-end',marginBottom:16}}>
            <button className="btn btn-primary" onClick={() => setShowUserForm(true)}><Plus size={16}/> Add User</button>
          </div>
          <div className="card" style={{padding:0,overflow:'hidden'}}>
            <table className="admin-table">
              <thead><tr><th>Username</th><th>Display Name</th><th>Role</th><th>Status</th><th>Last Login</th><th>Action</th></tr></thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id}>
                    <td style={{fontWeight:600}}>{u.username}</td>
                    <td>{u.display_name}</td>
                    <td><span className={`badge-stage ${u.role==='admin'?'stage-verified':'stage-interested'}`}>{u.role}</span></td>
                    <td><span style={{color:u.is_active?'var(--success)':'var(--danger)'}}>{u.is_active?'Active':'Inactive'}</span></td>
                    <td style={{fontSize:12,color:'var(--text-muted)'}}>{u.last_login ? new Date(u.last_login).toLocaleString() : 'Never'}</td>
                    <td><button className="btn btn-ghost btn-sm" onClick={() => toggleUser(u.id, u.is_active)}>{u.is_active ? 'Deactivate' : 'Activate'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'whatsapp' && (
        <div>
          <div style={{display:'flex',justifyContent:'flex-end',marginBottom:16}}>
            <button className="btn btn-primary" onClick={() => setShowWaForm(true)}><Plus size={16}/> Add Account</button>
          </div>
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill, minmax(300px, 1fr))',gap:20}}>
            {waAccounts.map(a => (
              <div key={a.id} className="card" style={{display:'flex',flexDirection:'column',gap:16,borderTop:`4px solid ${a.color}`}}>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
                  <div>
                    <div style={{fontWeight:600,fontSize:16}}>{a.name}</div>
                    <div style={{display:'flex',gap:8,marginTop:4}}>
                      <span className="wa-badge" style={{background:a.color+'22',color:a.color}}>{a.label}</span>
                      <span style={{fontSize:12,fontWeight:600,color:
                        a.connection_status === 'connected' ? 'var(--success)' : 
                        a.connection_status === 'qr_ready' ? 'var(--accent)' : 'var(--danger)'
                      }}>
                        {a.connection_status.replace('_', ' ').toUpperCase()}
                      </span>
                    </div>
                  </div>
                  <button className="btn btn-ghost btn-sm" onClick={() => deleteWa(a.id)}>Remove</button>
                </div>

                {a.connection_status === 'qr_ready' && a.qr_code && (
                  <div style={{textAlign:'center',background:'white',padding:10,borderRadius:8}}>
                    <img src={a.qr_code} alt="QR Code" style={{width:'100%',maxWidth:200}} />
                    <div style={{fontSize:12,color:'#333',marginTop:8}}>Scan with WhatsApp</div>
                  </div>
                )}

                {a.connection_status === 'disconnected' && (
                  <button className="btn btn-secondary btn-block" onClick={() => reconnectWa(a.id)}>Connect Account</button>
                )}

                {a.connection_status === 'connected' && (
                  <div style={{textAlign:'center',padding:20,background:'var(--success)11',borderRadius:8,color:'var(--success)',fontSize:14,fontWeight:500}}>
                    Account Connected & Syncing
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <div className="card" style={{padding:0,overflow:'hidden'}}>
          <table className="admin-table">
            <thead><tr><th>Time</th><th>Customer</th><th>Action</th><th>From</th><th>To</th><th>By</th></tr></thead>
            <tbody>
              {activityLog.map(l => (
                <tr key={l.id}>
                  <td style={{fontSize:12,color:'var(--text-muted)'}}>{new Date(l.timestamp).toLocaleString()}</td>
                  <td style={{fontWeight:600}}>{l.customer_nickname}</td>
                  <td>{l.action}</td>
                  <td><span className={`badge-stage stage-${l.old_value}`} style={{fontSize:10}}>{l.old_value?.replace(/_/g,' ')}</span></td>
                  <td><span className={`badge-stage stage-${l.new_value}`} style={{fontSize:10}}>{l.new_value?.replace(/_/g,' ')}</span></td>
                  <td>{l.user_name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showUserForm && (
        <div className="modal-overlay" onClick={() => setShowUserForm(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header"><h3 className="modal-title">Add User</h3><button className="btn btn-ghost btn-icon" onClick={() => setShowUserForm(false)}><X size={18}/></button></div>
            <form onSubmit={createUser}>
              <div className="modal-body" style={{display:'flex',flexDirection:'column',gap:16}}>
                <div className="form-group"><label className="form-label">Username</label><input value={userForm.username} onChange={e => setUserForm({...userForm, username: e.target.value})} required /></div>
                <div className="form-group"><label className="form-label">Password</label><input type="password" value={userForm.password} onChange={e => setUserForm({...userForm, password: e.target.value})} required /></div>
                <div className="form-group"><label className="form-label">Display Name</label><input value={userForm.display_name} onChange={e => setUserForm({...userForm, display_name: e.target.value})} required /></div>
                <div className="form-group"><label className="form-label">Role</label><select value={userForm.role} onChange={e => setUserForm({...userForm, role: e.target.value})}><option value="worker">Worker</option><option value="admin">Admin</option></select></div>
              </div>
              <div className="modal-footer"><button type="button" className="btn btn-secondary" onClick={() => setShowUserForm(false)}>Cancel</button><button type="submit" className="btn btn-primary">Create</button></div>
            </form>
          </div>
        </div>
      )}

      {showWaForm && (
        <div className="modal-overlay" onClick={() => setShowWaForm(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header"><h3 className="modal-title">Add WhatsApp Account</h3><button className="btn btn-ghost btn-icon" onClick={() => setShowWaForm(false)}><X size={18}/></button></div>
            <form onSubmit={createWa}>
              <div className="modal-body" style={{display:'flex',flexDirection:'column',gap:16}}>
                <div className="form-group"><label className="form-label">Account Name</label><input value={waForm.name} onChange={e => setWaForm({...waForm, name: e.target.value})} required placeholder="WhatsApp Business 3" /></div>
                <div className="form-group"><label className="form-label">Short Label</label><input value={waForm.label} onChange={e => setWaForm({...waForm, label: e.target.value})} required placeholder="WA3" /></div>
                <div className="form-group"><label className="form-label">Color</label><input type="color" value={waForm.color} onChange={e => setWaForm({...waForm, color: e.target.value})} style={{height:42,padding:4}} /></div>
              </div>
              <div className="modal-footer"><button type="button" className="btn btn-secondary" onClick={() => setShowWaForm(false)}>Cancel</button><button type="submit" className="btn btn-primary">Add Account</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
