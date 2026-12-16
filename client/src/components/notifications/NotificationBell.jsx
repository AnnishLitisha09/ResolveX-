import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSocket } from '../../context/SocketContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/notificationService.js';
import { ROLES } from '../../utils/constants.js';
import { formatTimestamp } from '../../utils/formatters.js';

export function NotificationBell() {
  const { user, isAuthenticated } = useAuth();
  const { socket } = useSocket();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  const loadNotifications = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const response = await fetchNotifications({ limit: 15 });
      setNotifications(response.data?.notifications ?? []);
      setUnreadCount(response.data?.unreadCount ?? 0);
    } catch {
      // Non-blocking in navbar
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      loadNotifications();
    } else {
      setNotifications([]);
      setUnreadCount(0);
    }
  }, [isAuthenticated, loadNotifications]);

  useEffect(() => {
    if (!socket) return undefined;

    const handleNewNotification = (payload) => {
      const incoming = payload?.notification;
      if (!incoming) return;
      setNotifications((prev) => {
        if (prev.some((n) => n._id === incoming._id)) return prev;
        return [incoming, ...prev].slice(0, 20);
      });
      setUnreadCount((prev) => prev + 1);
      showToast({
        type: 'info',
        title: incoming.title,
        message: incoming.message,
      });
    };

    const handleReconnect = () => {
      loadNotifications();
    };

    socket.on('notification:new', handleNewNotification);
    socket.on('connect', handleReconnect);

    return () => {
      socket.off('notification:new', handleNewNotification);
      socket.off('connect', handleReconnect);
    };
  }, [socket, loadNotifications, showToast]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!isAuthenticated) {
    return null;
  }

  const handleNotificationClick = async (item) => {
    if (!item.isRead) {
      try {
        const res = await markNotificationRead(item._id);
        setNotifications((prev) =>
          prev.map((entry) => (entry._id === item._id ? { ...entry, isRead: true } : entry))
        );
        setUnreadCount(res.data?.unreadCount ?? Math.max(0, unreadCount - 1));
      } catch {
        // Best-effort mark read
      }
    }

    setIsOpen(false);
    if (user?.role === ROLES.FIELD_WORKER && item.relatedAssignmentId) {
      navigate(`/worker/tasks/${item.relatedAssignmentId}`);
    } else if (item.relatedIncidentId) {
      const prefix =
        user?.role === ROLES.DEPARTMENT_ADMIN
          ? '/admin/incidents'
          : user?.role === ROLES.FIELD_WORKER
            ? '/worker/incidents'
            : '/citizen/incidents';
      navigate(`${prefix}/${item.relatedIncidentId}`);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setNotifications((prev) => prev.map((entry) => ({ ...entry, isRead: true })));
      setUnreadCount(0);
    } catch {
      showToast({ type: 'error', title: 'Error', message: 'Could not mark notifications read.' });
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label="Open notifications"
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 ? (
          <span
            data-testid="unread-notification-badge"
            className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>

      {isOpen ? (
        <div className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <span className="text-sm font-semibold text-slate-900">
              Notifications ({unreadCount} unread)
            </span>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            ) : null}
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-slate-500">
                No notifications yet.
              </p>
            ) : (
              notifications.map((item) => (
                <button
                  key={item._id}
                  type="button"
                  onClick={() => handleNotificationClick(item)}
                  className={`block w-full px-4 py-3 text-left transition hover:bg-slate-50 ${
                    item.isRead ? 'bg-white' : 'bg-indigo-50/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                    {!item.isRead ? (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-indigo-600" />
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{item.message}</p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {formatTimestamp(item.createdAt)}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
