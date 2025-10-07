import React, { useState } from 'react'
import axios from 'axios'

const API = import.meta.env.VITE_API || 'http://localhost:4000'

export default function Login({ onLogin }) {
  const [mode, setMode] = useState('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  
  async function handleSubmit(e) {
    e.preventDefault()
    if (!username.trim() || !password.trim()) return
    
    setError('')
    setLoading(true)
    
    try {
      const url = mode === 'login' ? '/auth/login' : '/auth/register'
      const res = await axios.post(API + url, { username, password })
      onLogin(res.data)
    } catch (err) {
      setError(err.response?.data?.error || err.message)
      // Add shake animation to form on error
      const form = e.target
      form.classList.add('shake')
      setTimeout(() => form.classList.remove('shake'), 500)
    } finally {
      setLoading(false)
    }
  }

  function switchMode(e) {
    e.preventDefault()
    setMode(mode === 'login' ? 'register' : 'login')
    setError('')
    setUsername('')
    setPassword('')
  }
  
  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-header">
          <h1>Chat App</h1>
          <p className="subtitle">
            {mode === 'login'
              ? "Sign in to continue to Chat"
              : "Create an account to get started"
            }
          </p>
        </div>
        
        <form className="login-form" onSubmit={handleSubmit}>
          <div className="input-group">
            <input
              className={error ? 'error' : ''}
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="Username"
              disabled={loading}
              required
            />
          </div>
          
          <div className="input-group">
            <input
              className={error ? 'error' : ''}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Password"
              type="password"
              disabled={loading}
              required
            />
            {error && <div className="error-message">{error}</div>}
          </div>
          
          <button 
            type="submit" 
            className={`submit-btn ${loading ? 'loading' : ''}`}
            disabled={loading || !username.trim() || !password.trim()}
          >
            {mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>

          <div className="mode-switch">
            {mode === 'login' ? "Don't have an account?" : "Already have an account?"}
            <button 
              onClick={switchMode}
              className="switch-btn"
              type="button"
              disabled={loading}
            >
              {mode === 'login' ? 'Sign Up' : 'Sign In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
