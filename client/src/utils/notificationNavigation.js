/**
 * Safe notification destination mapper
 * Determines internal application route based on trusted notification type and metadata
 * Prevents arbitrary client-provided URL navigation and protects against open redirect vulnerabilities.
 *
 * @param {object} notification - Notification object
 * @param {string} userRole - 'driver' | 'host' | 'admin'
 * @returns {string|null} Safe relative URL path or null
 */
export const getNotificationDestination = (notification, userRole = 'driver') => {
  if (!notification || !notification.type) return null;

  const { type, data = {} } = notification;

  switch (type) {
    case 'BOOKING_CONFIRMED':
    case 'BOOKING_COMPLETED':
      if (data.bookingId) {
        return userRole === 'host' ? `/host/bookings/${data.bookingId}` : `/driver/bookings/${data.bookingId}`;
      }
      return userRole === 'host' ? '/host/bookings' : '/driver/bookings';

    case 'BOOKING_CREATED':
      if (data.bookingId) {
        return `/host/bookings/${data.bookingId}`;
      }
      return '/host/bookings';

    case 'BOOKING_CANCELLED':
      if (data.bookingId) {
        return userRole === 'host' ? `/host/bookings/${data.bookingId}` : `/driver/bookings/${data.bookingId}`;
      }
      return userRole === 'host' ? '/host/bookings' : '/driver/bookings';

    case 'PAYMENT_SUCCESS':
    case 'PAYMENT_FAILED':
    case 'PAYMENT_REFUNDED':
    case 'PAYMENT_ACTION_REQUIRED':
      if (data.bookingId) {
        return `/driver/bookings/${data.bookingId}`;
      }
      return '/driver/bookings';

    case 'CHARGER_APPROVED':
    case 'CHARGER_REJECTED':
    case 'CHARGER_UNLISTED':
      if (data.chargerId) {
        return `/host/chargers/${data.chargerId}`;
      }
      return '/host/chargers';

    case 'REVIEW_RECEIVED':
      return '/host/reviews';

    case 'REVIEW_REPLY_RECEIVED':
      if (data.chargerId) {
        return `/driver/chargers/${data.chargerId}`;
      }
      return '/driver/bookings';

    case 'ACCOUNT_SUSPENDED':
    case 'ACCOUNT_REACTIVATED':
      return `/${userRole}/profile`;

    case 'SYSTEM':
    default:
      return null;
  }
};

/**
 * Format relative time helper for notifications
 *
 * @param {string|Date} dateInput
 * @returns {string} E.g., 'Just now', '5m ago', '2h ago', 'Yesterday', '3d ago'
 */
export const formatRelativeTime = (dateInput) => {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  const now = new Date();
  const diffInSeconds = Math.floor((now - date) / 1000);

  if (diffInSeconds < 60) {
    return 'Just now';
  }
  const diffInMinutes = Math.floor(diffInSeconds / 60);
  if (diffInMinutes < 60) {
    return `${diffInMinutes}m ago`;
  }
  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) {
    return `${diffInHours}h ago`;
  }
  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays === 1) {
    return 'Yesterday';
  }
  if (diffInDays < 7) {
    return `${diffInDays}d ago`;
  }
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};
