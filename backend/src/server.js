const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
app.get('/', (req, res) => res.send('Backend OK'));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

io.on('connection', (socket) => {
  console.log('socket connected', socket.id);
  socket.on('ping', (cb) => cb && cb('pong'));
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => console.log('Server running on', PORT));
