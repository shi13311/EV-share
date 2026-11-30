import React, { useState, useEffect } from 'react';
import { Bell, CheckCheck, RefreshCw, AlertCircle } from 'lucide-react';
import { notificationService } from '../services/notificationService';
import NotificationItem from '../components/notification/NotificationItem';

export const NotificationsPage = () => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchNotifications = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await notificationService.getNotifications({
        page,
        limit: 15,
        unreadOnly
      });
      setNotifications(data.notifications || []);
      setTotalPages(data.pagination?.totalPages || 1);
      if (typeof data.unreadCount === 'number') {
        setUnreadCount(data.unreadCount);
      }
    } catch (err) {
      setError(err.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, [page, unreadOnly]);

  const handleMarkRead = async (id) => {
    try {
      await notificationService.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, readAt: new Date().toISOString() } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // Error handling
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, readAt: new Date().toISOString() }))
      );
      setUnreadCount(0);
      if (unreadOnly) {
        setNotifications([]);
      }
    } catch {
      // Error handling
    }
  };

  const handleDelete = async (id) => {
    try {
      await notificationService.deleteNotification(id);
      setNotifications((prev) => prev.filter((n) => n._id !== id));
      fetchNotifications();
    } catch {
      // Error handling
    }
  };

  return (
    <div className="container" style={{ maxWidth: '800px', margin: '2rem auto', padding: '0 1rem' }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.5rem'
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-primary, #0f172a)' }}>
            Notifications
          </h1>
          <p style={{ margin: '0.25rem 0 0', color: 'var(--text-muted, #64748b)', fontSize: '0.9rem' }}>
            Stay updated with your charging sessions, bookings, and account activity.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleMarkAllRead}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <CheckCheck size={16} />
            Mark all as read
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div
        style={{
          display: 'flex',
          gap: '0.5rem',
          borderBottom: '1px solid var(--border-color, #e2e8f0)',
          marginBottom: '1rem'
        }}
      >
        <button
          type="button"
          onClick={() => {
            setUnreadOnly(false);
            setPage(1);
          }}
          style={{
            background: 'none',
            border: 'none',
            borderBottom: !unreadOnly ? '2px solid var(--primary-color, #10b981)' : '2px solid transparent',
            color: !unreadOnly ? 'var(--primary-color, #10b981)' : 'var(--text-secondary, #64748b)',
            fontWeight: !unreadOnly ? 600 : 500,
            padding: '0.625rem 1rem',
            cursor: 'pointer',
            fontSize: '0.9rem'
          }}
        >
          All Notifications
        </button>
        <button
          type="button"
          onClick={() => {
            setUnreadOnly(true);
            setPage(1);
          }}
          style={{
            background: 'none',
            border: 'none',
            borderBottom: unreadOnly ? '2px solid var(--primary-color, #10b981)' : '2px solid transparent',
            color: unreadOnly ? 'var(--primary-color, #10b981)' : 'var(--text-secondary, #64748b)',
            fontWeight: unreadOnly ? 600 : 500,
            padding: '0.625rem 1rem',
            cursor: 'pointer',
            fontSize: '0.9rem',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          Unread
          {unreadCount > 0 && (
            <span
              style={{
                backgroundColor: '#ef4444',
                color: '#ffffff',
                fontSize: '0.7rem',
                fontWeight: 700,
                borderRadius: '10px',
                padding: '1px 6px'
              }}
            >
              {unreadCount}
            </span>
          )}
        </button>
      </div>

      {/* Main List Container */}
      <div
        className="card"
        style={{
          backgroundColor: 'var(--card-bg, #ffffff)',
          borderRadius: '12px',
          border: '1px solid var(--border-color, #e2e8f0)',
          overflow: 'hidden'
        }}
      >
        {loading ? (
          <div style={{ padding: '4rem 1rem', textAlign: 'center', color: 'var(--text-muted, #64748b)' }}>
            <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 0.75rem', opacity: 0.6 }} />
            <p style={{ margin: 0 }}>Loading notifications...</p>
          </div>
        ) : error ? (
          <div style={{ padding: '3rem 1.5rem', textAlign: 'center' }}>
            <AlertCircle size={32} style={{ color: '#ef4444', margin: '0 auto 0.75rem' }} />
            <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.1rem' }}>Unable to load notifications</h3>
            <p style={{ color: 'var(--text-muted, #64748b)', margin: '0 0 1rem', fontSize: '0.875rem' }}>{error}</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={fetchNotifications}>
              Retry
            </button>
          </div>
        ) : notifications.length === 0 ? (
          <div style={{ padding: '4rem 1.5rem', textAlign: 'center', color: 'var(--text-muted, #64748b)' }}>
            <Bell size={40} style={{ margin: '0 auto 1rem', opacity: 0.3 }} />
            <h3 style={{ margin: '0 0 0.25rem', fontSize: '1.1rem', color: 'var(--text-primary, #0f172a)' }}>
              No notifications yet
            </h3>
            <p style={{ margin: 0, fontSize: '0.875rem' }}>
              {unreadOnly
                ? "You don't have any unread notifications."
                : "You'll be notified when bookings, payments, or updates occur."}
            </p>
          </div>
        ) : (
          <div>
            {notifications.map((notification) => (
              <NotificationItem
                key={notification._id}
                notification={notification}
                onMarkRead={handleMarkRead}
                onDelete={handleDelete}
                compact={false}
              />
            ))}
          </div>
        )}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && !loading && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: '1.25rem'
          }}
        >
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted, #64748b)' }}>
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
};

export default NotificationsPage;
