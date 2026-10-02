import React, { createContext, useContext, useEffect, useState } from 'react';
import { getSocket } from '../api/socket';

interface SocketContextType {
  isConnected: boolean;
  reconnecting: boolean;
  socket: ReturnType<typeof getSocket>;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isConnected, setIsConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const socket = getSocket();

  useEffect(() => {
    setIsConnected(socket.connected);

    const onConnect = () => {
      setIsConnected(true);
      setReconnecting(false);
    };

    const onDisconnect = () => {
      setIsConnected(false);
      setReconnecting(true);
    };

    const onReconnect = () => {
      setIsConnected(true);
      setReconnecting(false);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.io.on('reconnect', onReconnect);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.io.off('reconnect', onReconnect);
    };
  }, [socket]);

  return (
    <SocketContext.Provider value={{ isConnected, reconnecting, socket }}>
      {reconnecting && (
        <div
          role="alert"
          aria-live="assertive"
          className="bg-amber-600 text-white text-xs py-1.5 px-4 text-center font-medium sticky top-0 z-50 flex items-center justify-center gap-2 shadow-sm"
        >
          <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
          <span>Connection lost. Reconnecting to the live allocation system...</span>
        </div>
      )}
      {children}
    </SocketContext.Provider>
  );
};

export const useSocketContext = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocketContext must be used within a SocketProvider');
  }
  return context;
};
