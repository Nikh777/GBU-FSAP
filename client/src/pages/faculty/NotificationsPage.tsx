import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api/client';
import { Notification } from '../../types';
import { Button } from '../../components/common/Button';
import { Bell, Check, Clock } from 'lucide-react';

export const NotificationsPage: React.FC = () => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchNotifications = async () => {
    try {
      const res = await apiClient.get('/notifications');
      if (res.data.success) {
        setNotifications(res.data.notifications);
      }
    } catch (err) {
      console.error('[Fetch Notifications Error]:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const handleMarkAllRead = async () => {
    try {
      await apiClient.post('/notifications/mark-all-read');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (err) {
      console.error('[Mark Read Error]:', err);
    }
  };

  const handleMarkSingleRead = async (id: string) => {
    try {
      await apiClient.patch(`/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
    } catch (err) {
      console.error('[Mark Single Read Error]:', err);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-editorial font-bold text-[#1A1A1A]">Notifications</h1>
          <p className="text-xs text-[#525252] mt-0.5">
            System updates, window notifications, and replies from the administration.
          </p>
        </div>

        {notifications.some((n) => !n.isRead) && (
          <Button variant="secondary" size="sm" onClick={handleMarkAllRead}>
            Mark All as Read
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="p-8 text-center bg-white border border-[#E5E5E5] rounded-xs text-xs text-[#737373]">
          Loading notifications...
        </div>
      ) : notifications.length === 0 ? (
        <div className="p-12 text-center bg-white border border-[#E5E5E5] rounded-xs shadow-xs">
          <Bell className="w-10 h-10 text-[#A8A29E] mx-auto mb-2" />
          <h3 className="text-sm font-semibold text-[#1A1A1A]">No Notifications</h3>
          <p className="text-xs text-[#737373] mt-1">You're completely caught up.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <div
              key={n._id}
              onClick={() => !n.isRead && handleMarkSingleRead(n._id)}
              className={`p-4 rounded-xs border transition-colors flex items-start justify-between gap-4 cursor-pointer shadow-xs ${
                n.isRead ? 'bg-white border-[#E5E5E5]' : 'bg-gbu-maroon-50/40 border-gbu-maroon-200'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {!n.isRead && <span className="w-2 h-2 rounded-full bg-gbu-maroon shrink-0" />}
                  <h4 className="text-xs font-bold text-[#1A1A1A]">{n.title}</h4>
                </div>
                <p className="text-xs text-[#525252]">{n.message}</p>
                <span className="text-[11px] text-[#737373] block font-mono mt-1">{n.createdAtIST}</span>
              </div>

              {!n.isRead && (
                <span className="text-[10px] font-semibold text-gbu-maroon bg-white border border-gbu-maroon-200 px-2 py-0.5 rounded-xs shrink-0">
                  New
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
