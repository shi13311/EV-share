import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Car,
  Plus,
  Star,
  Trash2,
  Edit,
  Zap,
  BatteryCharging,
  ArrowLeft,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import { vehicleService } from '../../services';
import LoadingSpinner from '../../components/common/LoadingSpinner';

export const VehicleListPage = () => {
  const navigate = useNavigate();
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  const fetchVehicles = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await vehicleService.getVehicles();
      setVehicles(res.data?.vehicles || []);
    } catch (err) {
      setError(err.message || 'Failed to fetch vehicles');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVehicles();
  }, []);

  const handleSetPrimary = async (vehicleId) => {
    try {
      setError(null);
      await vehicleService.setPrimaryVehicle(vehicleId);
      setActionSuccess('Primary vehicle updated successfully!');
      await fetchVehicles();
    } catch (err) {
      setError(err.message || 'Failed to update primary vehicle');
    }
  };

  const handleDelete = async (vehicleId, make, model) => {
    const confirmed = window.confirm(`Are you sure you want to delete your ${make} ${model}?`);
    if (!confirmed) return;

    try {
      setError(null);
      await vehicleService.deleteVehicle(vehicleId);
      setActionSuccess('Vehicle removed successfully!');
      await fetchVehicles();
    } catch (err) {
      setError(err.message || 'Failed to delete vehicle');
    }
  };

  return (
    <div className="vehicles-page-container">
      <div className="vehicles-header-bar">
        <Link to="/driver/dashboard" className="btn btn-outline btn-sm">
          <ArrowLeft size={16} /> Back to Dashboard
        </Link>
        <Link to="/driver/vehicles/new" className="btn btn-primary btn-sm">
          <Plus size={16} /> Add Vehicle
        </Link>
      </div>

      <div className="vehicles-page-header">
        <h1 className="vehicles-title">My Registered Vehicles</h1>
        <p className="vehicles-subtitle">
          Manage your electric vehicles, charging connectors, and select your primary vehicle for charging slots.
        </p>
      </div>

      {actionSuccess && (
        <div className="auth-alert alert-success">
          <CheckCircle2 size={18} />
          <span>{actionSuccess}</span>
        </div>
      )}

      {error && (
        <div className="auth-alert alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <LoadingSpinner size="large" message="Loading your vehicles..." />
      ) : vehicles.length === 0 ? (
        <div className="empty-vehicles-card">
          <Car size={48} className="empty-vehicles-icon" />
          <h3>No Vehicles Registered Yet</h3>
          <p>Add your EV details to reserve charging slots and match with compatible charger hosts.</p>
          <Link to="/driver/vehicles/new" className="btn btn-primary btn-lg mt-4">
            <Plus size={18} /> Register Your First Vehicle
          </Link>
        </div>
      ) : (
        <div className="vehicles-grid">
          {vehicles.map((v) => (
            <div key={v._id} className={`vehicle-card ${v.isPrimary ? 'vehicle-card-primary' : ''}`}>
              <div className="vehicle-card-header">
                <div className="vehicle-card-title-group">
                  <h3 className="vehicle-name">{v.make} {v.model}</h3>
                  {v.variant && <span className="vehicle-variant">{v.variant}</span>}
                </div>
                {v.isPrimary ? (
                  <span className="badge-primary-vehicle">
                    <Star size={14} fill="currentColor" /> Primary Vehicle
                  </span>
                ) : (
                  <button
                    type="button"
                    className="btn btn-outline btn-xs make-primary-btn"
                    onClick={() => handleSetPrimary(v._id)}
                    title="Set as your primary vehicle"
                  >
                    <Star size={12} /> Set Primary
                  </button>
                )}
              </div>

              <div className="vehicle-card-reg-bar">
                <span className="reg-number-tag">{v.registrationNumber}</span>
                {v.year && <span className="vehicle-year-tag">{v.year}</span>}
              </div>

              <div className="vehicle-specs-list">
                <div className="spec-row">
                  <span className="spec-label">
                    <BatteryCharging size={16} /> Battery Capacity:
                  </span>
                  <span className="spec-value"><strong>{v.batteryCapacity}</strong> kWh</span>
                </div>

                <div className="spec-row">
                  <span className="spec-label">
                    <Zap size={16} /> Connector Type:
                  </span>
                  <span className="spec-badge-connector">{v.connectorType}</span>
                </div>

                <div className="spec-row">
                  <span className="spec-label">
                    <Car size={16} /> Charging Type:
                  </span>
                  <span className="spec-value">{v.chargingType}</span>
                </div>
              </div>

              <div className="vehicle-card-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => navigate(`/driver/vehicles/${v._id}/edit`)}
                >
                  <Edit size={14} /> Edit
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm delete-vehicle-btn"
                  onClick={() => handleDelete(v._id, v.make, v.model)}
                >
                  <Trash2 size={14} /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default VehicleListPage;
