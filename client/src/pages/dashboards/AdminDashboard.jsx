import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Shield,
  Users,
  Zap,
  Calendar,
  CreditCard,
  MessageSquare,
  AlertTriangle,
  History,
  Send,
  CheckCircle,
  XCircle,
  Eye,
  RefreshCw,
  Search,
  Check,
  AlertCircle,
  DollarSign,
  Server,
  Database,
  Layers
} from 'lucide-react';
import { useAuth } from '../../context';
import { adminService } from '../../services';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import StatusBadge from '../../components/common/StatusBadge';
import { useHealthCheck } from '../../hooks/useHealthCheck';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export const AdminDashboard = () => {
  useDocumentTitle('Platform Administration');
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab') || 'overview';
  const [activeTab, setActiveTab] = useState(urlTab);
  const { data: health, loading: healthLoading, error: healthError, refetch: refetchHealth } = useHealthCheck();

  useEffect(() => {
    const currentUrlTab = searchParams.get('tab') || 'overview';
    if (currentUrlTab !== activeTab) {
      setActiveTab(currentUrlTab);
    }
  }, [searchParams, activeTab]);

  const handleTabChange = (key) => {
    setActiveTab(key);
    setSearchParams({ tab: key });
  };

  // Loading and alerts
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  // Data states
  const [metrics, setMetrics] = useState(null);
  const [usersList, setUsersList] = useState([]);
  const [chargersList, setChargersList] = useState([]);
  const [bookingsList, setBookingsList] = useState([]);
  const [paymentsList, setPaymentsList] = useState([]);
  const [reviewsList, setReviewsList] = useState([]);
  const [reportsList, setReportsList] = useState([]);
  const [auditLogsList, setAuditLogsList] = useState([]);

  // Pagination & Filters
  const [userFilters, setUserFilters] = useState({ role: '', status: '', search: '', page: 1 });
  const [chargerFilters, setChargerFilters] = useState({ verificationStatus: '', status: '', search: '', page: 1 });
  const [bookingFilters, setBookingFilters] = useState({ status: '', search: '', page: 1 });
  const [paymentFilters, setPaymentFilters] = useState({ status: '', search: '', page: 1 });
  const [reviewSubTab, setReviewSubTab] = useState('reports'); // 'reports' or 'reviews'
  const [auditFilters, setAuditFilters] = useState({ action: '', page: 1 });

  // Modals state
  const [actionModal, setActionModal] = useState({
    isOpen: false,
    type: '', // 'suspendUser', 'rejectCharger', 'unlistCharger', 'cancelBooking', 'refundPayment', 'moderateReview', 'resolveReport', 'viewDetails'
    item: null,
    reason: '',
    amount: '',
    actionTaken: 'REMOVE_REVIEW',
    note: ''
  });

  // Broadcast state
  const [broadcastForm, setBroadcastForm] = useState({
    title: '',
    message: '',
    scope: 'all',
    targetRole: 'driver',
    priority: 'MEDIUM'
  });

  const showSuccess = (msg) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const showError = (err) => {
    setError(err);
    setTimeout(() => setError(null), 6000);
  };

  // 1. Fetch Metrics
  const fetchMetrics = useCallback(async () => {
    try {
      setLoading(true);
      const res = await adminService.getMetrics();
      setMetrics(res.data);
    } catch (err) {
      showError(err.message || 'Failed to fetch platform metrics');
    } finally {
      setLoading(false);
    }
  }, []);

  // 2. Fetch Users
  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      const res = await adminService.getUsers(userFilters);
      setUsersList(res.data.users || []);
    } catch (err) {
      showError(err.message || 'Failed to fetch users');
    } finally {
      setLoading(false);
    }
  }, [userFilters]);

  // 3. Fetch Chargers
  const fetchChargers = useCallback(async () => {
    try {
      setLoading(true);
      const res = await adminService.getChargers(chargerFilters);
      setChargersList(res.data.chargers || []);
    } catch (err) {
      showError(err.message || 'Failed to fetch chargers');
    } finally {
      setLoading(false);
    }
  }, [chargerFilters]);

  // 4. Fetch Bookings
  const fetchBookings = useCallback(async () => {
    try {
      setLoading(true);
      const res = await adminService.getBookings(bookingFilters);
      setBookingsList(res.data.bookings || []);
    } catch (err) {
      showError(err.message || 'Failed to fetch bookings');
    } finally {
      setLoading(false);
    }
  }, [bookingFilters]);

  // 5. Fetch Payments
  const fetchPayments = useCallback(async () => {
    try {
      setLoading(true);
      const res = await adminService.getPayments(paymentFilters);
      setPaymentsList(res.data.payments || []);
    } catch (err) {
      showError(err.message || 'Failed to fetch payments');
    } finally {
      setLoading(false);
    }
  }, [paymentFilters]);

  // 6. Fetch Reviews & Reports
  const fetchReviewsAndReports = useCallback(async () => {
    try {
      setLoading(true);
      const [revRes, repRes] = await Promise.all([
        adminService.getReviews(),
        adminService.getReports()
      ]);
      setReviewsList(revRes.data.reviews || []);
      setReportsList(repRes.data.reports || []);
    } catch (err) {
      showError(err.message || 'Failed to fetch reviews/reports');
    } finally {
      setLoading(false);
    }
  }, []);

  // 7. Fetch Audit Logs
  const fetchAuditLogs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await adminService.getAuditLogs(auditFilters);
      setAuditLogsList(res.data.logs || []);
    } catch (err) {
      showError(err.message || 'Failed to fetch audit logs');
    } finally {
      setLoading(false);
    }
  }, [auditFilters]);

  useEffect(() => {
    if (activeTab === 'overview') fetchMetrics();
    else if (activeTab === 'users') fetchUsers();
    else if (activeTab === 'chargers') fetchChargers();
    else if (activeTab === 'bookings') fetchBookings();
    else if (activeTab === 'payments') fetchPayments();
    else if (activeTab === 'reviews') fetchReviewsAndReports();
    else if (activeTab === 'audit') fetchAuditLogs();
  }, [activeTab, fetchMetrics, fetchUsers, fetchChargers, fetchBookings, fetchPayments, fetchReviewsAndReports, fetchAuditLogs]);

  // Action Dispatcher for Modal Confirmation
  const handleExecuteModalAction = async () => {
    const { type, item, reason, amount, actionTaken, note } = actionModal;
    try {
      setLoading(true);
      if (type === 'suspendUser') {
        await adminService.suspendUser(item._id, reason);
        showSuccess(`User ${item.name} has been suspended.`);
        fetchUsers();
      } else if (type === 'reactivateUser') {
        await adminService.reactivateUser(item._id);
        showSuccess(`User ${item.name} has been reactivated.`);
        fetchUsers();
      } else if (type === 'approveCharger') {
        await adminService.approveCharger(item._id);
        showSuccess(`Charger "${item.title}" approved and active!`);
        fetchChargers();
      } else if (type === 'rejectCharger') {
        await adminService.rejectCharger(item._id, reason);
        showSuccess(`Charger "${item.title}" has been rejected.`);
        fetchChargers();
      } else if (type === 'unlistCharger') {
        await adminService.unlistCharger(item._id, reason);
        showSuccess(`Charger "${item.title}" unlisted.`);
        fetchChargers();
      } else if (type === 'listCharger') {
        await adminService.listCharger(item._id);
        showSuccess(`Charger "${item.title}" relisted and active.`);
        fetchChargers();
      } else if (type === 'cancelBooking') {
        await adminService.cancelBooking(item._id, reason);
        showSuccess(`Booking reservation ${item.bookingCode} cancelled.`);
        fetchBookings();
      } else if (type === 'refundPayment') {
        await adminService.refundPayment(item._id, { amount: amount ? Number(amount) : undefined, reason });
        showSuccess(`Refund processed for payment.`);
        fetchPayments();
      } else if (type === 'moderateReview') {
        await adminService.moderateReview(item._id, actionTaken, reason);
        showSuccess(`Review moderation status updated.`);
        fetchReviewsAndReports();
      } else if (type === 'resolveReport') {
        await adminService.resolveReport(item._id, { actionTaken, note });
        showSuccess(`Report resolved successfully.`);
        fetchReviewsAndReports();
      } else if (type === 'dismissReport') {
        await adminService.dismissReport(item._id, note);
        showSuccess(`Report dismissed.`);
        fetchReviewsAndReports();
      }
      setActionModal({ isOpen: false, type: '', item: null, reason: '', amount: '', actionTaken: '', note: '' });
    } catch (err) {
      showError(err.message || 'Operation failed');
    } finally {
      setLoading(false);
    }
  };

  // Broadcast Notification Submit
  const handleBroadcastSubmit = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      const payload = {
        title: broadcastForm.title,
        message: broadcastForm.message,
        scope: broadcastForm.scope,
        targetRole: broadcastForm.scope === 'role' ? broadcastForm.targetRole : undefined,
        priority: broadcastForm.priority
      };
      const res = await adminService.broadcastNotification(payload);
      showSuccess(res.data.message || 'Broadcast notification dispatched!');
      setBroadcastForm({ title: '', message: '', scope: 'all', targetRole: 'driver', priority: 'MEDIUM' });
    } catch (err) {
      showError(err.message || 'Failed to dispatch broadcast');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-dashboard-wrapper">
      {/* Top Header */}
      <div className="admin-header-row">
        <div>
          <div className="admin-badge-role">
            <Shield size={16} />
            <span>Administrator Control Center</span>
          </div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f172a', margin: '0.25rem 0' }}>
            Platform Administration
          </h1>
          <p style={{ color: '#64748b', fontSize: '0.9rem', margin: 0 }}>
            Logged in as <strong>{user?.name}</strong> ({user?.email})
          </p>
        </div>

        <button
          onClick={() => {
            if (activeTab === 'overview') fetchMetrics();
            else if (activeTab === 'users') fetchUsers();
            else if (activeTab === 'chargers') fetchChargers();
            else if (activeTab === 'bookings') fetchBookings();
            else if (activeTab === 'payments') fetchPayments();
            else if (activeTab === 'reviews') fetchReviewsAndReports();
            else if (activeTab === 'audit') fetchAuditLogs();
            else if (activeTab === 'diagnostics') refetchHealth();
          }}
          className="admin-btn admin-btn-outline"
        >
          <RefreshCw size={14} className={healthLoading && activeTab === 'diagnostics' ? 'icon-spin' : ''} /> Refresh Data
        </button>
      </div>

      {/* Global Alerts */}
      {successMsg && (
        <div style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #bbf7d0', padding: '0.75rem 1rem', borderRadius: '0.5rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
          <Check size={18} /> {successMsg}
        </div>
      )}
      {error && (
        <div style={{ background: '#fee2e2', color: '#b91c1c', border: '1px solid #fecaca', padding: '0.75rem 1rem', borderRadius: '0.5rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
          <AlertCircle size={18} /> {error}
        </div>
      )}

      {/* Top Navigation Tabs */}
      <div className="admin-tabs-nav">
        {[
          { key: 'overview', label: 'Overview & KPIs', icon: Shield },
          { key: 'users', label: 'Users', icon: Users },
          { key: 'chargers', label: 'Chargers & Approvals', icon: Zap },
          { key: 'bookings', label: 'Bookings', icon: Calendar },
          { key: 'payments', label: 'Payments & Refunds', icon: CreditCard },
          { key: 'reviews', label: 'Reviews & Reports', icon: MessageSquare },
          { key: 'audit', label: 'Audit Logs', icon: History },
          { key: 'broadcast', label: 'Broadcast Center', icon: Send },
          { key: 'diagnostics', label: 'System Health & Infra', icon: Server }
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              onClick={() => handleTabChange(tab.key)}
              className={`admin-tab-button ${activeTab === tab.key ? 'active' : ''}`}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading && <LoadingSpinner message="Loading platform records..." />}

      {/* ==============================================================
          TAB 1: OVERVIEW & KPIS
          ============================================================== */}
      {!loading && activeTab === 'overview' && metrics && (
        <div>
          <div className="admin-metric-grid">
            {/* Users Card */}
            <div className="admin-stat-card">
              <div className="admin-stat-header">
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b' }}>TOTAL USERS</div>
                  <div className="admin-stat-value">{metrics.users?.total || 0}</div>
                </div>
                <div className="admin-stat-icon" style={{ background: '#e0f2fe', color: '#0284c7' }}>
                  <Users size={22} />
                </div>
              </div>
              <div className="admin-stat-subrow">
                <span>Active: <strong>{metrics.users?.active || 0}</strong></span>
                <span>Suspended: <strong>{metrics.users?.suspended || 0}</strong></span>
                <span>Drivers: <strong>{metrics.users?.drivers || 0}</strong></span>
                <span>Hosts: <strong>{metrics.users?.hosts || 0}</strong></span>
              </div>
            </div>

            {/* Chargers Card */}
            <div className="admin-stat-card">
              <div className="admin-stat-header">
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b' }}>CHARGERS</div>
                  <div className="admin-stat-value">{metrics.chargers?.total || 0}</div>
                </div>
                <div className="admin-stat-icon" style={{ background: '#fef3c7', color: '#d97706' }}>
                  <Zap size={22} />
                </div>
              </div>
              <div className="admin-stat-subrow">
                <span>Pending: <strong style={{ color: '#d97706' }}>{metrics.chargers?.pendingVerification || 0}</strong></span>
                <span>Approved: <strong>{metrics.chargers?.approvedVerification || 0}</strong></span>
                <span>Active: <strong>{metrics.chargers?.active || 0}</strong></span>
                <span>Unlisted: <strong>{metrics.chargers?.unlisted || 0}</strong></span>
              </div>
            </div>

            {/* Bookings Card */}
            <div className="admin-stat-card">
              <div className="admin-stat-header">
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b' }}>BOOKINGS</div>
                  <div className="admin-stat-value">{metrics.bookings?.total || 0}</div>
                </div>
                <div className="admin-stat-icon" style={{ background: '#f1f5f9', color: '#334155' }}>
                  <Calendar size={22} />
                </div>
              </div>
              <div className="admin-stat-subrow">
                <span>Confirmed: <strong>{metrics.bookings?.confirmed || 0}</strong></span>
                <span>Completed: <strong>{metrics.bookings?.completed || 0}</strong></span>
                <span>Cancelled: <strong>{metrics.bookings?.cancelled || 0}</strong></span>
              </div>
            </div>

            {/* Financial Card */}
            <div className="admin-stat-card">
              <div className="admin-stat-header">
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b' }}>FINANCIAL VOLUME</div>
                  <div className="admin-stat-value">₹{metrics.payments?.grossVolume || 0}</div>
                </div>
                <div className="admin-stat-icon" style={{ background: '#dcfce7', color: '#16a34a' }}>
                  <DollarSign size={22} />
                </div>
              </div>
              <div className="admin-stat-subrow">
                <span>Paid TX: <strong>{metrics.payments?.paidTransactions || 0}</strong></span>
                <span>Refunded: <strong>{metrics.payments?.refundedTransactions || 0}</strong></span>
                <span>Net Volume: <strong>₹{metrics.payments?.netRevenue || 0}</strong></span>
              </div>
            </div>
          </div>

          {/* Pending Verifications Queue */}
          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '0.5rem', padding: '1.25rem', marginBottom: '1.5rem' }}>
            <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Zap size={18} color="#d97706" /> Pending Charger Approvals ({metrics.recentChargers?.length || 0})
            </h3>
            {metrics.recentChargers && metrics.recentChargers.length > 0 ? (
              <div className="admin-table-container">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Host</th>
                      <th>City</th>
                      <th>Connector</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.recentChargers.map((ch) => (
                      <tr key={ch._id}>
                        <td><strong>{ch.title}</strong></td>
                        <td>{ch.host?.name || 'Unknown'} ({ch.host?.email})</td>
                        <td>{ch.city}</td>
                        <td>{ch.connectorType}</td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button
                              onClick={() => setActionModal({ isOpen: true, type: 'approveCharger', item: ch })}
                              className="admin-btn admin-btn-success"
                            >
                              <CheckCircle size={14} /> Approve
                            </button>
                            <button
                              onClick={() => setActionModal({ isOpen: true, type: 'rejectCharger', item: ch, reason: '' })}
                              className="admin-btn admin-btn-danger"
                            >
                              <XCircle size={14} /> Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ color: '#64748b', fontSize: '0.875rem' }}>No chargers currently awaiting verification.</p>
            )}
          </div>
        </div>
      )}

      {/* ==============================================================
          TAB 2: USERS MANAGEMENT
          ============================================================== */}
      {!loading && activeTab === 'users' && (
        <div>
          {/* Filters Bar */}
          <div className="admin-filter-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1 }}>
              <Search size={16} color="#94a3b8" />
              <input
                type="text"
                placeholder="Search by name, email, or phone..."
                value={userFilters.search}
                onChange={(e) => setUserFilters({ ...userFilters, search: e.target.value })}
                className="admin-filter-input"
              />
            </div>
            <select
              value={userFilters.role}
              onChange={(e) => setUserFilters({ ...userFilters, role: e.target.value })}
              className="admin-filter-select"
            >
              <option value="">All Roles</option>
              <option value="driver">Driver</option>
              <option value="host">Host</option>
              <option value="admin">Admin</option>
            </select>
            <select
              value={userFilters.status}
              onChange={(e) => setUserFilters({ ...userFilters, status: e.target.value })}
              className="admin-filter-select"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          <div className="admin-table-container">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Mobile</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Registered</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {usersList.length > 0 ? (
                  usersList.map((u) => (
                    <tr key={u._id}>
                      <td><strong>{u.name}</strong></td>
                      <td>{u.email}</td>
                      <td>{u.mobile}</td>
                      <td>
                        <span style={{ textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', background: u.role === 'admin' ? '#ede9fe' : u.role === 'host' ? '#e0f2fe' : '#f1f5f9', color: u.role === 'admin' ? '#6d28d9' : u.role === 'host' ? '#0369a1' : '#475569' }}>
                          {u.role}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', background: u.status === 'active' ? '#dcfce7' : '#fee2e2', color: u.status === 'active' ? '#15803d' : '#b91c1c' }}>
                          {u.status}
                        </span>
                      </td>
                      <td>{new Date(u.createdAt).toLocaleDateString()}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.4rem' }}>
                          <button
                            onClick={async () => {
                              const res = await adminService.getUserDetails(u._id);
                              setActionModal({ isOpen: true, type: 'viewDetails', item: res.data });
                            }}
                            className="admin-btn admin-btn-outline"
                          >
                            <Eye size={13} />
                          </button>
                          {u.role !== 'admin' && (
                            u.status === 'active' ? (
                              <button
                                onClick={() => setActionModal({ isOpen: true, type: 'suspendUser', item: u, reason: '' })}
                                className="admin-btn admin-btn-danger"
                              >
                                Suspend
                              </button>
                            ) : (
                              <button
                                onClick={() => setActionModal({ isOpen: true, type: 'reactivateUser', item: u })}
                                className="admin-btn admin-btn-success"
                              >
                                Reactivate
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', color: '#64748b', padding: '2rem' }}>
                      No users match your criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==============================================================
          TAB 3: CHARGERS & APPROVALS
          ============================================================== */}
      {!loading && activeTab === 'chargers' && (
        <div>
          <div className="admin-filter-bar">
            <input
              type="text"
              placeholder="Search by charger title, address, or city..."
              value={chargerFilters.search}
              onChange={(e) => setChargerFilters({ ...chargerFilters, search: e.target.value })}
              className="admin-filter-input"
            />
            <select
              value={chargerFilters.verificationStatus}
              onChange={(e) => setChargerFilters({ ...chargerFilters, verificationStatus: e.target.value })}
              className="admin-filter-select"
            >
              <option value="">All Verifications</option>
              <option value="PENDING">PENDING</option>
              <option value="APPROVED">APPROVED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
            <select
              value={chargerFilters.status}
              onChange={(e) => setChargerFilters({ ...chargerFilters, status: e.target.value })}
              className="admin-filter-select"
            >
              <option value="">All Listing Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="UNLISTED">UNLISTED</option>
              <option value="INACTIVE">INACTIVE</option>
            </select>
          </div>

          <div className="admin-table-container">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Host</th>
                  <th>Location</th>
                  <th>Connector</th>
                  <th>Power</th>
                  <th>Verification</th>
                  <th>Listing</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {chargersList.length > 0 ? (
                  chargersList.map((ch) => (
                    <tr key={ch._id}>
                      <td><strong>{ch.title}</strong></td>
                      <td>{ch.host?.name || 'Host'}</td>
                      <td>{ch.city}, {ch.state}</td>
                      <td>{ch.connectorType}</td>
                      <td>{ch.powerOutput} kW</td>
                      <td>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', background: ch.verificationStatus === 'APPROVED' ? '#dcfce7' : ch.verificationStatus === 'PENDING' ? '#fef3c7' : '#fee2e2', color: ch.verificationStatus === 'APPROVED' ? '#15803d' : ch.verificationStatus === 'PENDING' ? '#d97706' : '#b91c1c' }}>
                          {ch.verificationStatus}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', background: ch.status === 'ACTIVE' ? '#dcfce7' : ch.status === 'UNLISTED' ? '#f1f5f9' : '#fee2e2', color: ch.status === 'ACTIVE' ? '#15803d' : '#475569' }}>
                          {ch.status}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                          {ch.verificationStatus === 'PENDING' && (
                            <>
                              <button
                                onClick={() => setActionModal({ isOpen: true, type: 'approveCharger', item: ch })}
                                className="admin-btn admin-btn-success"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => setActionModal({ isOpen: true, type: 'rejectCharger', item: ch, reason: '' })}
                                className="admin-btn admin-btn-danger"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {ch.verificationStatus === 'APPROVED' && ch.status === 'ACTIVE' && (
                            <button
                              onClick={() => setActionModal({ isOpen: true, type: 'unlistCharger', item: ch, reason: '' })}
                              className="admin-btn admin-btn-warning"
                            >
                              Unlist
                            </button>
                          )}
                          {ch.verificationStatus === 'APPROVED' && ch.status === 'UNLISTED' && (
                            <button
                              onClick={() => setActionModal({ isOpen: true, type: 'listCharger', item: ch })}
                              className="admin-btn admin-btn-success"
                            >
                              Relist
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', color: '#64748b', padding: '2rem' }}>
                      No chargers found matching your filter parameters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==============================================================
          TAB 4: BOOKINGS
          ============================================================== */}
      {!loading && activeTab === 'bookings' && (
        <div>
          <div className="admin-filter-bar">
            <input
              type="text"
              placeholder="Search by booking code or date..."
              value={bookingFilters.search}
              onChange={(e) => setBookingFilters({ ...bookingFilters, search: e.target.value })}
              className="admin-filter-input"
            />
            <select
              value={bookingFilters.status}
              onChange={(e) => setBookingFilters({ ...bookingFilters, status: e.target.value })}
              className="admin-filter-select"
            >
              <option value="">All Statuses</option>
              <option value="CONFIRMED">CONFIRMED</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="CANCELLED">CANCELLED</option>
              <option value="PENDING">PENDING</option>
            </select>
          </div>

          <div className="admin-table-container">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Booking Code</th>
                  <th>Driver</th>
                  <th>Host</th>
                  <th>Charger</th>
                  <th>Schedule</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {bookingsList.length > 0 ? (
                  bookingsList.map((b) => (
                    <tr key={b._id}>
                      <td><strong>{b.bookingCode}</strong></td>
                      <td>{b.driver?.name}</td>
                      <td>{b.host?.name}</td>
                      <td>{b.charger?.title}</td>
                      <td>{b.date} ({b.startTime} - {b.endTime})</td>
                      <td>₹{b.pricingSnapshot?.totalAmount || 0}</td>
                      <td>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', background: b.status === 'CONFIRMED' ? '#dcfce7' : b.status === 'COMPLETED' ? '#e0f2fe' : '#fee2e2', color: b.status === 'CONFIRMED' ? '#15803d' : b.status === 'COMPLETED' ? '#0369a1' : '#b91c1c' }}>
                          {b.status}
                        </span>
                      </td>
                      <td>
                        {['CONFIRMED', 'PENDING'].includes(b.status) && (
                          <button
                            onClick={() => setActionModal({ isOpen: true, type: 'cancelBooking', item: b, reason: '' })}
                            className="admin-btn admin-btn-danger"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', color: '#64748b', padding: '2rem' }}>
                      No booking records found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==============================================================
          TAB 5: PAYMENTS & REFUNDS
          ============================================================== */}
      {!loading && activeTab === 'payments' && (
        <div>
          <div className="admin-filter-bar">
            <input
              type="text"
              placeholder="Search by payment or order reference..."
              value={paymentFilters.search}
              onChange={(e) => setPaymentFilters({ ...paymentFilters, search: e.target.value })}
              className="admin-filter-input"
            />
            <select
              value={paymentFilters.status}
              onChange={(e) => setPaymentFilters({ ...paymentFilters, status: e.target.value })}
              className="admin-filter-select"
            >
              <option value="">All Statuses</option>
              <option value="PAID">PAID</option>
              <option value="REFUNDED">REFUNDED</option>
              <option value="FAILED">FAILED</option>
            </select>
          </div>

          <div className="admin-table-container">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Order Reference</th>
                  <th>Driver</th>
                  <th>Host</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Provider</th>
                  <th>Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paymentsList.length > 0 ? (
                  paymentsList.map((p) => (
                    <tr key={p._id}>
                      <td><strong>{p.providerOrderId || p._id}</strong></td>
                      <td>{p.driver?.name}</td>
                      <td>{p.host?.name}</td>
                      <td>₹{p.amount}</td>
                      <td>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', background: p.status === 'PAID' ? '#dcfce7' : p.status === 'REFUNDED' ? '#fef3c7' : '#fee2e2', color: p.status === 'PAID' ? '#15803d' : p.status === 'REFUNDED' ? '#d97706' : '#b91c1c' }}>
                          {p.status}
                        </span>
                      </td>
                      <td>{p.provider}</td>
                      <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                      <td>
                        {p.status === 'PAID' && (
                          <button
                            onClick={() => setActionModal({ isOpen: true, type: 'refundPayment', item: p, amount: p.amount, reason: '' })}
                            className="admin-btn admin-btn-warning"
                          >
                            Refund
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', color: '#64748b', padding: '2rem' }}>
                      No transactions found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==============================================================
          TAB 6: REVIEWS & REPORTS
          ============================================================== */}
      {!loading && activeTab === 'reviews' && (
        <div>
          {/* Sub Tab Switcher */}
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
            <button
              onClick={() => setReviewSubTab('reports')}
              className={`admin-btn ${reviewSubTab === 'reports' ? 'admin-btn-primary' : 'admin-btn-outline'}`}
            >
              <AlertTriangle size={14} /> Reported Reviews ({reportsList.length})
            </button>
            <button
              onClick={() => setReviewSubTab('reviews')}
              className={`admin-btn ${reviewSubTab === 'reviews' ? 'admin-btn-primary' : 'admin-btn-outline'}`}
            >
              <MessageSquare size={14} /> All Published Reviews ({reviewsList.length})
            </button>
          </div>

          {reviewSubTab === 'reports' ? (
            <div className="admin-table-container">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Reporter</th>
                    <th>Reported Review</th>
                    <th>Reason</th>
                    <th>Description</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reportsList.length > 0 ? (
                    reportsList.map((rep) => (
                      <tr key={rep._id}>
                        <td>{rep.reporter?.name || 'User'}</td>
                        <td>"{rep.review?.comment || 'N/A'}"</td>
                        <td><strong>{rep.reason}</strong></td>
                        <td>{rep.description || 'None provided'}</td>
                        <td>
                          <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', background: rep.status === 'OPEN' ? '#fee2e2' : '#dcfce7', color: rep.status === 'OPEN' ? '#b91c1c' : '#15803d' }}>
                            {rep.status}
                          </span>
                        </td>
                        <td>
                          {rep.status === 'OPEN' && (
                            <div style={{ display: 'flex', gap: '0.4rem' }}>
                              <button
                                onClick={() => setActionModal({ isOpen: true, type: 'resolveReport', item: rep, actionTaken: 'REMOVE_REVIEW', note: '' })}
                                className="admin-btn admin-btn-danger"
                              >
                                Resolve & Remove
                              </button>
                              <button
                                onClick={() => setActionModal({ isOpen: true, type: 'dismissReport', item: rep, note: '' })}
                                className="admin-btn admin-btn-outline"
                              >
                                Dismiss
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="6" style={{ textAlign: 'center', color: '#64748b', padding: '2rem' }}>
                        No reports open. Platform reviews are in good standing!
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="admin-table-container">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Driver</th>
                    <th>Charger</th>
                    <th>Rating</th>
                    <th>Comment</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reviewsList.map((rev) => (
                    <tr key={rev._id}>
                      <td>{rev.driver?.name}</td>
                      <td>{rev.charger?.title}</td>
                      <td>★ {rev.rating}/5</td>
                      <td>"{rev.comment}"</td>
                      <td>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', background: rev.status === 'PUBLISHED' ? '#dcfce7' : rev.status === 'HIDDEN' ? '#fef3c7' : '#fee2e2', color: rev.status === 'PUBLISHED' ? '#15803d' : '#475569' }}>
                          {rev.status}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.4rem' }}>
                          {rev.status === 'PUBLISHED' && (
                            <button
                              onClick={() => setActionModal({ isOpen: true, type: 'moderateReview', item: rev, actionTaken: 'HIDDEN', reason: '' })}
                              className="admin-btn admin-btn-warning"
                            >
                              Hide
                            </button>
                          )}
                          {rev.status !== 'REMOVED' && (
                            <button
                              onClick={() => setActionModal({ isOpen: true, type: 'moderateReview', item: rev, actionTaken: 'REMOVED', reason: '' })}
                              className="admin-btn admin-btn-danger"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==============================================================
          TAB 7: AUDIT LOGS
          ============================================================== */}
      {!loading && activeTab === 'audit' && (
        <div>
          <div className="admin-filter-bar">
            <select
              value={auditFilters.action}
              onChange={(e) => setAuditFilters({ ...auditFilters, action: e.target.value })}
              className="admin-filter-select"
            >
              <option value="">All Admin Actions</option>
              <option value="USER_SUSPENDED">USER_SUSPENDED</option>
              <option value="USER_REACTIVATED">USER_REACTIVATED</option>
              <option value="CHARGER_APPROVED">CHARGER_APPROVED</option>
              <option value="CHARGER_REJECTED">CHARGER_REJECTED</option>
              <option value="CHARGER_UNLISTED">CHARGER_UNLISTED</option>
              <option value="BOOKING_CANCELLED">BOOKING_CANCELLED</option>
              <option value="PAYMENT_REFUNDED">PAYMENT_REFUNDED</option>
              <option value="NOTIFICATION_BROADCAST">NOTIFICATION_BROADCAST</option>
            </select>
          </div>

          <div className="admin-table-container">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Admin</th>
                  <th>Action</th>
                  <th>Entity Type</th>
                  <th>Target User</th>
                  <th>Reason / Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogsList.length > 0 ? (
                  auditLogsList.map((log) => (
                    <tr key={log._id}>
                      <td>{new Date(log.createdAt).toLocaleString()}</td>
                      <td><strong>{log.admin?.name || 'Admin'}</strong></td>
                      <td>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', background: '#ede9fe', color: '#6d28d9' }}>
                          {log.action}
                        </span>
                      </td>
                      <td>{log.entityType}</td>
                      <td>{log.targetUser?.name || 'Platform'}</td>
                      <td>{log.reason || 'N/A'}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', color: '#64748b', padding: '2rem' }}>
                      No audit events recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==============================================================
          TAB 8: BROADCAST CENTER
          ============================================================== */}
      {!loading && activeTab === 'broadcast' && (
        <div style={{ maxWidth: '700px', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '0.75rem', padding: '1.5rem' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: '0 0 0.5rem 0' }}>
            Broadcast In-App Platform Notification
          </h2>
          <p style={{ color: '#64748b', fontSize: '0.875rem', margin: '0 0 1.5rem 0' }}>
            Send real-time notifications to active users directly into their notification feed.
          </p>

          <form onSubmit={handleBroadcastSubmit}>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontWeight: 600, fontSize: '0.875rem', marginBottom: '0.35rem' }}>
                Notification Title *
              </label>
              <input
                type="text"
                required
                maxLength={150}
                placeholder="e.g. Platform Scheduled Maintenance Notice"
                value={broadcastForm.title}
                onChange={(e) => setBroadcastForm({ ...broadcastForm, title: e.target.value })}
                className="admin-filter-input"
                style={{ width: '100%' }}
              />
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontWeight: 600, fontSize: '0.875rem', marginBottom: '0.35rem' }}>
                Notification Message *
              </label>
              <textarea
                required
                rows={4}
                maxLength={1000}
                placeholder="Write the broadcast message here..."
                value={broadcastForm.message}
                onChange={(e) => setBroadcastForm({ ...broadcastForm, message: e.target.value })}
                className="admin-filter-input"
                style={{ width: '100%', resize: 'vertical' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
              <div>
                <label style={{ display: 'block', fontWeight: 600, fontSize: '0.875rem', marginBottom: '0.35rem' }}>
                  Target Audience
                </label>
                <select
                  value={broadcastForm.scope}
                  onChange={(e) => setBroadcastForm({ ...broadcastForm, scope: e.target.value })}
                  className="admin-filter-select"
                  style={{ width: '100%' }}
                >
                  <option value="all">All Active Users</option>
                  <option value="role">Specific Role</option>
                </select>
              </div>

              {broadcastForm.scope === 'role' && (
                <div>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '0.875rem', marginBottom: '0.35rem' }}>
                    Select Role
                  </label>
                  <select
                    value={broadcastForm.targetRole}
                    onChange={(e) => setBroadcastForm({ ...broadcastForm, targetRole: e.target.value })}
                    className="admin-filter-select"
                    style={{ width: '100%' }}
                  >
                    <option value="driver">Drivers Only</option>
                    <option value="host">Hosts Only</option>
                  </select>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontWeight: 600, fontSize: '0.875rem', marginBottom: '0.35rem' }}>
                  Priority Level
                </label>
                <select
                  value={broadcastForm.priority}
                  onChange={(e) => setBroadcastForm({ ...broadcastForm, priority: e.target.value })}
                  className="admin-filter-select"
                  style={{ width: '100%' }}
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH (Urgent)</option>
                </select>
              </div>
            </div>

            <button type="submit" className="admin-btn admin-btn-primary" style={{ padding: '0.6rem 1.25rem', fontSize: '0.9rem' }}>
              <Send size={16} /> Dispatch Broadcast Now
            </button>
          </form>
        </div>
      )}

      {/* ==============================================================
          TAB 9: SYSTEM DIAGNOSTICS & INFRASTRUCTURE HEALTH
          ============================================================== */}
      {activeTab === 'diagnostics' && (
        <div className="admin-content-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                Infrastructure Diagnostics & Service Health
              </h3>
              <p style={{ color: '#64748b', fontSize: '0.85rem', margin: '0.25rem 0 0 0' }}>
                Internal administrative supervision of core services: Node.js/Express API, MongoDB database, and Redis cache engine.
              </p>
            </div>
            <button
              type="button"
              onClick={refetchHealth}
              disabled={healthLoading}
              className="admin-btn admin-btn-outline"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <RefreshCw size={14} className={healthLoading ? 'icon-spin' : ''} />
              {healthLoading ? 'Checking Services...' : 'Refresh Health'}
            </button>
          </div>

          {healthLoading && !health ? (
            <LoadingSpinner message="Checking backend and infrastructure connectivity..." />
          ) : healthError ? (
            <div style={{ background: '#fee2e2', color: '#b91c1c', border: '1px solid #fecaca', padding: '1rem', borderRadius: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <AlertCircle size={20} />
              <div>
                <strong>Health Check Failure:</strong> {healthError}
              </div>
            </div>
          ) : (
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem', marginBottom: '1.75rem' }}>
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '0.75rem', padding: '1.25rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, color: '#334155' }}>
                      <Server size={18} style={{ color: '#059669' }} /> Express API Server
                    </div>
                    <StatusBadge status={health?.services?.api || 'offline'} />
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#64748b', lineHeight: 1.6 }}>
                    REST API Engine (Port 5000)<br />
                    Endpoint: <code style={{ background: '#e2e8f0', padding: '1px 4px', borderRadius: '3px' }}>/api/health</code>
                  </div>
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '0.75rem', padding: '1.25rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, color: '#334155' }}>
                      <Database size={18} style={{ color: '#0284c7' }} /> MongoDB Database
                    </div>
                    <StatusBadge status={health?.services?.database || 'disconnected'} />
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#64748b', lineHeight: 1.6 }}>
                    Mongoose ODM Persistence<br />
                    State: <strong>{health?.services?.database === 'connected' ? 'Connected & Healthy' : 'Disconnected'}</strong>
                  </div>
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '0.75rem', padding: '1.25rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, color: '#334155' }}>
                      <Layers size={18} style={{ color: '#8b5cf6' }} /> Redis In-Memory Engine
                    </div>
                    <StatusBadge status={health?.services?.redis || 'disconnected'} />
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#64748b', lineHeight: 1.6 }}>
                    Cache, Geospatial Keys & Mutex Locks<br />
                    State: <strong>{health?.services?.redis === 'connected' ? 'Connected & Caching' : 'Fallback / Disconnected'}</strong>
                  </div>
                </div>
              </div>

              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '0.5rem', padding: '0.85rem 1.25rem', display: 'flex', flexWrap: 'wrap', gap: '1.5rem', fontSize: '0.85rem', color: '#475569' }}>
                <div><strong>Environment:</strong> {health?.environment || 'development'}</div>
                <div><strong>Status Message:</strong> {health?.message || 'Operational'}</div>
                <div><strong>Last Verified:</strong> {health?.timestamp ? new Date(health.timestamp).toLocaleTimeString() : 'N/A'}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==============================================================
          CONFIRMATION & DETAILS MODAL
          ============================================================== */}
      {actionModal.isOpen && (
        <div className="admin-modal-overlay">
          <div className="admin-modal-box">
            <h3 className="admin-modal-title">
              {actionModal.type === 'viewDetails' && 'User Details'}
              {actionModal.type === 'suspendUser' && 'Suspend User Account'}
              {actionModal.type === 'approveCharger' && 'Approve Charger Listing'}
              {actionModal.type === 'rejectCharger' && 'Reject Charger Listing'}
              {actionModal.type === 'unlistCharger' && 'Unlist Charger Station'}
              {actionModal.type === 'cancelBooking' && 'Cancel Reservation by Admin'}
              {actionModal.type === 'refundPayment' && 'Process Refund'}
              {actionModal.type === 'resolveReport' && 'Resolve Review Report'}
            </h3>

            {/* Details View */}
            {actionModal.type === 'viewDetails' && actionModal.item && (
              <div>
                <div style={{ marginBottom: '1rem', background: '#f8fafc', padding: '1rem', borderRadius: '0.5rem' }}>
                  <div><strong>Name:</strong> {actionModal.item.user?.name}</div>
                  <div><strong>Email:</strong> {actionModal.item.user?.email}</div>
                  <div><strong>Mobile:</strong> {actionModal.item.user?.mobile}</div>
                  <div><strong>Role:</strong> {actionModal.item.user?.role}</div>
                  <div><strong>Status:</strong> {actionModal.item.user?.status}</div>
                </div>
                <div>
                  <strong>Associated Vehicles:</strong> {actionModal.item.vehicles?.length || 0}
                </div>
                <div>
                  <strong>Associated Chargers:</strong> {actionModal.item.chargers?.length || 0}
                </div>
                <div>
                  <strong>Bookings as Driver:</strong> {actionModal.item.stats?.totalBookingsAsDriver || 0}
                </div>
                <div>
                  <strong>Bookings as Host:</strong> {actionModal.item.stats?.totalBookingsAsHost || 0}
                </div>
              </div>
            )}

            {/* Action with Reason / Inputs */}
            {actionModal.type !== 'viewDetails' && (
              <div>
                <p style={{ color: '#475569', fontSize: '0.9rem' }}>
                  Please confirm the requested administrative action. This action will be permanently recorded in the platform audit log and notify the affected user(s).
                </p>

                {actionModal.type === 'refundPayment' && (
                  <div style={{ marginBottom: '1rem' }}>
                    <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.35rem' }}>
                      Refund Amount (₹)
                    </label>
                    <input
                      type="number"
                      value={actionModal.amount}
                      onChange={(e) => setActionModal({ ...actionModal, amount: e.target.value })}
                      className="admin-filter-input"
                      style={{ width: '100%' }}
                    />
                  </div>
                )}

                {actionModal.type === 'resolveReport' && (
                  <div style={{ marginBottom: '1rem' }}>
                    <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.35rem' }}>
                      Action on Reported Review
                    </label>
                    <select
                      value={actionModal.actionTaken}
                      onChange={(e) => setActionModal({ ...actionModal, actionTaken: e.target.value })}
                      className="admin-filter-select"
                      style={{ width: '100%' }}
                    >
                      <option value="REMOVE_REVIEW">Remove Review Completely</option>
                      <option value="HIDE_REVIEW">Hide Review from Public</option>
                      <option value="NO_ACTION">No Action (Keep Review)</option>
                    </select>
                  </div>
                )}

                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.35rem' }}>
                    Reason / Administrative Note
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Enter reason for audit record..."
                    value={actionModal.reason || actionModal.note}
                    onChange={(e) => setActionModal({
                      ...actionModal,
                      reason: e.target.value,
                      note: e.target.value
                    })}
                    className="admin-filter-input"
                    style={{ width: '100%', resize: 'vertical' }}
                  />
                </div>
              </div>
            )}

            <div className="admin-modal-actions">
              <button
                onClick={() => setActionModal({ isOpen: false, type: '', item: null, reason: '', amount: '', actionTaken: '', note: '' })}
                className="admin-btn admin-btn-outline"
              >
                Close
              </button>
              {actionModal.type !== 'viewDetails' && (
                <button
                  onClick={handleExecuteModalAction}
                  className="admin-btn admin-btn-primary"
                >
                  Confirm Action
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
