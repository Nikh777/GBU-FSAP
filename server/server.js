import express from 'express';
import http from 'http';
import path from 'path';
import helmet from 'helmet';
import cors from 'cors';
import { config } from './config/index.js';
import { connectDB } from './config/db.js';
import { initSocket } from './sockets/socketHandler.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { errorHandler } from './middleware/errorMiddleware.js';

// Route imports
import authRoutes from './routes/authRoutes.js';
import subjectRoutes from './routes/subjectRoutes.js';
import allocationRoutes from './routes/allocationRoutes.js';
import windowRoutes from './routes/windowRoutes.js';
import excelRoutes from './routes/excelRoutes.js';
import supportRoutes from './routes/supportRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';

const app = express();
const server = http.createServer(app);

// Initialize Socket.IO
initSocket(server);

// Security Middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin: [config.clientUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
  })
);

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Apply rate limiting to all /api routes
app.use('/api', apiLimiter);

// Serve static uploads (screenshots)
app.use('/uploads', express.static(path.resolve('uploads')));

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    institution: 'Gautam Buddha University',
    portal: 'GBU-FSAP',
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/allocations', allocationRoutes);
app.use('/api/window', windowRoutes);
app.use('/api/excel', excelRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRoutes);

// Error Handling Middleware
app.use(errorHandler);

// Start Server
const startServer = async () => {
  await connectDB();
  if (process.env.NODE_ENV !== 'test') {
    server.listen(config.port, () => {
      console.log(`=============================================================`);
      console.log(`[GBU-FSAP] Gautam Buddha University Faculty Allocation System`);
      console.log(`[Server] Running on: http://localhost:${config.port}`);
      console.log(`[Environment] Mode: ${config.nodeEnv}`);
      console.log(`[Registration] ALLOW_NON_GBU_REGISTRATION: ${config.registration.allowNonGbuRegistration}`);
      console.log(`[Registration] ALLOWED_FACULTY_EMAIL_DOMAINS configured: ${config.registration.allowedEmailDomains.length > 0} (${config.registration.allowedEmailDomains.join(', ')})`);
      console.log(`=============================================================`);
    });
  }
};

startServer();

export { app, server };
