import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Zap,
  Plus,
  MapPin,
  Edit,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowLeft,
  RefreshCw,
  Sliders,
  DollarSign
} from 'lucide-react';
import { hostService } from '../../services';
import LoadingSpinner from '../../components/common/LoadingSpinner';

export const HostChargerListPage = () => {
  const [chargers, setChargers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const fetchChargers = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await hostService.getChargers();
      setChargers(res.data?.chargers || []);
    } catch (err) {
      setError(err.message || 'Failed to fetch chargers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchChargers();
  }, []);

  const handleStatusChange = async (chargerId, newStatus) => {
    try {
      setActionLoading(chargerId);
      setError(null);
      setSuccess(null);
      await hostService.updateChargerStatus(chargerId, newStatus);
      setSuccess(`Charger status successfully updated to ${newStatus}`);
      await fetchChargers();
    } catch (err) {
      setError(err.message || `Failed to update status to ${newStatus}`);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (chargerId, title) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete charger listing "${title}"?\n\nThis will remove the listing from active discovery while preserving historical records.`
    );
    if (!confirmed) return;

    try {
      setActionLoading(chargerId);
      setError(null);
      setSuccess(null);
      await hostService.deleteCharger(chargerId);
      setSuccess(`Charger "${title}" deleted successfully`);
      await fetchChargers();
    } catch (err) {
      setError(err.message || 'Failed to delete charger listing');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="chargers-page-container">
      {/* Top Header Bar */}
      <div className="chargers-header-row">
        <div className="chargers-header-titles">
          <Link to="/host/dashboard" className="btn btn-outline btn-sm mb-2">
            <ArrowLeft size={16} /> Back to Dashboard
          </Link>
          <h1 className="page-title">My Charger Listings</h1>
          <p className="page-subtitle">
            Manage your registered EV charging stations, technical specifications, and availability.
          </p>
        </div>

        <Link to="/host/chargers/new" className="btn btn-primary">
          <Plus size={18} /> Add New Charger
        </Link>
      </div>

      {/* Notifications */}
      {error && (
        <div className="auth-alert alert-error">
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="auth-alert alert-success">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      {/* Main Content Area */}
      {loading ? (
        <div className="loading-wrapper py-12">
          <LoadingSpinner size="medium" message="Loading your chargers..." />
        </div>
      ) : chargers.length === 0 ? (
        <div className="empty-state-card">
          <div className="empty-state-icon-box">
            <Zap size={48} className="text-primary" />
          </div>
          <h2 className="empty-state-title">You haven't added any chargers yet.</h2>
          <p className="empty-state-desc">
            Add your first charger to let drivers discover and book it.
          </p>
          <Link to="/host/chargers/new" className="btn btn-primary mt-4">
            <Plus size={18} /> Add Your First Charger
          </Link>
        </div>
      ) : (
        <div className="chargers-grid">
          {chargers.map((c) => {
            const isPending = c.verificationStatus === 'PENDING';
            const isApproved = c.verificationStatus === 'APPROVED';
            const isRejected = c.verificationStatus === 'REJECTED';
            const isActive = c.status === 'ACTIVE';
            const isUnlisted = c.status === 'UNLISTED';
            const isInactive = c.status === 'INACTIVE';
            const isBusy = actionLoading === c._id;

            return (
              <div key={c._id} className="charger-card">
                {/* Card Header */}
                <div className="charger-card-header">
                  <div className="charger-title-block">
                    <h3 className="charger-card-title">{c.title}</h3>
                    <div className="charger-location-tag">
                      <MapPin size={14} />
                      <span>{c.city}, {c.state}</span>
                    </div>
                  </div>

                  <div className="charger-status-badges">
                    <span className={`status-pill status-pill-${c.status.toLowerCase()}`}>
                      {c.status}
                    </span>
                    <span className={`verify-pill verify-pill-${c.verificationStatus.toLowerCase()}`}>
                      {c.verificationStatus}
                    </span>
                  </div>
                </div>

                {/* Card Specs */}
                <div className="charger-specs-grid">
                  <div className="charger-spec-item">
                    <span className="spec-label">Charger Type</span>
                    <span className="spec-value">{c.chargerType}</span>
                  </div>

                  <div className="charger-spec-item">
                    <span className="spec-label">Connector</span>
                    <span className="spec-value spec-badge-connector">{c.connectorType}</span>
                  </div>

                  <div className="charger-spec-item">
                    <span className="spec-label">Power Output</span>
                    <span className="spec-value highlight-power">{c.powerOutput} kW</span>
                  </div>

                  <div className="charger-spec-item">
                    <span className="spec-label">Pricing</span>
                    <span className="spec-value highlight-price">
                      ₹{c.pricing?.amount} / {c.pricing?.type === 'PER_KWH' ? 'kWh' : 'hr'}
                    </span>
                  </div>
                </div>

                {/* Verification Notice */}
                {isPending && (
                  <div className="charger-notice notice-pending">
                    <Clock size={14} />
                    <span>Awaiting Admin Verification. Cannot be made public until approved.</span>
                  </div>
                )}
                {isRejected && (
                  <div className="charger-notice notice-rejected">
                    <AlertTriangle size={14} />
                    <span>Listing rejected by Admin. Please update details to request re-review.</span>
                  </div>
                )}
                {isApproved && isInactive && (
                  <div className="charger-notice notice-approved">
                    <CheckCircle2 size={14} />
                    <span>Approved! Activate your listing to start accepting charging requests.</span>
                  </div>
                )}

                {/* Card Actions */}
                <div className="charger-card-actions">
                  <Link to={`/host/chargers/${c._id}`} className="btn btn-secondary btn-sm">
                    <Eye size={15} /> View
                  </Link>

                  <Link to={`/host/chargers/${c._id}/edit`} className="btn btn-secondary btn-sm">
                    <Edit size={15} /> Edit
                  </Link>

                  {/* Unlist action (when currently ACTIVE) */}
                  {isActive && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleStatusChange(c._id, 'UNLISTED')}
                      disabled={isBusy}
                      title="Temporarily unlist this charger"
                    >
                      <EyeOff size={15} /> Unlist
                    </button>
                  )}

                  {/* Reactivate action (when currently UNLISTED or INACTIVE, allowed ONLY if APPROVED) */}
                  {(isUnlisted || isInactive) && isApproved && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleStatusChange(c._id, 'ACTIVE')}
                      disabled={isBusy}
                      title="Reactivate charger for public booking"
                    >
                      <CheckCircle2 size={15} /> Reactivate
                    </button>
                  )}

                  {/* Delete action */}
                  <button
                    type="button"
                    className="btn btn-outline btn-sm btn-delete"
                    onClick={() => handleDelete(c._id, c.title)}
                    disabled={isBusy}
                    title="Delete listing"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default HostChargerListPage;
