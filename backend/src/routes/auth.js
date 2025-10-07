const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

function authRoutes(store) {
  const r = express.Router();

  r.post('/register', async (req, res) => {
    try {
      const { username, password } = req.body;
      
      // Validate input
      if (!username || !password) {
        return res.status(400).json({ error: 'Username and password are required' });
      }
      
      if (username.length < 3) {
        return res.status(400).json({ error: 'Username must be at least 3 characters long' });
      }
      
      if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long' });
      }
      
      // Check if user exists
      const exists = store.data.users.find(u => u.username.toLowerCase() === username.toLowerCase());
      if (exists) {
        return res.status(400).json({ error: 'Username already exists' });
      }
      
      // Create user
      const id = require('nanoid').nanoid();
      const hash = await bcrypt.hash(password, 10);
      const user = { id, username, password: hash };
      
      // Save to database
      store.data.users.push(user);
      const saved = store.write();
      
      if (!saved) {
        return res.status(500).json({ error: 'Failed to create account' });
      }
      
      // Generate token
      const token = jwt.sign(
        { id: user.id, username: user.username }, 
        process.env.JWT_SECRET || 'devsecret',
        { expiresIn: '7d' }
      );
      
      res.json({ 
        user: { id: user.id, username: user.username }, 
        token 
      });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  r.post('/login', (req, res) => {
    const { username, password } = req.body;
    const user = store.data.users.find(u => u.username === username);
    if (!user) return res.status(400).json({ error: 'Invalid' });
    if (!bcrypt.compareSync(password, user.password)) return res.status(400).json({ error: 'Invalid' });
    const token = jwt.sign({ id: user.id, username: user.username }, process.env.JWT_SECRET || 'devsecret');
    res.json({ user: { id: user.id, username: user.username }, token });
  });

  r.get('/me', (req, res) => {
    const auth = req.headers.authorization?.split(' ')[1];
    if (!auth) return res.status(401).end();
    try {
      const payload = jwt.verify(auth, process.env.JWT_SECRET || 'devsecret');
      res.json({ user: payload });
    } catch (e) {
      res.status(401).end();
    }
  });

  return r;
}

module.exports = authRoutes;
