import React from 'react';

export const LoadingSpinner = ({ size = 'medium', message = 'Loading...' }) => {
  const sizeClasses = {
    small: 'spinner-sm',
    medium: 'spinner-md',
    large: 'spinner-lg'
  };

  return (
    <div className="loading-container">
      <div className={`spinner ${sizeClasses[size] || sizeClasses.medium}`} />
      {message && <span className="loading-message">{message}</span>}
    </div>
  );
};

export default LoadingSpinner;
