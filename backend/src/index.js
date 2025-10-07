const express = require('express');
const http = require('http');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const { createStore } = require('./store');
const authRoutes = require('./routes/auth');

// Error handling for uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});

process.on('unhandledRejection', (err) => {
  console.error('Unhandled Rejection:', err);
});

const app = express();
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175'],
  credentials: true
}));
app.use(express.json());

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Express Error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

const store = createStore();

app.use('/auth', authRoutes(store));

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175'],
    credentials: true
  },
  pingTimeout: 60000,
  pingInterval: 25000,
  transports: ['websocket', 'polling']
});

// Monitor socket connections
io.on('connect_error', (err) => {
  console.error('Socket.IO Connection Error:', err);
});

io.engine.on('connection_error', (err) => {
  console.error('Engine Connection Error:', err);
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

const onlineUsers = new Map(); // userId -> socket.id

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next();
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'devsecret');
    socket.user = payload;
  } catch (e) {
    console.log('Socket auth failed', e.message);
  }
  next();
});

io.on('connection', (socket) => {
  const user = socket.user;
  if (user) {
    onlineUsers.set(user.id, socket.id);
    io.emit('presence', { userId: user.id, status: 'online' });
  }

  socket.on('join', ({ chatId }) => {
    socket.join(chatId);
  });

  socket.on('typing', ({ chatId, isTyping }) => {
    socket.to(chatId).emit('typing', { userId: socket.user?.id, isTyping });
  });

  socket.on('message', (msg) => {
    if (!socket.user) {
      socket.emit('error', { message: 'Authentication required' });
      return;
    }

    // msg: { chatId, to, text, tempId }
    const message = {
      id: require('nanoid').nanoid(),
      chatId: msg.chatId,
      from: socket.user.id,
      to: msg.to,
      text: msg.text,
      createdAt: Date.now(),
      delivered: false,
      seen: false
    };

    try {
      // Validate recipient exists
      const recipient = store.data.users.find(u => u.id === msg.to);
      if (!recipient) {
        socket.emit('error', { message: 'Recipient not found' });
        return;
      }

      // Save message
      if (!store.data.messages) {
        store.data.messages = [];
      }
      store.data.messages.push(message);
      const success = store.write();
      if (!success) {
        throw new Error('Failed to save message');
      }

      // Acknowledge sender with server id
      socket.emit('message:sent', { tempId: msg.tempId, message });

      // send to recipient if online
      const toSocketId = onlineUsers.get(msg.to);
      if (toSocketId) {
        io.to(toSocketId).emit('message', message);
        // mark delivered
        message.delivered = true;
        store.write();
        socket.emit('message:delivered', { id: message.id });
      }
    } catch (err) {
      console.error('Error saving message:', err);
      socket.emit('error', { message: 'Failed to send message' });
    }

  });

  socket.on('message:seen', ({ messageId }) => {
    const m = store.get('messages').find({ id: messageId }).value();
    if (m) {
      m.seen = true;
      store.write();
      io.to(onlineUsers.get(m.to) || '').emit('message:seen', { messageId });
    }
  });

  socket.on('getHistory', ({ chatId }, cb) => {
    try {
      // Get messages where the current user is either sender or receiver
      const msgs = store.data.messages.filter(m => 
        m.chatId === chatId &&
        (m.from === socket.user?.id || m.to === socket.user?.id)
      );
      
      // Sort messages by timestamp
      msgs.sort((a, b) => a.createdAt - b.createdAt);
      
      // Mark messages as seen if user is the recipient
      msgs.forEach(m => {
        if (m.to === socket.user?.id && !m.seen) {
          m.seen = true;
          // Notify sender that message was seen
          const senderSocket = onlineUsers.get(m.from);
          if (senderSocket) {
            io.to(senderSocket).emit('message:seen', { messageId: m.id });
          }
        }
      });
      
      store.write();
      cb(msgs);
    } catch (err) {
      console.error('Error fetching chat history:', err);
      cb([]);
    }
  });

  socket.on('disconnect', () => {
    if (user) {
      onlineUsers.delete(user.id);
      io.emit('presence', { userId: user.id, status: 'offline' });
    }
  });
});

// expose users list with online status
app.get('/users', (req, res) => {
  try {
    const users = (store.data.users || []).map(u => ({ id: u.id, username: u.username, status: onlineUsers.has(u.id) ? 'online' : 'offline' }));
    res.json(users);
  } catch (e) {
    res.status(500).json({ error: 'failed' });
  }
});
