import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Zap,
  MapPin,
  Calendar,
  ShieldCheck,
  CheckCircle2,
  Search,
  Compass,
  ArrowRight,
  BatteryCharging,
  Clock,
  Lock,
  DollarSign
} from 'lucide-react';
import { useAuth } from '../context';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { CONNECTOR_TYPES, CHARGING_SPEEDS } from '../utils/constants';

export const HomePage = () => {
  useDocumentTitle('Peer-to-Peer EV Charging Marketplace');
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();

  // Search entry point state
  const [cityInput, setCityInput] = useState('');
  const [connectorType, setConnectorType] = useState('');
  const [chargingSpeed, setChargingSpeed] = useState('');
  const [geoLocating, setGeoLocating] = useState(false);

  // Navigate to discovery with selected search parameters
  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (cityInput.trim()) params.append('city', cityInput.trim());
    if (connectorType) params.append('connectorType', connectorType);
    if (chargingSpeed) params.append('chargingSpeed', chargingSpeed);

    const queryString = params.toString() ? `?${params.toString()}` : '';
    const targetUrl = `/driver/chargers${queryString}`;

    if (isAuthenticated) {
      navigate(user?.role === 'host' ? '/host/chargers' : targetUrl);
    } else {
      navigate('/login', { state: { from: targetUrl } });
    }
  };

  // One-click GPS location detection
  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    setGeoLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGeoLocating(false);
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const targetUrl = `/driver/chargers?lat=${lat}&lng=${lng}&loc=Current+Location`;
        if (isAuthenticated) {
          navigate(user?.role === 'host' ? '/host/chargers' : targetUrl);
        } else {
          navigate('/login', { state: { from: targetUrl } });
        }
      },
      () => {
        setGeoLocating(false);
        // Fallback: navigate directly to discovery page
        const targetUrl = '/driver/chargers';
        if (isAuthenticated) {
          navigate(user?.role === 'host' ? '/host/chargers' : targetUrl);
        } else {
          navigate('/login', { state: { from: targetUrl } });
        }
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  return (
    <div className="home-page">
      {/* Hero Section */}
      <section className="hero-section" aria-label="Introduction and Search">
        <div className="hero-container">
          <div className="hero-content-split">
            {/* Left Column: Heading, Value Prop, and Search Form */}
            <div className="hero-text-block">
              <div className="hero-badge">
                <Zap size={15} className="hero-badge-icon" />
                <span>Verified Peer-to-Peer EV Network</span>
              </div>

              <h1 className="hero-title">
                Reliable EV Charging, <br />
                <span className="text-gradient-emerald">Everywhere You Travel</span>
              </h1>

              <p className="hero-description">
                Connect with private charger hosts in your neighbourhood and along your travel routes.
                Reserve verified charging slots in advance, unlock fair transparent pricing, and avoid range anxiety.
              </p>

              {/* Useful Charger Search Entry Point */}
              <div className="hero-search-card">
                <form onSubmit={handleSearchSubmit} className="hero-search-form" role="search" aria-label="Search EV chargers">
                  <div className="hero-search-inputs-grid">
                    {/* Location or City */}
                    <div className="search-field-group">
                      <label htmlFor="hero-city-input" className="search-field-label">
                        <MapPin size={14} className="text-primary" /> Location / City
                      </label>
                      <input
                        id="hero-city-input"
                        type="text"
                        placeholder="e.g. Connaught Place, Whitefield..."
                        value={cityInput}
                        onChange={(e) => setCityInput(e.target.value)}
                        className="hero-search-input"
                      />
                    </div>

                    {/* Connector Type */}
                    <div className="search-field-group">
                      <label htmlFor="hero-connector-select" className="search-field-label">
                        <BatteryCharging size={14} className="text-primary" /> Connector
                      </label>
                      <select
                        id="hero-connector-select"
                        value={connectorType}
                        onChange={(e) => setConnectorType(e.target.value)}
                        className="hero-search-select"
                      >
                        <option value="">All Connectors</option>
                        {CONNECTOR_TYPES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.value === 'TYPE_2' ? 'Type 2 (IEC AC)' : c.value === 'CCS2' ? 'CCS2 (DC Fast)' : c.value === 'GB_T' ? 'GB/T Standard' : c.value}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Speed Tier */}
                    <div className="search-field-group">
                      <label htmlFor="hero-speed-select" className="search-field-label">
                        <Zap size={14} className="text-primary" /> Speed Tier
                      </label>
                      <select
                        id="hero-speed-select"
                        value={chargingSpeed}
                        onChange={(e) => setChargingSpeed(e.target.value)}
                        className="hero-search-select"
                      >
                        <option value="">Any Speed</option>
                        {CHARGING_SPEEDS.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.value === 'RAPID' ? 'Rapid (50 kW+)' : s.value === 'FAST' ? 'Fast (7.4 – 22 kW)' : s.value === 'NORMAL' ? 'Normal (3.3 – 7.4 kW)' : 'Slow (< 3.3 kW)'}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="hero-search-actions-row">
                    <button
                      type="button"
                      onClick={handleUseMyLocation}
                      disabled={geoLocating}
                      className="btn btn-outline btn-sm hero-gps-btn"
                      title="Locate stations near my current GPS position"
                    >
                      <Compass size={15} className={geoLocating ? 'icon-spin' : ''} />
                      <span>{geoLocating ? 'Detecting GPS...' : 'Use My Location'}</span>
                    </button>

                    <button type="submit" className="btn btn-primary btn-md hero-submit-btn">
                      <Search size={16} />
                      <span>Find Chargers</span>
                    </button>
                  </div>
                </form>

                {/* Quick Area Suggestion Chips */}
                <div className="hero-quick-chips">
                  <span className="chips-label">Quick search:</span>
                  {['Delhi NCR', 'Bengaluru', 'Mumbai', 'Pune'].map((cityName) => (
                    <button
                      type="button"
                      key={cityName}
                      onClick={() => {
                        setCityInput(cityName);
                        const targetUrl = `/driver/chargers?city=${encodeURIComponent(cityName)}`;
                        if (isAuthenticated) {
                          navigate(user?.role === 'host' ? '/host/chargers' : targetUrl);
                        } else {
                          navigate('/login', { state: { from: targetUrl } });
                        }
                      }}
                      className="hero-chip-pill"
                    >
                      {cityName}
                    </button>
                  ))}
                </div>
              </div>

              {/* Host and Driver secondary CTAs */}
              <div className="hero-subactions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    if (isAuthenticated) {
                      navigate(user?.role === 'host' ? '/host/chargers/new' : '/host/dashboard');
                    } else {
                      navigate('/login', { state: { from: '/host/chargers/new', role: 'host' } });
                    }
                  }}
                >
                  <Zap size={15} /> Have a charger? List your station
                </button>
              </div>
            </div>

            {/* Right Column: Refined EV Visual Graphic with Charging Animation */}
            <div className="hero-visual-block" aria-hidden="true">
              <div className="ev-visual-container">
                {/* Visual Ambient Rings */}
                <div className="ev-visual-glow" />

                {/* Modern EV Charging Graphic Card */}
                <div className="ev-graphic-card">
                  <div className="ev-graphic-badge">
                    <span className="ev-live-indicator" />
                    <span>Station Active</span>
                  </div>

                  {/* SVG Electric Car + Charging Station Illustration */}
                  <svg className="ev-hero-svg" viewBox="0 0 400 240" fill="none" xmlns="http://www.w3.org/2000/svg">
                    {/* Road base */}
                    <path d="M20 200H380" stroke="#cbd5e1" strokeWidth="3" strokeLinecap="round" strokeDasharray="6 6"/>

                    {/* Charger Unit */}
                    <rect x="50" y="70" width="46" height="130" rx="8" fill="#0f172a"/>
                    <rect x="58" y="82" width="30" height="24" rx="4" fill="#064e3b"/>
                    <text x="73" y="98" fill="#34d399" fontSize="10" fontWeight="bold" textAnchor="middle">7.4 kW</text>
                    <circle cx="73" cy="130" r="10" fill="#059669"/>
                    <path d="M73 124L69 131H74L73 136L78 129H73L73 124Z" fill="#ffffff"/>
                    <rect x="68" y="155" width="10" height="45" fill="#334155"/>

                    {/* Charging Cable extending from station to car port */}
                    <path d="M96 130 C125 130, 135 150, 175 145" stroke="#10b981" strokeWidth="4" strokeLinecap="round"/>

                    {/* Sleek Electric Sedan Body */}
                    <path d="M160 175 L180 135 Q210 100 270 100 L310 115 Q335 125 355 145 L365 175 Q365 185 350 185 L170 185 Q158 185 160 175 Z" fill="#059669"/>
                    {/* Car Cabin Roof & Glass */}
                    <path d="M210 135 L260 106 L305 118 L330 135 Z" fill="#ecfdf5" fillOpacity="0.85"/>
                    <path d="M262 106 L265 135" stroke="#047857" strokeWidth="2"/>

                    {/* Charging port glow on car */}
                    <circle cx="175" cy="145" r="5" fill="#34d399"/>
                    <circle cx="175" cy="145" r="8" stroke="#34d399" strokeWidth="1.5" strokeDasharray="3 2" className="icon-spin"/>

                    {/* Wheels */}
                    <circle cx="205" cy="185" r="18" fill="#0f172a"/>
                    <circle cx="205" cy="185" r="10" fill="#64748b"/>
                    <circle cx="205" cy="185" r="4" fill="#f8fafc"/>

                    <circle cx="330" cy="185" r="18" fill="#0f172a"/>
                    <circle cx="330" cy="185" r="10" fill="#64748b"/>
                    <circle cx="330" cy="185" r="4" fill="#f8fafc"/>

                    {/* Headlight beam */}
                    <path d="M365 158 L395 165 L365 172 Z" fill="#fef08a" fillOpacity="0.4"/>
                  </svg>

                  {/* Real-Time Telemetry Micro-Pill */}
                  <div className="ev-telemetry-badge">
                    <div className="telemetry-item">
                      <span className="telemetry-label">POWER</span>
                      <span className="telemetry-val">AC Type 2 • 7.4 kW</span>
                    </div>
                    <div className="telemetry-divider" />
                    <div className="telemetry-item">
                      <span className="telemetry-label">SECURITY</span>
                      <span className="telemetry-val text-success">Slot Guaranteed</span>
                    </div>
                  </div>
                </div>

                {/* Floating Trust Pills */}
                <div className="floating-trust-pill pill-top">
                  <ShieldCheck size={16} className="text-primary" />
                  <span>Verified Private Hosts</span>
                </div>
                <div className="floating-trust-pill pill-bottom">
                  <Lock size={15} className="text-primary" />
                  <span>Guaranteed Slot Lock</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trust & Transparency Pillars */}
      <section className="pillars-section" aria-label="Key Marketplace Advantages">
        <div className="section-container">
          <div className="pillars-grid">
            <div className="pillar-item">
              <div className="pillar-icon-box">
                <ShieldCheck size={22} className="text-primary" />
              </div>
              <h3 className="pillar-title">Verified Hosts</h3>
              <p className="pillar-desc">
                Every charger is reviewed by platform administrators before listing, ensuring accurate locations, clean access instructions, and verified hardware.
              </p>
            </div>

            <div className="pillar-item">
              <div className="pillar-icon-box">
                <Clock size={22} className="text-primary" />
              </div>
              <h3 className="pillar-title">Slot-Based Booking</h3>
              <p className="pillar-desc">
                Reserve your designated charging window in advance. Concurrency protection ensures no double-booking and zero waiting in line.
              </p>
            </div>

            <div className="pillar-item">
              <div className="pillar-icon-box">
                <DollarSign size={22} className="text-primary" />
              </div>
              <h3 className="pillar-title">Transparent Pricing</h3>
              <p className="pillar-desc">
                Hosts set transparent rates per kilowatt-hour (kWh) or per hour. Drivers see the full pricing breakdown before confirming.
              </p>
            </div>

            <div className="pillar-item">
              <div className="pillar-icon-box">
                <CheckCircle2 size={22} className="text-primary" />
              </div>
              <h3 className="pillar-title">Community Reviews</h3>
              <p className="pillar-desc">
                Read authentic feedback from fellow EV drivers who have completed sessions at each station, covering charging reliability and amenities.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Target Roles Section */}
      <section className="roles-section">
        <div className="section-container">
          <div className="section-header text-center">
            <h2 className="section-title">Designed for the Entire EV Community</h2>
            <p className="section-subtitle">
              A peer-to-peer ecosystem connecting charging infrastructure directly with real demand
            </p>
          </div>

          <div className="roles-grid">
            <div className="role-card">
              <div className="role-icon-box role-driver">
                <MapPin size={24} />
              </div>
              <h3 className="role-title">EV Drivers</h3>
              <p className="role-desc">
                Travel with confidence. Locate private chargers, filter by compatible connector types and charging power, and secure guaranteed charging windows.
              </p>
              <ul className="role-features">
                <li><CheckCircle2 size={16} /> Real-time charger availability calendar</li>
                <li><CheckCircle2 size={16} /> Filter by Type 2, CCS2, and kW output</li>
                <li><CheckCircle2 size={16} /> Digital booking receipts and notifications</li>
              </ul>
            </div>

            <div className="role-card">
              <div className="role-icon-box role-host">
                <Zap size={24} />
              </div>
              <h3 className="role-title">Charger Hosts</h3>
              <p className="role-desc">
                Monetize your residential wallbox or commercial charging point whenever your own electric vehicle isn't charging.
              </p>
              <ul className="role-features">
                <li><CheckCircle2 size={16} /> Granular recurring schedule rules</li>
                <li><CheckCircle2 size={16} /> Custom per-kWh and per-hour tariffs</li>
                <li><CheckCircle2 size={16} /> Direct driver reservations & payouts</li>
              </ul>
            </div>

            <div className="role-card">
              <div className="role-icon-box role-admin">
                <ShieldCheck size={24} />
              </div>
              <h3 className="role-title">Platform Admin</h3>
              <p className="role-desc">
                Supervision, verification pipelines, dispute handling, review moderation, and infrastructure supervision.
              </p>
              <ul className="role-features">
                <li><CheckCircle2 size={16} /> Role-Based Access Control (RBAC)</li>
                <li><CheckCircle2 size={16} /> Comprehensive audit trail logging</li>
                <li><CheckCircle2 size={16} /> System diagnostics & service monitoring</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Step Journey Section */}
      <section className="journey-section">
        <div className="section-container">
          <div className="section-header text-center">
            <h2 className="section-title">How EV-Share Works</h2>
            <p className="section-subtitle">Effortless reservation in three simple steps</p>
          </div>

          <div className="journey-steps-grid">
            <div className="journey-step-card">
              <div className="step-number-pill">01</div>
              <h4 className="step-title">Discover Nearby Stations</h4>
              <p className="step-text">
                Browse our interactive map or search by city and connector type to find compatible chargers in your vicinity.
              </p>
            </div>

            <div className="journey-step-card">
              <div className="step-number-pill">02</div>
              <h4 className="step-title">Reserve a Designated Slot</h4>
              <p className="step-text">
                Select your preferred date, duration, and time window. Our locking engine guarantees the slot is held exclusively for you.
              </p>
            </div>

            <div className="journey-step-card">
              <div className="step-number-pill">03</div>
              <h4 className="step-title">Charge & Carry On</h4>
              <p className="step-text">
                Arrive at the host's location, connect your EV, and manage your session with full transparency.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default HomePage;
