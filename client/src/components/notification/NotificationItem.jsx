import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Zap,
  CreditCard,
  Star,
  CheckCircle,
  AlertTriangle,
  Info,
  Shield,
  Trash2,
  Check
} from 'lucide-react';
import { getNotificationDestination, formatRelativeTime } from '../../utils/notificationNavigation';
import { useAuth } from '../../context';

/**
 * Get icon and color scheme based on notification type
 */
const getNotificationVisuals = (type) => {
  switch (type) {
    case 'BOOKING_CREATED':
    case 'BOOKING_CONFIRMED':
    case 'BOOKING_COMPLETED':
      return {
        icon: <Zap size={16} className="text-emerald-500" />,
        badgeBg: '#ecfdf5',
        badgeColor: '#10b981'
      };

    case 'BOOKING_CANCELLED':
      return {
        icon: <AlertTriangle size={16} className="text-rose-500" />,
        badgeBg: '#fff1f2',
        badgeColor: '#f43f5e'
      };

    case 'PAYMENT_SUCCESS':
      return {
        icon: <CheckCircle size={16} className="text-emerald-500" />,
        badgeBg: '#ecfdf5',
        badgeColor: '#10b981'
      };

    case 'PAYMENT_FAILED':
    case 'PAYMENT_ACTION_REQUIRED':
      return {
        icon: <CreditCard size={16} className="text-rose-500" />,
        badgeBg: '#fff1f2',
        badgeColor: '#f43f5e'
      };

    case 'PAYMENT_REFUNDED':
      return {
        icon: <CreditCard size={16} className="text-amber-500" />,
        badgeBg: '#fef3c7',
        badgeColor: '#d97706'
      };

    case 'CHARGER_APPROVED':
      return {
        icon: <CheckCircle size={16} className="text-emerald-500" />,
        badgeBg: '#ecfdf5',
        badgeColor: '#10b981'
      };

    case 'CHARGER_REJECTED':
    case 'CHARGER_UNLISTED':
      return {
        icon: <AlertTriangle size={16} className="text-amber-500" />,
        badgeBg: '#fef3c7',
        badgeColor: '#d97706'
      };

    case 'REVIEW_RECEIVED':
    case 'REVIEW_REPLY_RECEIVED':
      return {
        icon: <Star size={16} className="text-amber-500" />,
        badgeBg: '#fef9c3',
        badgeColor: '#ca8a04'
      };

    case 'ACCOUNT_SUSPENDED':
    case 'ACCOUNT_REACTIVATED':
      return {
        icon: <Shield size={16} className="text-indigo-500" />,
        badgeBg: '#e0e7ff',
        badgeColor: '#4f46e5'
      };

    case 'SYSTEM':
    default:
      return {
        icon: <Info size={16} className="text-sky-500" />,
        badgeBg: '#f0f9ff',
        badgeColor: '#0284c7'
      };
  }
};

export const NotificationItem = ({
  notification,
  onMarkRead,
  onDelete,
  onCloseDropdown,
  compact = false
}) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const visuals = getNotificationVisuals(notification.type);
  const isUnread = !notification.readAt;

  const handleClick = (e) => {
    // If clicked on an action button, do not trigger navigation
    if (e.target.closest('button')) return;

    if (isUnread && onMarkRead) {
      onMarkRead(notification._id);
    }

    const dest = getNotificationDestination(notification, user?.role);
    if (dest) {
      if (onCloseDropdown) onCloseDropdown();
      navigate(dest);
    }
  };

  return (
    <div
      onClick={handleClick}
      className={`notification-item ${isUnread ? 'unread' : 'read'} ${compact ? 'compact' : ''}`}
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '0.75rem',
        padding: compact ? '0.75rem 1rem' : '1rem 1.25rem',
        borderBottom: '1px solid var(--border-color, #e2e8f0)',
        backgroundColor: isUnread ? 'var(--highlight-bg, #f0fdf4)' : 'transparent',
        cursor: 'pointer',
        transition: 'background-color 0.15s ease',
        position: 'relative'
      }}
    >
      {/* Icon Badge */}
      <div
        style={{
          width: '32px',
          height: '32px',
          borderRadius: '8px',
          backgroundColor: visuals.badgeBg,
          color: visuals.badgeColor,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          marginTop: '2px'
        }}
      >
        {visuals.icon}
      </div>

      {/* Content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
          <h4
            style={{
              margin: 0,
              fontSize: compact ? '0.875rem' : '0.95rem',
              fontWeight: isUnread ? 600 : 500,
              color: 'var(--text-primary, #0f172a)',
              lineHeight: 1.3
            }}
          >
            {notification.title}
          </h4>
          <span
            style={{
              fontSize: '0.75rem',
              color: 'var(--text-muted, #64748b)',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            {formatRelativeTime(notification.createdAt)}
          </span>
        </div>

        <p
          style={{
            margin: '0.25rem 0 0 0',
            fontSize: compact ? '0.8rem' : '0.875rem',
            color: 'var(--text-secondary, #475569)',
            lineHeight: 1.4,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            display: '-webkit-box',
            WebkitLineClamp: compact ? 2 : 3,
            WebkitBoxOrient: 'vertical'
          }}
        >
          {notification.message}
        </p>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
        {isUnread && onMarkRead && (
          <button
            type="button"
            className="btn-icon"
            onClick={(e) => {
              e.stopPropagation();
              onMarkRead(notification._id);
            }}
            title="Mark as read"
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-muted, #64748b)',
              padding: '4px',
              borderRadius: '4px'
            }}
          >
            <Check size={14} />
          </button>
        )}

        {onDelete && (
          <button
            type="button"
            className="btn-icon"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(notification._id);
            }}
            title="Delete notification"
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-muted, #94a3b8)',
              padding: '4px',
              borderRadius: '4px'
            }}
          >
            <Trash2 size={14} />
          </button>
        )}

        {isUnread && (
          <span
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: '#10b981',
              flexShrink: 0,
              marginLeft: '2px'
            }}
          />
        )}
      </div>
    </div>
  );
};

export default NotificationItem;
