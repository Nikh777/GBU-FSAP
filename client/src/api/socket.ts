import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

export const getSocket = (): Socket => {
  if (!socket) {
    const token = localStorage.getItem('gbu_auth_token');
    socket = io('/', {
      auth: { token },
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      console.log('[Socket] Connected to GBU real-time allocation cluster.');
    });

    socket.on('disconnect', (reason) => {
      console.warn('[Socket] Disconnected from server:', reason);
    });

    socket.on('connect_error', (err) => {
      console.error('[Socket Error]:', err.message);
    });
  }

  return socket;
};

export const reconnectSocketWithToken = (token: string | null) => {
  if (socket) {
    socket.auth = { token };
    socket.disconnect().connect();
  }
};
