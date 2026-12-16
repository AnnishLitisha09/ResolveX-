import mongoose from 'mongoose';
import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { ROLES } from '../config/roles.js';
import { Assignment } from '../models/Assignment.model.js';
import { Incident } from '../models/Incident.model.js';
import { Report } from '../models/Report.model.js';
import { RevokedToken } from '../models/RevokedToken.model.js';
import { User } from '../models/User.model.js';
import { verifyAccessToken } from '../utils/token.util.js';

let ioInstance = null;

async function canUserAccessIncidentRoom(user, incidentId) {
  if (!mongoose.Types.ObjectId.isValid(incidentId)) {
    return false;
  }

  if (user.role === ROLES.DEPARTMENT_ADMIN) {
    return Boolean(await Incident.exists({ _id: incidentId }));
  }

  if (user.role === ROLES.CITIZEN) {
    const [isOwner, hasReport] = await Promise.all([
      Incident.exists({ _id: incidentId, citizenId: user._id }),
      Report.exists({ incidentId, citizenId: user._id }),
    ]);
    return Boolean(isOwner || hasReport);
  }

  if (user.role === ROLES.FIELD_WORKER) {
    const [isAssignedOnIncident, hasAssignment] = await Promise.all([
      Incident.exists({ _id: incidentId, assignedWorkerId: user._id }),
      Assignment.exists({ incidentId, workerId: user._id }),
    ]);
    return Boolean(isAssignedOnIncident || hasAssignment);
  }

  return false;
}

/**
 * Strips sensitive personal contact details (email, phone, passwordHash) from
 * Socket.IO broadcasts while preserving operational fields.
 */
export function sanitizeIncidentForBroadcast(incident) {
  if (!incident) return null;
  const raw = typeof incident.toObject === 'function' ? incident.toObject() : { ...incident };

  return {
    _id: raw._id?.toString(),
    title: raw.title,
    category: raw.category,
    status: raw.status,
    priorityLevel: raw.priorityLevel,
    priorityScore: raw.priorityScore,
    reportCount: raw.reportCount,
    slaDeadline: raw.slaDeadline,
    isOverdue: Boolean(raw.isOverdue),
    escalationLevel: raw.escalationLevel ?? 0,
    location: raw.location
      ? {
          address: raw.location.address,
          latitude: raw.location.latitude,
          longitude: raw.location.longitude,
        }
      : null,
    citizenId: raw.citizenId?._id?.toString() || raw.citizenId?.toString() || null,
    assignedWorkerId:
      raw.assignedWorkerId?._id?.toString() || raw.assignedWorkerId?.toString() || null,
    assignedWorkerName: raw.assignedWorkerId?.fullName || null,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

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

    socket.on('incident:join', async (incidentId, ack) => {
      try {
        if (typeof incidentId !== 'string' || !incidentId.trim()) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Invalid incident ID' });
          return;
        }

        const trimmedId = incidentId.trim();
        const allowed = await canUserAccessIncidentRoom(socket.user, trimmedId);
        if (!allowed) {
          socket.emit('error:unauthorized', {
            message: 'You are not authorized to subscribe to this incident room',
            incidentId: trimmedId,
          });
          if (typeof ack === 'function') {
            ack({ ok: false, error: 'Unauthorized room access' });
          }
          return;
        }

        socket.join(`incident:${trimmedId}`);
        if (typeof ack === 'function') ack({ ok: true, incidentId: trimmedId });
      } catch {
        if (typeof ack === 'function') ack({ ok: false, error: 'Failed to join incident room' });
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

  const safeIncident = sanitizeIncidentForBroadcast(incident);
  const incidentId = safeIncident?._id;
  const citizenId = safeIncident?.citizenId;
  const workerId = safeIncident?.assignedWorkerId;

  const targetRooms = new Set(['role:DEPARTMENT_ADMIN']);
  if (incidentId) targetRooms.add(`incident:${incidentId}`);
  if (citizenId) targetRooms.add(`user:${citizenId}`);
  if (workerId) targetRooms.add(`user:${workerId}`);

  if (extra.extraWorkerId) {
    targetRooms.add(`user:${extra.extraWorkerId.toString()}`);
  }

  let broadcaster = ioInstance;
  for (const room of targetRooms) {
    broadcaster = broadcaster.to(room);
  }

  const payload = {
    incident: safeIncident,
    ...(extra.assignmentId ? { assignmentId: extra.assignmentId.toString() } : {}),
    ...(extra.assignmentStatus ? { assignmentStatus: extra.assignmentStatus } : {}),
  };

  broadcaster.emit(eventName, payload);
  broadcaster.emit('dashboard:refresh', {
    reason: eventName,
    incidentId,
    timestamp: new Date().toISOString(),
  });
}

export function emitDashboardRefresh(meta = {}) {
  if (!ioInstance) {
    return;
  }
  ioInstance.to('role:DEPARTMENT_ADMIN').emit('dashboard:refresh', {
    reason: meta.reason || 'update',
    timestamp: new Date().toISOString(),
  });
}

export function emitNotificationEvent(recipientId, notification) {
  if (!ioInstance || !recipientId || !notification) {
    return;
  }
  const safeNotification =
    typeof notification.toJSON === 'function' ? notification.toJSON() : notification;
  ioInstance.to(`user:${recipientId.toString()}`).emit('notification:new', {
    notification: safeNotification,
  });
}
