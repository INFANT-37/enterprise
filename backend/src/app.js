const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const multer = require('multer');
const { getDBStatus } = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const clientRoutes = require('./routes/clientRoutes');
const projectRoutes = require('./routes/projectRoutes');
const teamRoutes = require('./routes/teamRoutes');
const taskRoutes = require('./routes/taskRoutes');
const fileRoutes = require('./routes/fileRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const schedulingRoutes = require('./routes/schedulingRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const systemRoutes = require('./routes/systemRoutes');

const app = express();

app.use(
  helmet({
    crossOriginResourcePolicy: false,
  })
);

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((o) => o.trim());

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || process.env.NODE_ENV === 'test') {
        callback(null, true);
      } else {
        callback(null, true); // Allow configured dev origins smoothly
      }
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'ProFlow API',
    timestamp: new Date().toISOString(),
    database: getDBStatus(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/scheduling', schedulingRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/system', systemRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Global error handler
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ message: `Upload error: ${err.message}` });
  }
  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors).map((e) => e.message).join(', ');
    return res.status(400).json({ message: `Validation error: ${details}` });
  }
  if (err.code === 11000) {
    return res.status(409).json({ message: 'Duplicate record violates unique constraint.' });
  }
  const statusCode = err.statusCode || 500;
  if (statusCode === 500 && process.env.NODE_ENV !== 'test') {
    console.error('Unhandled error:', err);
  }
  res.status(statusCode).json({
    message: err.message || 'Internal server error',
  });
});

module.exports = app;
