import {
  getUnreadNotificationCount,
  listUserNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../services/notification.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getNotifications = asyncHandler(async (req, res) => {
  const result = await listUserNotifications(req.user._id, req.query);
  res.status(200).json(new ApiResponse(200, result, 'Notifications retrieved successfully'));
});

export const getUnreadCount = asyncHandler(async (req, res) => {
  const result = await getUnreadNotificationCount(req.user._id);
  res.status(200).json(new ApiResponse(200, result, 'Unread notification count retrieved'));
});

export const markAsRead = asyncHandler(async (req, res) => {
  const result = await markNotificationAsRead(req.params.id, req.user._id);
  res.status(200).json(new ApiResponse(200, result, 'Notification marked as read'));
});

export const markAllAsRead = asyncHandler(async (req, res) => {
  const result = await markAllNotificationsAsRead(req.user._id);
  res.status(200).json(new ApiResponse(200, result, 'All notifications marked as read'));
});
