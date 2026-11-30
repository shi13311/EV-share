import { useState, useEffect, useCallback } from 'react';
import { healthService } from '../services';

/**
 * Custom hook to monitor backend server & service connectivity
 */
export const useHealthCheck = (pollIntervalMs = null) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const checkHealth = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await healthService.getHealth();
      setData(res);
    } catch (err) {
      setError(err.message || 'Unable to connect to EV-Share backend service');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();

    if (pollIntervalMs && pollIntervalMs > 0) {
      const interval = setInterval(checkHealth, pollIntervalMs);
      return () => clearInterval(interval);
    }
  }, [checkHealth, pollIntervalMs]);

  return { data, loading, error, refetch: checkHealth };
};
