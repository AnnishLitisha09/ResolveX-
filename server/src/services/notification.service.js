import { ROLES } from '../config/roles.js';
import { Notification } from '../models/Notification.model.js';
import { User } from '../models/User.model.js';
import { emitNotificationEvent } from '../sockets/index.js';
import { ApiError } from '../utils/ApiError.js';

export async function createAndEmitNotification({
  recipientId,
  type,
  title,
  message,
  relatedIncidentId = null,
  relatedAssignmentId = null,
}) {
  if (!recipientId) {
    return null;
  }

  const notification = await Notification.create({
    recipientId,
    type,
    title,
    message,
    relatedIncidentId,
    relatedAssignmentId,
  });

  emitNotificationEvent(recipientId, notification);
  return notification;
}

export async function notifyAdmins({
  type,
  title,
  message,
  relatedIncidentId = null,
  relatedAssignmentId = null,
}) {
  const admins = await User.find({ role: ROLES.DEPARTMENT_ADMIN, isActive: true }).select('_id');
  if (admins.length === 0) {
    return [];
  }

  const docs = await Notification.insertMany(
    admins.map((admin) => ({
      recipientId: admin._id,
      type,
      title,
      message,
      relatedIncidentId,
      relatedAssignmentId,
    }))
  );

  for (const notification of docs) {
    emitNotificationEvent(notification.recipientId, notification);
  }

  return docs;
}

export async function listUserNotifications(userId, { page = 1, limit = 20 } = {}) {
  const skip = (page - 1) * limit;

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find({ recipientId: userId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Notification.countDocuments({ recipientId: userId }),
    Notification.countDocuments({ recipientId: userId, isRead: false }),
  ]);

  return {
    notifications,
    unreadCount,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getUnreadNotificationCount(userId) {
  const unreadCount = await Notification.countDocuments({ recipientId: userId, isRead: false });
  return { unreadCount };
}

export async function markNotificationAsRead(notificationId, userId) {
  const notification = await Notification.findById(notificationId);
  if (!notification) {
    throw new ApiError(404, 'Notification not found');
  }

  if (!notification.recipientId.equals(userId)) {
    throw new ApiError(403, 'You do not have permission to update this notification');
  }

  if (!notification.isRead) {
    notification.isRead = true;
    await notification.save();
  }

  const unreadCount = await Notification.countDocuments({ recipientId: userId, isRead: false });
  return { notification, unreadCount };
}

export async function markAllNotificationsAsRead(userId) {
  const result = await Notification.updateMany(
    { recipientId: userId, isRead: false },
    { $set: { isRead: true } }
  );

  return {
    modifiedCount: result.modifiedCount || 0,
    unreadCount: 0,
  };
}
