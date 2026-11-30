import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Car, ArrowLeft, AlertCircle, Zap, ShieldCheck } from 'lucide-react';
import { vehicleService } from '../../services';
import LoadingSpinner from '../../components/common/LoadingSpinner';

const CONNECTOR_OPTIONS = [
  { value: 'CCS2', label: 'CCS Type 2 (Combined AC/DC Fast)' },
  { value: 'TYPE_2', label: 'Type 2 (Mennekes - AC Standard)' },
  { value: 'CHAdeMO', label: 'CHAdeMO (DC Fast Charging)' },
  { value: 'GB_T', label: 'GB/T (DC/AC standard)' },
  { value: 'OTHER', label: 'Other / Proprietary' }
];

export const VehicleFormPage = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = Boolean(id);

  const [formData, setFormData] = useState({
    vehicleName: '',
    connectorType: 'CCS2',
    registrationNumber: '',
    batteryCapacity: '',
    isPrimary: true
  });

  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(isEditMode);
  const [error, setError] = useState(null);

  // If in edit mode, fetch existing vehicle details
  useEffect(() => {
    if (isEditMode) {
      const fetchVehicle = async () => {
        try {
          setInitialLoading(true);
          const res = await vehicleService.getVehicleById(id);
          const v = res.data?.vehicle;
          if (v) {
            setFormData({
              vehicleName: `${v.make || ''} ${v.model || ''}`.trim(),
              connectorType: v.connectorType || 'CCS2',
              registrationNumber: v.registrationNumber || '',
              batteryCapacity: v.batteryCapacity || '',
              isPrimary: Boolean(v.isPrimary)
            });
          }
        } catch (err) {
          setError(err.message || 'Failed to load vehicle details');
        } finally {
          setInitialLoading(false);
        }
      };
      fetchVehicle();
    }
  }, [id, isEditMode]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
    setError(null);
  };

  const validate = () => {
    if (!formData.vehicleName.trim()) {
      return 'Vehicle Name / Model is required (e.g. Tata Nexon EV, MG ZS EV)';
    }
    if (!formData.connectorType) {
      return 'Charging connector type is required';
    }
    if (formData.batteryCapacity) {
      const cap = Number(formData.batteryCapacity);
      if (isNaN(cap) || cap <= 0) {
        return 'Battery capacity must be a positive number (> 0 kWh)';
      }
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const parts = formData.vehicleName.trim().split(' ');
      const make = parts[0] || 'EV';
      const model = parts.length > 1 ? parts.slice(1).join(' ') : 'Electric';

      const payload = {
        make,
        model,
        vehicleName: formData.vehicleName.trim(),
        connectorType: formData.connectorType,
        registrationNumber: formData.registrationNumber.trim()
          ? formData.registrationNumber.trim().toUpperCase().replace(/\s+/g, '')
          : `EV-${Math.floor(1000 + Math.random() * 9000)}`,
        batteryCapacity: formData.batteryCapacity && !isNaN(Number(formData.batteryCapacity))
          ? Number(formData.batteryCapacity)
          : 50,
        isPrimary: formData.isPrimary,
        chargingType: ['CCS2', 'CHAdeMO', 'GB_T'].includes(formData.connectorType) ? 'DC' : 'AC'
      };

      if (isEditMode) {
        await vehicleService.updateVehicle(id, payload);
      } else {
        await vehicleService.createVehicle(payload);
      }

      navigate('/driver/vehicles');
    } catch (err) {
      setError(err.message || 'Failed to save vehicle');
    } finally {
      setLoading(false);
    }
  };

  if (initialLoading) {
    return <LoadingSpinner size="large" message="Loading vehicle information..." />;
  }

  return (
    <div className="vehicle-form-container">
      <div className="form-header-bar mb-3">
        <Link to="/driver/vehicles" className="btn btn-outline btn-sm">
          <ArrowLeft size={16} /> Back to My Vehicles
        </Link>
      </div>

      <div className="vehicle-form-card" style={{ maxWidth: '540px', margin: '0 auto' }}>
        <div className="form-title-group mb-4">
          <div className="auth-icon-badge mb-2">
            <Car size={24} />
          </div>
          <h1 className="auth-title text-xl font-bold">
            {isEditMode ? 'Edit EV Details' : 'Add a New Vehicle'}
          </h1>
          <p className="auth-subtitle text-xs text-muted">
            {isEditMode
              ? 'Update your electric vehicle specifications'
              : 'Register your electric car to easily match and reserve compatible charging stations'}
          </p>
        </div>

        {error && (
          <div className="auth-alert alert-error mb-4">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="vehicle-edit-form">
          {/* Required Field 1: Vehicle Name / Model */}
          <div className="form-group mb-3">
            <label htmlFor="vehicleName" className="form-label font-bold text-sm">
              Vehicle Name / Model *
            </label>
            <input
              id="vehicleName"
              name="vehicleName"
              type="text"
              required
              className="form-input"
              placeholder="e.g. Tata Nexon EV, MG ZS EV, Tesla Model 3"
              value={formData.vehicleName}
              onChange={handleChange}
              disabled={loading}
              autoFocus
            />
            <small className="form-help-text">Enter the brand and model of your electric car.</small>
          </div>

          {/* Required Field 2: Charging Connector Type */}
          <div className="form-group mb-3">
            <label htmlFor="connectorType" className="form-label font-bold text-sm">
              Charging Connector Type *
            </label>
            <select
              id="connectorType"
              name="connectorType"
              required
              className="form-input"
              value={formData.connectorType}
              onChange={handleChange}
              disabled={loading}
            >
              {CONNECTOR_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
            <small className="form-help-text">Select the connector standard on your vehicle.</small>
          </div>

          {/* Optional Fields in a clean, compact box */}
          <div className="p-3 border rounded bg-slate-50 mb-3">
            <span className="text-2xs font-bold uppercase tracking-wider text-muted block mb-2">
              Additional Details (Optional)
            </span>

            <div className="form-group mb-2">
              <label htmlFor="registrationNumber" className="form-label text-xs">
                Registration / License Plate Number (Optional)
              </label>
              <input
                id="registrationNumber"
                name="registrationNumber"
                type="text"
                className="form-input uppercase text-sm"
                placeholder="e.g. DL01AB1234 (Auto-generated if left blank)"
                value={formData.registrationNumber}
                onChange={handleChange}
                disabled={loading}
              />
            </div>

            <div className="form-group mb-0">
              <label htmlFor="batteryCapacity" className="form-label text-xs">
                Battery Capacity in kWh (Optional)
              </label>
              <input
                id="batteryCapacity"
                name="batteryCapacity"
                type="number"
                step="0.1"
                min="0.1"
                className="form-input text-sm"
                placeholder="e.g. 40.5 (Default: 50 kWh)"
                value={formData.batteryCapacity}
                onChange={handleChange}
                disabled={loading}
              />
            </div>
          </div>

          {/* Primary Vehicle Checkbox */}
          <div className="form-group checkbox-group mb-4">
            <label className="checkbox-label flex items-center gap-2 cursor-pointer text-sm">
              <input
                type="checkbox"
                name="isPrimary"
                checked={formData.isPrimary}
                onChange={handleChange}
                disabled={loading}
              />
              <span>Set as primary vehicle for slot reservations</span>
            </label>
          </div>

          <div className="form-actions-bar flex gap-2 justify-end">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => navigate('/driver/vehicles')}
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
            >
              {loading ? (
                <LoadingSpinner size="small" message="Saving vehicle..." />
              ) : isEditMode ? (
                'Update Vehicle'
              ) : (
                'Save Vehicle'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default VehicleFormPage;
