import { Server } from 'socket.io';
import { env } from '../config/env.js';

let ioInstance = null;

export function initSocketServer(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.ALLOWED_ORIGINS,
      credentials: true,
      methods: ['GET', 'POST'],
    },
  });

  ioInstance.on('connection', (socket) => {
    if (env.NODE_ENV !== 'test') {
      console.info(`[Socket] Client connected: ${socket.id}`);
    }

    socket.on('disconnect', (reason) => {
      if (env.NODE_ENV !== 'test') {
        console.info(`[Socket] Client disconnected: ${socket.id} (${reason})`);
      }
    });
  });

  return ioInstance;
}

export function getSocketServer() {
  return ioInstance;
}
