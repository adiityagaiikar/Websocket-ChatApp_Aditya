import React, { useState, useEffect } from 'react'
import Login from './pages/Login'
import Chat from './pages/Chat'

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const s = localStorage.getItem('auth');
      return s ? JSON.parse(s) : null;
    } catch { return null }
  });

  useEffect(() => {
    if (user) localStorage.setItem('auth', JSON.stringify(user));
    else localStorage.removeItem('auth');
  }, [user]);

  if (!user) return <Login onLogin={setUser} />
  return <Chat user={user} onLogout={() => setUser(null)} />
}
