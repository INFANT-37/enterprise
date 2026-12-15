require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

const app = require('./app');
const { connectDB } = require('./config/db');
const { setSocketIO } = require('./services/notificationService');
const { seedIfEmpty } = require('./seed/seedData');

const PORT = Number(process.env.PORT || 5000);

async function startServer() {
  await connectDB();
  await seedIfEmpty();

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    },
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) return next(new Error('Authentication required'));
      const secret = process.env.JWT_SECRET || 'proflow_dev_super_secret_key_change_in_production_2026';
      const decoded = jwt.verify(token, secret);
      socket.userId = decoded.id;
      next();
    } catch (err) {
      next(new Error('Invalid socket authentication token'));
    }
  });

  io.on('connection', (socket) => {
    if (socket.userId) {
      socket.join(`user:${socket.userId}`);
    }

    socket.on('join:project', (projectId) => {
      if (projectId) socket.join(`project:${projectId}`);
    });

    socket.on('leave:project', (projectId) => {
      if (projectId) socket.leave(`project:${projectId}`);
    });
  });

  setSocketIO(io);

  server.listen(PORT, () => {
    console.log(`ProFlow server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ProFlow server:', err);
  process.exit(1);
});
