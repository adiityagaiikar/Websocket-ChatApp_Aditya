import React, { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import jwtDecode from 'jwt-decode'

const API = import.meta.env.VITE_API || 'http://localhost:4000'

export default function Chat({ user, onLogout }) {
  const token = user.token || user?.token;
  const me = user.user || jwtDecode(token);
  const [socket, setSocket] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [currentChat, setCurrentChat] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [typingUsers, setTypingUsers] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const messagesEndRef = useRef(null);

  // Scroll to bottom of messages
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }

  useEffect(() => {
    scrollToBottom();
  }, [msgs]);

  useEffect(() => {
    const s = io(API, { 
      auth: { token },
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000
    });
    
    setSocket(s);

    s.on('connect', () => {
      console.log('connected');
      // Rejoin current chat room if any
      if (currentChat) {
        s.emit('join', { chatId: currentChat });
      }
    });

    s.on('disconnect', () => {
      console.log('disconnected');
    });

    s.on('error', (error) => {
      console.error('Socket error:', error);
    });

    s.on('presence', ({ userId, status }) => {
      setContacts(prev => prev.map(c => c.id === userId ? { ...c, status } : c));
    });

    s.on('typing', ({ userId, isTyping }) => {
      setTypingUsers(prev => ({ ...prev, [userId]: isTyping }));
      // Clear typing indicator after 3 seconds of no updates
      if (isTyping) {
        setTimeout(() => {
          setTypingUsers(prev => ({ ...prev, [userId]: false }));
        }, 3000);
      }
    });

    s.on('message', (m) => {
      if (m.chatId === currentChat) {
        setMsgs(prev => {
          // Avoid duplicate messages
          if (prev.some(msg => msg.id === m.id || msg.tempId === m.tempId)) {
            return prev;
          }
          return [...prev, m];
        });
        // Play notification sound for new messages
        const audio = new Audio('/message.mp3');
        audio.play().catch(e => console.log('Audio play failed:', e));
        // Mark message as seen
        s.emit('message:seen', { messageId: m.id });
      }
    });

    s.on('message:sent', ({ tempId, message }) => {
      setMsgs(prev => prev.map(m => m.tempId === tempId ? message : m));
    });

    s.on('message:delivered', ({ id }) => {
      setMsgs(prev => prev.map(m => 
        m.id === id ? { ...m, delivered: true } : m
      ));
    });

    s.on('message:seen', ({ messageId }) => {
      setMsgs(prev => prev.map(m => 
        m.id === messageId ? { ...m, seen: true } : m
      ));
    });

    return () => s.disconnect();
  }, []);

  useEffect(() => {
    // load real contacts from backend
    async function loadContacts() {
      try {
        const res = await fetch(API + '/users');
        if (res.ok) {
          const data = await res.json();
          // exclude me
          setContacts(data.filter(u => u.id !== me.id));
        }
      } catch (e) {
        console.error('failed to load contacts', e);
      }
    }
    loadContacts();
  }, [token, me.id]);

  function chatIdFor(a, b) {
    // deterministic chat id for 1-to-1: sort ids and join
    return [a, b].sort().join('::');
  }

  function openChat(contact) {
    const cid = chatIdFor(me.id, contact.id);
    setCurrentChat(cid);
    setMsgs([]); // Clear messages first
    socket.emit('join', { chatId: cid });
    // Get chat history with retry
    const getHistory = (retries = 3) => {
      socket.emit('getHistory', { chatId: cid }, (history) => {
        if (history && Array.isArray(history)) {
          setMsgs(history);
        } else if (retries > 0) {
          setTimeout(() => getHistory(retries - 1), 1000);
        }
      });
    };
    getHistory();
  }

  async function send() {
    if (!text.trim() || !currentChat) return;
    
    try {
      const tempId = 't-' + Date.now();
      // for private chat, parse recipient id
      const parts = currentChat?.split('::') || [];
      const to = parts[0] === me.id ? parts[1] : parts[0];
      
      // Create message object
      const m = { 
        tempId, 
        chatId: currentChat, 
        to, 
        text: text.trim(),
        from: me.id,
        createdAt: Date.now()
      };

      // Add to local messages immediately with pending status
      setMsgs(prev => [...prev, { ...m, pending: true }]);
      setText('');
      
      // Emit to server
      socket.emit('message', m);

      // Set a timeout for message delivery confirmation
      setTimeout(() => {
        setMsgs(prev => prev.map(msg => 
          msg.tempId === tempId && msg.pending
            ? { ...msg, error: 'Message delivery failed' }
            : msg
        ));
      }, 10000);
    } catch (err) {
      console.error('Failed to send message:', err);
    }
  }

  function onTyping(e) {
    setText(e.target.value);
    socket.emit('typing', { chatId: currentChat, isTyping: e.target.value.length > 0 });
  }

  const isActive = (contact) => currentChat === chatIdFor(me.id, contact.id);
  const initials = (name) => (name || '').split(' ').map(s=>s[0]).slice(0,2).join('').toUpperCase();

  return (
    <div className="chat-app">
      <aside className="sidebar">
        <div className="me">
          <div className="me-info">
            <div className="avatar me-avatar">{initials(me.username)}</div>
            <div className="me-meta">
              <div className="name">{me.username}</div>
              <div className="small">You</div>
            </div>
          </div>
          <button className="logout" onClick={onLogout}>Logout</button>
        </div>

        <div className="contacts-header">
          <div className="search-box">
            <input 
              type="text" 
              placeholder="Search contacts..." 
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
        <ul className="contacts">
          {contacts
            .filter(c => c.username.toLowerCase().includes(searchTerm.toLowerCase()))
            .map(c => (
              <li key={c.id} onClick={()=>openChat(c)} className={isActive(c) ? 'contact active' : 'contact'}>
                <div className="avatar" style={{ 
                  background: `hsl(${c.username.charCodeAt(0) * 10}, 70%, 50%)`
                }}>{initials(c.username)}</div>
                <div className="contact-meta">
                  <div className="contact-name">{c.username}</div>
                  <div className="contact-sub">
                    <span className={`dot ${c.status || 'offline'}`}></span>
                    {typingUsers[c.id] ? 
                      <em className="typing-indicator">typing...</em> : 
                      <span className="small">{c.status}</span>
                    }
                  </div>
                </div>
              </li>
          ))}
        </ul>
      </aside>

      <main className="main">
        {!currentChat ? (
          <div className="empty-state">Select a contact to start chatting</div>
        ) : (
          <div className="conversation">
            <div className="conversation-header">
              <div className="conv-title">{contacts.find(c => chatIdFor(me.id,c.id)===currentChat)?.username || 'Chat'}</div>
            </div>
            <div className="messages">
              {msgs.map(m => (
                <div key={m.id || m.tempId} className={`msg ${m.from===me.id? 'me':''}`}>
                  <div className="text">{m.text}</div>
                  <div className="meta">
                    {new Date(m.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                    {m.delivered && <span className="status">✓</span>}
                    {m.seen && <span className="status seen">✓✓</span>}
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
            <div className="composer">
              <input 
                value={text} 
                onChange={onTyping} 
                onKeyPress={e => e.key === 'Enter' && send()}
                placeholder="Type a message..." 
              />
              <button 
                onClick={send}
                disabled={!text.trim()}
                className={text.trim() ? 'active' : ''}
              >
                Send
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
