import { useEffect } from 'react';
import { APP_NAME } from '../utils/constants';

/**
 * Custom hook to dynamically manage document title
 *
 * @param {string} title - Page title prefix
 * @param {boolean} [includeAppName=true] - Whether to append " | EV-Share"
 */
export const useDocumentTitle = (title, includeAppName = true) => {
  useEffect(() => {
    const prevTitle = document.title;
    if (title) {
      document.title = includeAppName ? `${title} | ${APP_NAME}` : title;
    }
    return () => {
      document.title = prevTitle;
    };
  }, [title, includeAppName]);
};

export default useDocumentTitle;
