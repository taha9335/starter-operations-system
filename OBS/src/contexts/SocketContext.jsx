import React, { createContext, useContext, useEffect, useState } from 'react'
import { io } from 'socket.io-client'

const SocketContext = createContext(null)
export function useSocket() { return useContext(SocketContext) }

export function SocketProvider({ children }) {
  const [socket, setSocket] = useState(null)
  const [obsStatus, setObsStatus] = useState({ connected: false, currentScene: null })
  const [notifications, setNotifications] = useState([])

  useEffect(() => {
    const s = io(window.location.origin, { transports: ['websocket', 'polling'] })
    s.on('connect', () => console.log('Socket connected'))
    s.on('obs:status', data => setObsStatus(prev => ({ ...prev, connected: data.connected })))
    s.on('obs:scene:current', data => setObsStatus(prev => ({ ...prev, currentScene: data.sceneName })))
    s.on('notification:new', data => {
      setNotifications(prev => [{ ...data, id: Date.now(), created_at: new Date().toISOString(), is_read: 0 }, ...prev])
    })
    setSocket(s)
    return () => s.disconnect()
  }, [])

  return (
    <SocketContext.Provider value={{ socket, obsStatus, setObsStatus, notifications, setNotifications }}>
      {children}
    </SocketContext.Provider>
  )
}
