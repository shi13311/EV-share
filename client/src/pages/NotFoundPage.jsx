import React from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft } from 'lucide-react';

export const NotFoundPage = () => {
  return (
    <div className="not-found-page">
      <div className="not-found-card">
        <AlertCircle size={48} className="not-found-icon" />
        <h1 className="not-found-title">404 - Page Not Found</h1>
        <p className="not-found-text">
          The requested page does not exist or has been moved in the EV-Share platform.
        </p>
        <Link to="/" className="btn btn-primary">
          <ArrowLeft size={16} /> Return to Home
        </Link>
      </div>
    </div>
  );
};

export default NotFoundPage;
