import React from 'react';

export const StatusBadge = ({ status }) => {
  const normalized = (status || '').toLowerCase();
  const isHealthy = normalized === 'connected' || normalized === 'up' || normalized === 'ok';

  return (
    <span className={`status-badge ${isHealthy ? 'status-healthy' : 'status-unhealthy'}`}>
      <span className="status-dot" />
      {status || 'Unknown'}
    </span>
  );
};

export default StatusBadge;
