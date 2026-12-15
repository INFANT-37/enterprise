import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Clock, RefreshCw } from 'lucide-react';
import dayjs from 'dayjs';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { EmptyState } from '../components/UI';

export default function NotificationsPage() {
  const { setUnreadCount, socket } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [scanMsg, setScanMsg] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/system/notifications', {
        params: { unreadOnly: unreadOnly ? 'true' : undefined },
      });
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [unreadOnly]);

  useEffect(() => {
    if (!socket) return;
    const handler = () => load();
    socket.on('notification:new', handler);
    return () => socket.off('notification:new', handler);
  }, [socket]);

  const markRead = async (n) => {
    if (!n.isRead) {
      await api.patch(`/system/notifications/${n._id}/read`);
      load();
    }
    if (n.link) navigate(n.link);
  };

  const markAllRead = async () => {
    await api.patch('/system/notifications/read-all');
    load();
  };

  const scanDeadlines = async () => {
    const { data } = await api.post('/system/notifications/check-deadlines');
    setScanMsg(data.message);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Bell className="w-6 h-6 text-indigo-600" /> Real-Time Notification Center
          </h1>
          <p className="text-sm text-slate-500">
            Live Socket.IO alerts for task assignments, deadlines, approvals, and schedule revisions
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={scanDeadlines}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Clock className="w-3.5 h-3.5" /> Scan Approaching/Overdue Deadlines
          </button>
          <button
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
          >
            <CheckCheck className="w-3.5 h-3.5" /> Mark All Read
          </button>
        </div>
      </div>

      {scanMsg && (
        <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-800 font-medium">
          {scanMsg}
        </div>
      )}

      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          <button
            onClick={() => setUnreadOnly(false)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              !unreadOnly ? 'bg-slate-900 text-white' : 'bg-white border text-slate-600'
            }`}
          >
            All History
          </button>
          <button
            onClick={() => setUnreadOnly(true)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              unreadOnly ? 'bg-slate-900 text-white' : 'bg-white border text-slate-600'
            }`}
          >
            Unread Only
          </button>
        </div>
        <button onClick={load} className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {loading ? (
        <div className="h-48 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="You're all caught up"
          description="Real-time alerts will appear here immediately as studio activity occurs."
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
          {notifications.map((n) => (
            <div
              key={n._id}
              onClick={() => markRead(n)}
              className={`p-4 flex items-start justify-between gap-4 cursor-pointer transition-colors ${
                n.isRead ? 'bg-white hover:bg-slate-50' : 'bg-indigo-50/50 hover:bg-indigo-50'
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${
                    n.isRead ? 'bg-slate-300' : 'bg-indigo-600'
                  }`}
                />
                <div>
                  <div className="text-xs font-bold text-slate-900">{n.title}</div>
                  <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    {dayjs(n.createdAt).format('MMM D, YYYY HH:mm')} • {n.type.replace(/_/g, ' ')}
                  </span>
                </div>
              </div>
              {!n.isRead && (
                <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[10px] font-bold shrink-0">
                  NEW
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
