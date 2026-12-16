import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { createSocketClient } from '../services/socket.js';

const SocketContext = createContext({ socket: null, isConnected: false });

export function SocketProvider({ children }) {
  const { isAuthenticated, token } = useAuth();
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    // Skip establishing live WebSocket connections inside Vitest jsdom runs
    if (import.meta.env.MODE === 'test' || !isAuthenticated || !token) {
      setSocket(null);
      setIsConnected(false);
      return undefined;
    }

    const client = createSocketClient(token);
    setSocket(client);

    const handleConnect = () => setIsConnected(true);
    const handleDisconnect = () => setIsConnected(false);

    client.on('connect', handleConnect);
    client.on('disconnect', handleDisconnect);
    client.connect();

    return () => {
      client.off('connect', handleConnect);
      client.off('disconnect', handleDisconnect);
      client.disconnect();
      setIsConnected(false);
    };
  }, [isAuthenticated, token]);

  return (
    <SocketContext.Provider value={{ socket, isConnected }}>{children}</SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
