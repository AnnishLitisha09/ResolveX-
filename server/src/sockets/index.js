import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { RevokedToken } from '../models/RevokedToken.model.js';
import { User } from '../models/User.model.js';
import { verifyAccessToken } from '../utils/token.util.js';

let ioInstance = null;

export function initSocketServer(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.ALLOWED_ORIGINS,
      credentials: true,
      methods: ['GET', 'POST'],
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token || typeof token !== 'string') {
        return next(new Error('Authentication required'));
      }

      const decoded = verifyAccessToken(token.trim());
      if (decoded.jti) {
        const isRevoked = await RevokedToken.exists({ jti: decoded.jti });
        if (isRevoked) {
          return next(new Error('Token revoked'));
        }
      }

      const user = await User.findById(decoded.sub);
      if (!user || !user.isActive) {
        return next(new Error('User unauthorized'));
      }

      socket.user = user;
      return next();
    } catch {
      return next(new Error('Invalid authentication token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const userId = socket.user._id.toString();
    socket.join(`user:${userId}`);
    socket.join(`role:${socket.user.role}`);

    if (env.NODE_ENV !== 'test') {
      console.info(`[Socket] Authenticated client connected: ${socket.id} (${socket.user.role})`);
    }

    socket.on('incident:join', (incidentId) => {
      if (typeof incidentId === 'string' && incidentId.trim()) {
        socket.join(`incident:${incidentId.trim()}`);
      }
    });

    socket.on('incident:leave', (incidentId) => {
      if (typeof incidentId === 'string' && incidentId.trim()) {
        socket.leave(`incident:${incidentId.trim()}`);
      }
    });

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

export function emitIncidentEvent(eventName, { incident, ...extra } = {}) {
  if (!ioInstance || !incident) {
    return;
  }

  const incidentId = incident._id?.toString();
  const citizenId =
    incident.citizenId?._id?.toString() || incident.citizenId?.toString() || null;
  const workerId =
    incident.assignedWorkerId?._id?.toString() || incident.assignedWorkerId?.toString() || null;

  const targetRooms = new Set(['role:DEPARTMENT_ADMIN']);
  if (incidentId) targetRooms.add(`incident:${incidentId}`);
  if (citizenId) targetRooms.add(`user:${citizenId}`);
  if (workerId) targetRooms.add(`user:${workerId}`);

  let broadcaster = ioInstance;
  for (const room of targetRooms) {
    broadcaster = broadcaster.to(room);
  }

  broadcaster.emit(eventName, {
    incident,
    ...extra,
  });
}
