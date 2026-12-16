import { io } from 'socket.io-client';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '';
const derivedSocketUrl = apiBaseUrl.startsWith('http')
  ? apiBaseUrl.replace(/\/api\/?$/, '')
  : 'http://localhost:5000';
const socketUrl = import.meta.env.VITE_SOCKET_URL || derivedSocketUrl;

export function createSocketClient(token) {
  return io(socketUrl, {
    autoConnect: false,
    withCredentials: true,
    transports: ['websocket', 'polling'],
    auth: token ? { token } : {},
  });
}
