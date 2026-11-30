import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Zap,
  MapPin,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Edit,
  Trash2,
  EyeOff,
  DollarSign,
  Activity,
  Layers,
  Check,
  Compass,
  Tag
} from 'lucide-react';
import { hostService } from '../../services';
import LoadingSpinner from '../../components/common/LoadingSpinner';

export const HostChargerDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [charger, setCharger] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const fetchCharger = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await hostService.getChargerById(id);
      setCharger(res.data?.charger);
    } catch (err) {
      setError(err.message || 'Failed to load charger details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCharger();
  }, [id]);

  const handleStatusChange = async (newStatus) => {
    try {
      setActionLoading(true);
      setError(null);
      setSuccess(null);
      await hostService.updateChargerStatus(id, newStatus);
      setSuccess(`Listing status changed to ${newStatus}`);
      await fetchCharger();
    } catch (err) {
      setError(err.message || `Failed to change status to ${newStatus}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async () => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${charger.title}"?\n\nThis will remove it from active listings.`
    );
    if (!confirmed) return;

    try {
      setActionLoading(true);
      setError(null);
      await hostService.deleteCharger(id);
      navigate('/host/chargers');
    } catch (err) {
      setError(err.message || 'Failed to delete charger listing');
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="chargers-page-container">
        <LoadingSpinner size="large" message="Loading charger specifications..." />
      </div>
    );
  }

  if (!charger) {
    return (
      <div className="chargers-page-container">
        <div className="empty-state-card">
          <h2>Charger Not Found</h2>
          <p>The requested charging listing does not exist or you do not have permission to view it.</p>
          <Link to="/host/chargers" className="btn btn-primary mt-4">
            <ArrowLeft size={16} /> Back to My Chargers
          </Link>
        </div>
      </div>
    );
  }

  const isApproved = charger.verificationStatus === 'APPROVED';
  const isActive = charger.status === 'ACTIVE';
  const isUnlisted = charger.status === 'UNLISTED';
  const isInactive = charger.status === 'INACTIVE';

  return (
    <div className="chargers-page-container">
      {/* Top Header Bar */}
      <div className="chargers-header-row">
        <div>
          <Link to="/host/chargers" className="btn btn-outline btn-sm mb-2">
            <ArrowLeft size={16} /> Back to My Chargers
          </Link>
          <h1 className="page-title">{charger.title}</h1>
          <div className="charger-location-tag text-base">
            <MapPin size={16} />
            <span>{charger.address}, {charger.city}, {charger.state} - {charger.postalCode}</span>
          </div>
        </div>

        {/* Quick Top Actions */}
        <div className="flex gap-2">
          <Link to={`/host/chargers/${charger._id}/availability`} className="btn btn-outline">
            <Clock size={16} /> Manage Availability
          </Link>

          <Link to={`/host/chargers/${charger._id}/edit`} className="btn btn-secondary">
            <Edit size={16} /> Edit Listing
          </Link>

          {isActive && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => handleStatusChange('UNLISTED')}
              disabled={actionLoading}
            >
              <EyeOff size={16} /> Unlist
            </button>
          )}

          {(isUnlisted || isInactive) && isApproved && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => handleStatusChange('ACTIVE')}
              disabled={actionLoading}
            >
              <CheckCircle2 size={16} /> Reactivate
            </button>
          )}

          <button
            type="button"
            className="btn btn-outline btn-delete"
            onClick={handleDelete}
            disabled={actionLoading}
            title="Delete Listing"
          >
            <Trash2 size={16} />
          </button>
        </div>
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

      {/* Status & Verification Banners */}
      <div className="detail-status-banner">
        <div className="status-banner-item">
          <span className="banner-label">Listing Status:</span>
          <span className={`status-pill status-pill-${charger.status.toLowerCase()}`}>
            {charger.status}
          </span>
          <span className="banner-subtext">
            {isActive && 'Publicly discoverable by EV drivers for charging.'}
            {isUnlisted && 'Temporarily paused by host. Drivers cannot view or book this listing.'}
            {isInactive && 'Inactive pending verification. Needs Admin approval before activation.'}
          </span>
        </div>

        <div className="status-banner-item">
          <span className="banner-label">Admin Verification:</span>
          <span className={`verify-pill verify-pill-${charger.verificationStatus.toLowerCase()}`}>
            {charger.verificationStatus}
          </span>
          <span className="banner-subtext">
            {charger.verificationStatus === 'APPROVED' && 'Verified by platform administrators.'}
            {charger.verificationStatus === 'PENDING' && 'Under review by platform admins.'}
            {charger.verificationStatus === 'REJECTED' && 'Rejected by admins. Update specs to request re-review.'}
          </span>
        </div>
      </div>

      {/* Specification Details Grid */}
      <div className="detail-sections-grid">
        {/* Technical Hardware Specs */}
        <div className="detail-card">
          <h3 className="detail-card-title">
            <Zap size={18} className="text-primary" /> Technical Specifications
          </h3>
          <div className="detail-list">
            <div className="detail-row">
              <span className="detail-key">Charger Type</span>
              <span className="detail-val">{charger.chargerType}</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Connector Standard</span>
              <span className="detail-val spec-badge-connector">{charger.connectorType}</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Power Output</span>
              <span className="detail-val highlight-power">{charger.powerOutput} kW</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Charging Speed</span>
              <span className="detail-val">{charger.chargingSpeed}</span>
            </div>
          </div>
        </div>

        {/* Pricing & Commercials */}
        <div className="detail-card">
          <h3 className="detail-card-title">
            <DollarSign size={18} className="text-primary" /> Pricing Configuration
          </h3>
          <div className="detail-list">
            <div className="detail-row">
              <span className="detail-key">Billing Model</span>
              <span className="detail-val">{charger.pricing?.type}</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Rate / Unit</span>
              <span className="detail-val highlight-price">
                ₹{charger.pricing?.amount} {charger.pricing?.currency || 'INR'}
              </span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Pricing Description</span>
              <span className="detail-val text-muted">
                {charger.pricing?.type === 'PER_KWH'
                  ? 'Drivers pay strictly for electrical energy consumed (kWh).'
                  : charger.pricing?.type === 'PER_HOUR'
                  ? 'Drivers pay an hourly parking and charging fee.'
                  : 'Fixed session flat fee.'}
              </span>
            </div>
          </div>
        </div>

        {/* Location & GeoJSON */}
        <div className="detail-card">
          <h3 className="detail-card-title">
            <Compass size={18} className="text-primary" /> Location & Geolocation
          </h3>
          <div className="detail-list">
            <div className="detail-row">
              <span className="detail-key">Street Address</span>
              <span className="detail-val">{charger.address}</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">City / State</span>
              <span className="detail-val">{charger.city}, {charger.state}</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Postal Code</span>
              <span className="detail-val">{charger.postalCode}</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">Country</span>
              <span className="detail-val">{charger.country}</span>
            </div>
            <div className="detail-row">
              <span className="detail-key">GeoJSON Coordinates</span>
              <span className="detail-val font-mono text-sm">
                [{charger.location?.coordinates?.[0]?.toFixed(5)}, {charger.location?.coordinates?.[1]?.toFixed(5)}]
                <span className="text-muted block text-xs">(Longitude, Latitude)</span>
              </span>
            </div>
          </div>
        </div>

        {/* Description & Amenities */}
        <div className="detail-card">
          <h3 className="detail-card-title">
            <Layers size={18} className="text-primary" /> Amenities & Access Notes
          </h3>
          <div className="detail-desc-box">
            <p className="detail-description-text">
              {charger.description || 'No detailed access instructions provided.'}
            </p>
          </div>

          <div className="mt-4">
            <h4 className="text-xs uppercase text-muted font-bold tracking-wider mb-2">Available Amenities</h4>
            {charger.amenities?.length > 0 ? (
              <div className="amenity-tags-container">
                {charger.amenities.map((a) => (
                  <span key={a} className="amenity-tag">
                    <Check size={12} /> {a}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">No specific amenities listed.</p>
            )}
          </div>
        </div>
      </div>

      {/* Images Section if any */}
      {charger.images?.length > 0 && (
        <div className="detail-images-section">
          <h3 className="detail-card-title mb-3">Charger Gallery</h3>
          <div className="detail-images-grid">
            {charger.images.map((img, i) => (
              <div key={i} className="detail-image-card">
                <img src={img.url} alt={img.caption || charger.title} className="detail-img" />
                {img.caption && <div className="detail-image-caption">{img.caption}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default HostChargerDetailPage;
