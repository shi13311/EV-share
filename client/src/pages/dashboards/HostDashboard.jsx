import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Zap,
  Plus,
  ArrowRight,
  Layers,
  CheckCircle2,
  Clock,
  EyeOff,
  MapPin,
  CalendarCheck,
  Calendar,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';
import { useAuth } from '../../context';
import { hostService, bookingService } from '../../services';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export const HostDashboard = () => {
  useDocumentTitle('Host Dashboard');
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [hostBookings, setHostBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState({
    summary: null,
    bookings: null
  });

  const fetchDashboardData = useCallback(async (section = 'all') => {
    try {
      if (section === 'all') {
        setLoading(true);
        setErrors({ summary: null, bookings: null });
      } else {
        setErrors((prev) => ({ ...prev, [section]: null }));
      }

      if (section === 'all') {
        const [summaryRes, bookingsRes] = await Promise.allSettled([
          hostService.getDashboardSummary(),
          bookingService.getHostBookings({ limit: 4 })
        ]);

        const nextErrors = { summary: null, bookings: null };

        if (summaryRes.status === 'fulfilled') {
          setSummary(summaryRes.value?.data);
        } else {
          nextErrors.summary = summaryRes.reason?.message || 'Failed to load host metrics and charger listings.';
        }

        if (bookingsRes.status === 'fulfilled') {
          setHostBookings(bookingsRes.value?.data?.bookings || []);
        } else {
          nextErrors.bookings = bookingsRes.reason?.message || 'Failed to load recent reservations.';
        }

        setErrors(nextErrors);
      } else if (section === 'summary') {
        try {
          const res = await hostService.getDashboardSummary();
          setSummary(res?.data);
          setErrors((prev) => ({ ...prev, summary: null }));
        } catch (err) {
          setErrors((prev) => ({
            ...prev,
            summary: err?.message || 'Failed to load host metrics and charger listings.'
          }));
        }
      } else if (section === 'bookings') {
        try {
          const res = await bookingService.getHostBookings({ limit: 4 });
          setHostBookings(res?.data?.bookings || []);
          setErrors((prev) => ({ ...prev, bookings: null }));
        } catch (err) {
          setErrors((prev) => ({
            ...prev,
            bookings: err?.message || 'Failed to load recent reservations.'
          }));
        }
      }
    } finally {
      if (section === 'all') {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchDashboardData('all');
  }, [fetchDashboardData]);

  const allSectionsFailed = Boolean(errors.summary && errors.bookings);

  return (
    <div className="host-dashboard-container">
      {/* 1. Header Banner & Quick Actions */}
      <div className="dashboard-hero-card host-hero-card">
        <div className="dashboard-hero-content">
          <div className="dashboard-hero-badge badge-host">
            <Zap size={15} />
            <span>Charger Host Portal</span>
          </div>
          <h2 className="dashboard-hero-title">
            Welcome, {user?.name || 'Host'}
          </h2>
          <p className="dashboard-hero-subtitle">
            Manage your EV chargers, configure operating schedules, and monitor driver reservation requests.
          </p>
          <div className="dashboard-hero-actions">
            <Link to="/host/chargers/new" className="btn btn-primary btn-lg hero-cta-btn">
              <Plus size={18} />
              <span>List a New Charger</span>
              <ArrowRight size={18} />
            </Link>
            <Link to="/host/bookings" className="btn btn-outline btn-lg">
              <CalendarCheck size={18} />
              <span>View Reservations</span>
            </Link>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner message="Loading your host metrics..." />
      ) : allSectionsFailed ? (
        <div className="dashboard-section-block my-6">
          <div className="empty-panel-box border-red-200 bg-red-50 text-center py-8">
            <AlertTriangle size={40} className="text-red-500 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-gray-900 mb-1">Dashboard Connection Error</h3>
            <p className="text-sm text-gray-600 max-w-md mx-auto mb-4">
              We couldn't connect to the server to load your host metrics, charger listings, or reservations. Please check your network connection and try again.
            </p>
            <button
              type="button"
              onClick={() => fetchDashboardData('all')}
              className="btn btn-primary btn-sm inline-flex items-center gap-2"
            >
              <RefreshCw size={15} />
              <span>Retry Dashboard</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 2. Key Status Metrics Grid */}
          {errors.summary ? (
            <div className="dashboard-section-block my-4">
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between text-sm text-red-700">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={16} className="text-red-500 shrink-0" />
                  <span>{errors.summary}</span>
                </div>
                <button
                  type="button"
                  onClick={() => fetchDashboardData('summary')}
                  className="btn btn-outline btn-xs flex items-center gap-1 text-red-700 border-red-300 hover:bg-red-100"
                >
                  <RefreshCw size={12} /> Retry
                </button>
              </div>
            </div>
          ) : (
            <div className="metrics-grid">
              <div className="metric-box">
                <div className="metric-icon-wrap metric-total">
                  <Layers size={20} />
                </div>
                <div className="metric-info">
                  <span className="metric-label">Total Listings</span>
                  <span className="metric-val">{summary?.totalChargers ?? 0}</span>
                </div>
              </div>

              <div className="metric-box">
                <div className="metric-icon-wrap metric-active">
                  <CheckCircle2 size={20} />
                </div>
                <div className="metric-info">
                  <span className="metric-label">Active & Available</span>
                  <span className="metric-val text-success">{summary?.activeChargers ?? 0}</span>
                </div>
              </div>

              <div className="metric-box">
                <div className="metric-icon-wrap metric-pending">
                  <Clock size={20} />
                </div>
                <div className="metric-info">
                  <span className="metric-label">Pending Approval</span>
                  <span className="metric-val text-warning">{summary?.pendingChargers ?? 0}</span>
                </div>
              </div>

              <div className="metric-box">
                <div className="metric-icon-wrap metric-unlisted">
                  <EyeOff size={20} />
                </div>
                <div className="metric-info">
                  <span className="metric-label">Unlisted / Paused</span>
                  <span className="metric-val text-muted">{summary?.unlistedChargers ?? 0}</span>
                </div>
              </div>
            </div>
          )}

          {/* 3. Main Split Grid: Charger Listings & Reservations */}
          <div className="dashboard-grid-two-col">
            {/* Charger Listings Panel */}
            <div className="dashboard-card-panel">
              <div className="card-panel-header">
                <div className="card-panel-title">
                  <Zap size={18} />
                  <h3>My Charging Stations</h3>
                </div>
                <Link to="/host/chargers" className="card-panel-link">
                  Manage All ({summary?.totalChargers ?? 0}) →
                </Link>
              </div>

              {errors.summary ? (
                <div className="empty-panel-box">
                  <AlertTriangle size={32} className="text-amber-500 mb-2" />
                  <h4 className="text-gray-900 font-semibold text-sm">Unable to load charger listings</h4>
                  <p className="text-xs text-muted max-w-xs">{errors.summary}</p>
                  <button
                    type="button"
                    onClick={() => fetchDashboardData('summary')}
                    className="btn btn-outline btn-xs mt-3 flex items-center gap-1.5"
                  >
                    <RefreshCw size={12} /> Retry
                  </button>
                </div>
              ) : summary?.recentChargers?.length > 0 ? (
                <div className="host-chargers-summary-list">
                  {summary.recentChargers.map((c) => (
                    <div key={c._id} className="host-charger-card-item">
                      <div className="host-charger-card-main">
                        <div className="host-charger-card-header">
                          <Link to={`/host/chargers/${c._id}`} className="host-charger-title">
                            {c.title}
                          </Link>
                          <div className="host-charger-pills">
                            <span className={`status-pill status-pill-${c.status?.toLowerCase()}`}>
                              {c.status}
                            </span>
                            <span className={`verify-pill verify-pill-${c.verificationStatus?.toLowerCase()}`}>
                              {c.verificationStatus}
                            </span>
                          </div>
                        </div>

                        <div className="host-charger-card-meta">
                          <span><MapPin size={13} /> {c.city}, {c.state}</span>
                          <span>•</span>
                          <span>{c.powerOutput} kW ({c.connectorType})</span>
                          <span>•</span>
                          <span>₹{c.pricing?.amount}/{c.pricing?.type === 'PER_KWH' ? 'kWh' : 'hr'}</span>
                        </div>
                      </div>

                      <div className="host-charger-item-actions">
                        <Link
                          to={`/host/chargers/${c._id}/availability`}
                          className="btn btn-outline btn-xs"
                          title="Manage weekly schedule & slots"
                        >
                          <Calendar size={13} /> Schedule
                        </Link>
                        <Link
                          to={`/host/chargers/${c._id}`}
                          className="btn btn-secondary btn-xs"
                        >
                          Details
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-panel-box">
                  <Zap size={36} className="empty-icon" />
                  <h4>No Chargers Listed Yet</h4>
                  <p>Start earning by listing your private or commercial EV charging station on EV-Share.</p>
                  <Link to="/host/chargers/new" className="btn btn-primary btn-sm mt-3">
                    <Plus size={15} /> Add First Charger
                  </Link>
                </div>
              )}
            </div>

            {/* Recent Driver Reservations Panel */}
            <div className="dashboard-card-panel">
              <div className="card-panel-header">
                <div className="card-panel-title">
                  <CalendarCheck size={18} />
                  <h3>Recent Reservations</h3>
                </div>
                <Link to="/host/bookings" className="card-panel-link">
                  View All ({hostBookings.length}) →
                </Link>
              </div>

              {errors.bookings ? (
                <div className="empty-panel-box">
                  <AlertTriangle size={32} className="text-amber-500 mb-2" />
                  <h4 className="text-gray-900 font-semibold text-sm">Unable to load reservations</h4>
                  <p className="text-xs text-muted max-w-xs">{errors.bookings}</p>
                  <button
                    type="button"
                    onClick={() => fetchDashboardData('bookings')}
                    className="btn btn-outline btn-xs mt-3 flex items-center gap-1.5"
                  >
                    <RefreshCw size={12} /> Retry
                  </button>
                </div>
              ) : hostBookings.length > 0 ? (
                <div className="host-reservations-list">
                  {hostBookings.map((b) => (
                    <div key={b._id} className="host-reservation-item">
                      <div className="reservation-item-info">
                        <div className="reservation-code-driver">
                          <span className="booking-code-tag">{b.bookingCode}</span>
                          <span className="reservation-driver-name">
                            {b.driver?.name || 'EV Driver'}
                          </span>
                        </div>
                        <span className="reservation-meta">
                          {b.date} • {b.startTime} - {b.endTime}
                        </span>
                      </div>

                      <div className="reservation-item-right">
                        <span className={`status-pill status-pill-${b.status?.toLowerCase()}`}>
                          {b.status}
                        </span>
                        <Link
                          to={`/host/bookings/${b._id}`}
                          className="btn btn-outline btn-xs"
                        >
                          View
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-panel-box">
                  <CalendarCheck size={36} className="empty-icon" />
                  <h4>No Reservations Yet</h4>
                  <p>When drivers book charging slots at your stations, they will appear here in real time.</p>
                  <Link to="/host/chargers" className="btn btn-outline btn-sm mt-3">
                    Check Charger Status
                  </Link>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default HostDashboard;
