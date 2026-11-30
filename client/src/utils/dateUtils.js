/**
 * Date and Time utilities for EV-Share
 * Ensures proper local timezone conversion without UTC date shifts
 */

/**
 * Format a Date object to YYYY-MM-DD in local system timezone (avoiding UTC offset day shifts)
 * @param {Date|string|number} [d=new Date()]
 * @returns {string} 'YYYY-MM-DD'
 */
export const getLocalDateString = (d = new Date()) => {
  const dateObj = d instanceof Date ? d : new Date(d);
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Get tomorrow's date string in YYYY-MM-DD format (local timezone)
 * @returns {string} 'YYYY-MM-DD'
 */
export const getLocalTomorrowString = () => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return getLocalDateString(tomorrow);
};
