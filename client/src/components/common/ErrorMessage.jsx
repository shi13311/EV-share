import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export const ErrorMessage = ({ message, onRetry }) => {
  return (
    <div className="error-banner">
      <div className="error-content">
        <AlertTriangle className="error-icon" size={20} />
        <span className="error-text">{message || 'An unexpected error occurred.'}</span>
      </div>
      {onRetry && (
        <button onClick={onRetry} className="retry-button" title="Try again">
          <RefreshCw size={14} /> Retry
        </button>
      )}
    </div>
  );
};

export default ErrorMessage;
