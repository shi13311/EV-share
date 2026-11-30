import React from 'react';
import { Link } from 'react-router-dom';
import { Zap, Shield, CheckCircle2, Lock } from 'lucide-react';
import { APP_NAME } from '../utils/constants';

export const Footer = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="footer" role="contentinfo">
      <div className="footer-container">
        <div className="footer-top">
          <div className="footer-col brand-col">
            <div className="footer-brand">
              <div className="brand-logo-badge" style={{ width: '32px', height: '32px' }}>
                <Zap size={18} className="brand-icon" />
              </div>
              <span className="brand-title">{APP_NAME}</span>
            </div>
            <p className="footer-desc">
              Empowering electric mobility with peer-to-peer EV charging. Connect drivers with verified residential and private charger hosts for sustainable, affordable, and accessible journeys.
            </p>
          </div>

          <div className="footer-col">
            <h4 className="footer-heading">For Drivers</h4>
            <ul className="footer-links">
              <li><Link to="/login" state={{ from: '/driver/chargers' }}>Find Nearby Stations</Link></li>
              <li><Link to="/register">Create Driver Account</Link></li>
              <li><Link to="/login">Manage Reservations</Link></li>
              <li><span>Transparent Tariffs</span></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4 className="footer-heading">For Hosts</h4>
            <ul className="footer-links">
              <li><Link to="/login" state={{ from: '/host/chargers/new', role: 'host' }}>List a Charger</Link></li>
              <li><Link to="/register">Register as Host</Link></li>
              <li><span>Availability Scheduler</span></li>
              <li><span>Host Earnings & Payouts</span></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4 className="footer-heading">Trust & Security</h4>
            <ul className="footer-links">
              <li><span>Verified Charger Listings</span></li>
              <li><span>Role-Based Access Control</span></li>
              <li><span>Secure Payment Gateways</span></li>
              <li><span>Platform Audit Protection</span></li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <p>© {currentYear} {APP_NAME}. Smart, sustainable peer-to-peer charging marketplace.</p>
          <div className="footer-bottom-badge">
            <Shield size={14} /> Verified & Concurrency Protected Platform
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
