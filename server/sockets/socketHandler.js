import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { SOCKET_EVENTS } from './socketEvents.js';

let io = null;

export const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: [config.clientUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'],
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // Socket authentication middleware
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(' ')[1];
    if (token) {
      try {
        const decoded = jwt.verify(token, config.jwtSecret);
        socket.user = decoded;
      } catch (err) {
        // Allow unauthenticated connection as guest/observer if needed, or flag as unauth
        socket.user = null;
      }
    }
    next();
  });

  io.on('connection', (socket) => {
    console.log(`[Socket] Connected: ${socket.id} (User: ${socket.user?.facultyId || 'Guest'})`);

    // Join personal room if authenticated
    if (socket.user?.id) {
      socket.join(`user:${socket.user.id}`);
      if (socket.user.role === 'SUPER ADMIN') {
        socket.join('admin_room');
      }
    }

    socket.on('disconnect', (reason) => {
      console.log(`[Socket] Disconnected: ${socket.id} (Reason: ${reason})`);
    });
  });

  return io;
};

export const getIO = () => io;

// Broadcasters
export const broadcastSubjectStatus = (payload) => {
  if (io) {
    io.emit(SOCKET_EVENTS.SUBJECT_STATUS_UPDATED, payload);
  }
};

export const broadcastWindowUpdated = (payload) => {
  if (io) {
    io.emit(SOCKET_EVENTS.WINDOW_UPDATED, payload);
  }
};

export const broadcastLiveActivity = (payload) => {
  if (io) {
    io.emit(SOCKET_EVENTS.LIVE_ACTIVITY, payload);
  }
};

export const sendNotificationToUser = (userId, payload) => {
  if (io) {
    io.to(`user:${userId}`).emit(SOCKET_EVENTS.NOTIFICATION_CREATED, payload);
  }
};

export const broadcastNotification = (payload) => {
  if (io) {
    io.emit(SOCKET_EVENTS.NOTIFICATION_CREATED, payload);
  }
};

export const broadcastTicketUpdate = (payload) => {
  if (io) {
    io.to('admin_room').emit(SOCKET_EVENTS.TICKET_UPDATED, payload);
    if (payload.facultyId) {
      io.to(`user:${payload.facultyId}`).emit(SOCKET_EVENTS.TICKET_UPDATED, payload);
    }
  }
};
