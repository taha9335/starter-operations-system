import React, { createContext, useContext, useState, useEffect } from 'react'

const API = '/api'
const AuthContext = createContext(null)

export function useAuth() { return useContext(AuthContext) }

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(localStorage.getItem('token'))
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (token) {
      fetch(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
        .then(r => r.ok ? r.json() : Promise.reject())
        .then(u => { setUser(u); setLoading(false) })
        .catch(() => { localStorage.removeItem('token'); setToken(null); setUser(null); setLoading(false) })
    } else { setLoading(false) }
  }, [token])

  const login = async (username, password) => {
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    })
    if (!res.ok) { const e = await res.json(); throw new Error(e.error) }
    const data = await res.json()
    localStorage.setItem('token', data.token)
    setToken(data.token)
    setUser(data.user)
    return data.user
  }

  const logout = () => {
    localStorage.removeItem('token')
    setToken(null)
    setUser(null)
  }

  const apiFetch = async (url, options = {}) => {
    const res = await fetch(`${API}${url}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...options.headers }
    })
    if (res.status === 401 || res.status === 403) { logout(); throw new Error('Session expired') }
    return res
  }

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout, apiFetch, isAdmin: user?.role === 'admin' }}>
      {children}
    </AuthContext.Provider>
  )
}
