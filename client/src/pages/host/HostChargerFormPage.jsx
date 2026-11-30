import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Info,
  Plus,
  Trash2,
  Compass,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { hostService, chargerService } from '../../services';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { useAuth } from '../../context';
import {
  CHARGER_TYPES,
  CONNECTOR_TYPES,
  CHARGING_SPEEDS,
  PRICING_TYPES,
  AMENITIES_LIST
} from '../../utils/constants';

export const HostChargerFormPage = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useAuth();
  const isEditing = Boolean(id);

  // Form State
  const [formData, setFormData] = useState({
    // 1. Basic Info
    title: '',
    description: '',
    // 2. Location
    address: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India',
    latitude: '',
    longitude: '',
    // 3. Charger Details
    chargerType: 'WALLBOX',
    connectorType: 'TYPE_2',
    powerOutput: '7.4',
    chargingSpeed: 'NORMAL',
    // 4. Pricing
    pricingType: 'PER_KWH',
    pricingAmount: '12',
    currency: 'INR',
    // 5. Amenities
    amenities: ['Parking', 'CCTV'],
    // 6. Images
    images: [{ url: '', caption: '' }]
  });

  // Prefill Host Registration Preferences if available
  useEffect(() => {
    if (!isEditing && user) {
      if (user.hostLocation) {
        setFormData((prev) => ({
          ...prev,
          city: prev.city || user.hostLocation.split(',')[0].trim(),
          address: prev.address || user.hostLocation
        }));
      }
      if (user.hostConnectors && user.hostConnectors.length > 0) {
        setFormData((prev) => ({
          ...prev,
          connectorType: prev.connectorType || user.hostConnectors[0]
        }));
      }
    }
  }, [user, isEditing]);

  const [existingCharger, setExistingCharger] = useState(null);
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(isEditing);
  const [error, setError] = useState(null);
  const [geocodingLoading, setGeocodingLoading] = useState(false);
  const [geocodingSuccess, setGeocodingSuccess] = useState(null);

  const handleAutoDetectCoordinates = async () => {
    const addressParts = [formData.address, formData.city, formData.state, formData.postalCode]
      .filter((p) => p && p.trim())
      .join(', ');

    if (!addressParts) {
      setError('Please fill in the Street Address, City, or Postal Code first.');
      return;
    }

    try {
      setGeocodingLoading(true);
      setError(null);
      setGeocodingSuccess(null);

      const res = await chargerService.geocodeLocation(addressParts);
      const geo = res?.data;

      if (geo?.latitude !== undefined && geo?.longitude !== undefined) {
        setFormData((prev) => ({
          ...prev,
          latitude: String(geo.latitude),
          longitude: String(geo.longitude)
        }));
        setGeocodingSuccess(
          `Coordinates resolved: [${geo.latitude}, ${geo.longitude}] (${geo.displayName || geo.city})`
        );
      } else {
        throw new Error('Could not resolve location coordinates');
      }
    } catch (err) {
      setError(
        `Automatic coordinate detection failed for "${addressParts}". Please check address details or enter coordinates manually.`
      );
    } finally {
      setGeocodingLoading(false);
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError('Browser geolocation is not supported on this device.');
      return;
    }

    setGeocodingLoading(true);
    setError(null);
    setGeocodingSuccess(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFormData((prev) => ({
          ...prev,
          latitude: String(pos.coords.latitude.toFixed(6)),
          longitude: String(pos.coords.longitude.toFixed(6))
        }));
        setGeocodingSuccess('Captured precise coordinates from your device GPS.');
        setGeocodingLoading(false);
      },
      (err) => {
        setGeocodingLoading(false);
        setError(
          err.code === 1
            ? 'GPS location permission was denied.'
            : 'Unable to retrieve device GPS location.'
        );
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  // Load existing charger for edit mode
  useEffect(() => {
    if (!isEditing) return;

    const loadCharger = async () => {
      try {
        setPageLoading(true);
        const res = await hostService.getChargerById(id);
        const c = res.data?.charger;
        setExistingCharger(c);

        setFormData({
          title: c.title || '',
          description: c.description || '',
          address: c.address || '',
          city: c.city || '',
          state: c.state || '',
          postalCode: c.postalCode || '',
          country: c.country || 'India',
          latitude: c.location?.coordinates?.[1] !== undefined ? String(c.location.coordinates[1]) : '',
          longitude: c.location?.coordinates?.[0] !== undefined ? String(c.location.coordinates[0]) : '',
          chargerType: c.chargerType || 'WALLBOX',
          connectorType: c.connectorType || 'TYPE_2',
          powerOutput: c.powerOutput !== undefined ? String(c.powerOutput) : '7.4',
          chargingSpeed: c.chargingSpeed || 'NORMAL',
          pricingType: c.pricing?.type || 'PER_KWH',
          pricingAmount: c.pricing?.amount !== undefined ? String(c.pricing.amount) : '12',
          currency: c.pricing?.currency || 'INR',
          amenities: Array.isArray(c.amenities) ? c.amenities : [],
          images: Array.isArray(c.images) && c.images.length > 0
            ? c.images.map((img) => ({ url: img.url || '', caption: img.caption || '' }))
            : [{ url: '', caption: '' }]
        });
      } catch (err) {
        setError(err.message || 'Failed to load charger details');
      } finally {
        setPageLoading(false);
      }
    };

    loadCharger();
  }, [id, isEditing]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));
    setError(null);
  };

  const handleAmenityToggle = (amenity) => {
    setFormData((prev) => {
      const exists = prev.amenities.includes(amenity);
      return {
        ...prev,
        amenities: exists
          ? prev.amenities.filter((a) => a !== amenity)
          : [...prev.amenities, amenity]
      };
    });
  };

  const handleImageChange = (index, field, value) => {
    setFormData((prev) => {
      const updated = [...prev.images];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, images: updated };
    });
  };

  const handleAddImageRow = () => {
    setFormData((prev) => ({
      ...prev,
      images: [...prev.images, { url: '', caption: '' }]
    }));
  };

  const handleRemoveImageRow = (index) => {
    setFormData((prev) => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index)
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Frontend validations
    if (!formData.title.trim() || formData.title.trim().length < 3) {
      setError('Title must be at least 3 characters');
      return;
    }
    if (!formData.address.trim() || !formData.city.trim() || !formData.state.trim() || !formData.postalCode.trim()) {
      setError('All address fields (Address, City, State, Postal Code) are required');
      return;
    }

    const lat = Number(formData.latitude);
    const lng = Number(formData.longitude);
    if (isNaN(lat) || lat < -90 || lat > 90) {
      setError('Please provide a valid latitude (-90 to +90)');
      return;
    }
    if (isNaN(lng) || lng < -180 || lng > 180) {
      setError('Please provide a valid longitude (-180 to +180)');
      return;
    }

    const power = Number(formData.powerOutput);
    if (isNaN(power) || power <= 0) {
      setError('Power output must be a positive number in kW (e.g. 7.4 or 22)');
      return;
    }

    const price = Number(formData.pricingAmount);
    if (isNaN(price) || price <= 0) {
      setError('Pricing amount must be greater than 0');
      return;
    }

    const cleanedImages = formData.images
      .filter((img) => img.url && img.url.trim().length > 0)
      .map((img) => ({ url: img.url.trim(), caption: img.caption.trim() }));

    const payload = {
      title: formData.title.trim(),
      description: formData.description.trim(),
      address: formData.address.trim(),
      city: formData.city.trim(),
      state: formData.state.trim(),
      postalCode: formData.postalCode.trim(),
      country: formData.country.trim() || 'India',
      latitude: lat,
      longitude: lng,
      chargerType: formData.chargerType,
      connectorType: formData.connectorType,
      powerOutput: power,
      chargingSpeed: formData.chargingSpeed,
      pricing: {
        type: formData.pricingType,
        amount: price,
        currency: formData.currency.trim().toUpperCase() || 'INR'
      },
      amenities: formData.amenities,
      images: cleanedImages
    };

    try {
      setLoading(true);
      setError(null);

      if (isEditing) {
        await hostService.updateCharger(id, payload);
      } else {
        await hostService.createCharger(payload);
      }

      navigate('/host/chargers');
    } catch (err) {
      setError(err.message || `Failed to ${isEditing ? 'update' : 'create'} charger listing`);
    } finally {
      setLoading(false);
    }
  };

  if (pageLoading) {
    return (
      <div className="chargers-page-container">
        <LoadingSpinner size="large" message="Loading charger information..." />
      </div>
    );
  }

  const isApprovedCharger = existingCharger?.verificationStatus === 'APPROVED';

  return (
    <div className="chargers-page-container">
      {/* Top Header */}
      <div className="chargers-header-row">
        <div>
          <Link to="/host/chargers" className="btn btn-outline btn-sm mb-2">
            <ArrowLeft size={16} /> Back to Charger Listings
          </Link>
          <h1 className="page-title">
            {isEditing ? 'Edit Charger Listing' : 'List a New EV Charger'}
          </h1>
          <p className="page-subtitle">
            Provide accurate specifications and location coordinates for peer-to-peer charging.
          </p>
        </div>
      </div>

      {/* Re-verification Warning Banner for Approved Chargers */}
      {isEditing && isApprovedCharger && (
        <div className="charger-notice notice-warning mb-4">
          <Info size={18} />
          <div>
            <strong>Re-verification Rule:</strong> This charger is currently <strong>APPROVED</strong>. Modifying material
            specifications (Location, Charger Type, Connector, Power Output) will return its verification status to{' '}
            <strong>PENDING</strong> and set its listing status to <strong>INACTIVE</strong> until re-verified.
          </div>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div className="auth-alert alert-error">
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Main Form */}
      <form onSubmit={handleSubmit} className="charger-form">
        {/* Section 1: Basic Information */}
        <div className="form-card-section">
          <div className="section-header">
            <div className="section-number">1</div>
            <div>
              <h2 className="section-title">Basic Information</h2>
              <p className="section-desc">Give your charging station an identifiable title and description.</p>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group col-span-2">
              <label htmlFor="title" className="form-label">Charger Listing Title *</label>
              <input
                id="title"
                name="title"
                type="text"
                required
                className="form-input"
                placeholder="e.g. GreenPark 22kW Fast Wallbox"
                value={formData.title}
                onChange={handleInputChange}
                disabled={loading}
              />
            </div>

            <div className="form-group col-span-2">
              <label htmlFor="description" className="form-label">Description (Optional)</label>
              <textarea
                id="description"
                name="description"
                rows={3}
                className="form-input"
                placeholder="Describe your location, access instructions, nearby landmarks, or gate timings..."
                value={formData.description}
                onChange={handleInputChange}
                disabled={loading}
              />
            </div>
          </div>
        </div>

        {/* Section 2: Structured Location */}
        <div className="form-card-section">
          <div className="section-header">
            <div className="section-number">2</div>
            <div>
              <h2 className="section-title">Location & Coordinates</h2>
              <p className="section-desc">Structured address and GeoJSON coordinates for map searches.</p>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group col-span-2">
              <label htmlFor="address" className="form-label">Street Address *</label>
              <input
                id="address"
                name="address"
                type="text"
                required
                className="form-input"
                placeholder="e.g. House 45, Sector 21 Road"
                value={formData.address}
                onChange={handleInputChange}
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label htmlFor="city" className="form-label">City *</label>
              <input
                id="city"
                name="city"
                type="text"
                required
                className="form-input"
                placeholder="e.g. Gurugram"
                value={formData.city}
                onChange={handleInputChange}
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label htmlFor="state" className="form-label">State *</label>
              <input
                id="state"
                name="state"
                type="text"
                required
                className="form-input"
                placeholder="e.g. Haryana"
                value={formData.state}
                onChange={handleInputChange}
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label htmlFor="postalCode" className="form-label">Postal / PIN Code *</label>
              <input
                id="postalCode"
                name="postalCode"
                type="text"
                required
                className="form-input"
                placeholder="e.g. 122016"
                value={formData.postalCode}
                onChange={handleInputChange}
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label htmlFor="country" className="form-label">Country</label>
              <input
                id="country"
                name="country"
                type="text"
                className="form-input"
                value={formData.country}
                onChange={handleInputChange}
                disabled={loading}
              />
            </div>

            {/* Geolocation Assistance Toolbar */}
            <div className="col-span-2" style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', margin: '6px 0 12px 0' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAutoDetectCoordinates}
                disabled={loading || geocodingLoading}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                {geocodingLoading ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <Sparkles size={14} />
                )}
                <span>Auto-Detect Coordinates from Address</span>
              </button>

              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleUseCurrentLocation}
                disabled={loading || geocodingLoading}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <Compass size={14} />
                <span>Use Current Location</span>
              </button>

              {geocodingSuccess && (
                <div style={{ color: '#059669', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <CheckCircle2 size={14} />
                  <span>{geocodingSuccess}</span>
                </div>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="latitude" className="form-label">Latitude (-90 to +90) *</label>
              <input
                id="latitude"
                name="latitude"
                type="number"
                step="any"
                required
                className="form-input"
                placeholder="e.g. 28.4595"
                value={formData.latitude}
                onChange={handleInputChange}
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label htmlFor="longitude" className="form-label">Longitude (-180 to +180) *</label>
              <input
                id="longitude"
                name="longitude"
                type="number"
                step="any"
                required
                className="form-input"
                placeholder="e.g. 77.0266"
                value={formData.longitude}
                onChange={handleInputChange}
                disabled={loading}
              />
            </div>
          </div>
        </div>

        {/* Section 3: Technical Specifications */}
        <div className="form-card-section">
          <div className="section-header">
            <div className="section-number">3</div>
            <div>
              <h2 className="section-title">Charger Details & Technical Specs</h2>
              <p className="section-desc">Hardware standards and electrical power outputs.</p>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="chargerType" className="form-label">Charger Type *</label>
              <select
                id="chargerType"
                name="chargerType"
                className="form-select"
                value={formData.chargerType}
                onChange={handleInputChange}
                disabled={loading}
              >
                {CHARGER_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="connectorType" className="form-label">Connector Type *</label>
              <select
                id="connectorType"
                name="connectorType"
                className="form-select"
                value={formData.connectorType}
                onChange={handleInputChange}
                disabled={loading}
              >
                {CONNECTOR_TYPES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="powerOutput" className="form-label">Power Output (kW) *</label>
              <input
                id="powerOutput"
                name="powerOutput"
                type="number"
                step="0.1"
                min="0.1"
                required
                className="form-input"
                placeholder="e.g. 7.4, 11, 22, 50"
                value={formData.powerOutput}
                onChange={handleInputChange}
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label htmlFor="chargingSpeed" className="form-label">Charging Speed Category</label>
              <select
                id="chargingSpeed"
                name="chargingSpeed"
                className="form-select"
                value={formData.chargingSpeed}
                onChange={handleInputChange}
                disabled={loading}
              >
                {CHARGING_SPEEDS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Section 4: Pricing Model */}
        <div className="form-card-section">
          <div className="section-header">
            <div className="section-number">4</div>
            <div>
              <h2 className="section-title">Pricing Configuration</h2>
              <p className="section-desc">Structured billing model for drivers.</p>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="pricingType" className="form-label">Pricing Model *</label>
              <select
                id="pricingType"
                name="pricingType"
                className="form-select"
                value={formData.pricingType}
                onChange={handleInputChange}
                disabled={loading}
              >
                {PRICING_TYPES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="pricingAmount" className="form-label">Price Amount (INR) *</label>
              <input
                id="pricingAmount"
                name="pricingAmount"
                type="number"
                step="0.5"
                min="0.1"
                required
                className="form-input"
                placeholder="e.g. 15"
                value={formData.pricingAmount}
                onChange={handleInputChange}
                disabled={loading}
              />
            </div>
          </div>
        </div>

        {/* Section 5: Available Amenities */}
        <div className="form-card-section">
          <div className="section-header">
            <div className="section-number">5</div>
            <div>
              <h2 className="section-title">Amenities & Facilities</h2>
              <p className="section-desc">Select on-site conveniences offered to drivers while charging.</p>
            </div>
          </div>

          <div className="amenities-selector-grid">
            {AMENITIES_LIST.map((amenity) => {
              const isSelected = formData.amenities.includes(amenity);
              return (
                <button
                  type="button"
                  key={amenity}
                  className={`amenity-chip-btn ${isSelected ? 'active' : ''}`}
                  onClick={() => handleAmenityToggle(amenity)}
                  disabled={loading}
                >
                  <span className="amenity-checkbox-dot" />
                  <span>{amenity}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Section 6: Photos & Images */}
        <div className="form-card-section">
          <div className="section-header">
            <div className="section-number">6</div>
            <div>
              <h2 className="section-title">Charger Images</h2>
              <p className="section-desc">Add image URLs representing the charger unit and surroundings.</p>
            </div>
          </div>

          <div className="images-input-list">
            {formData.images.map((img, idx) => (
              <div key={idx} className="image-input-row">
                <input
                  type="url"
                  className="form-input flex-1"
                  placeholder="https://images.example.com/charger.jpg"
                  value={img.url}
                  onChange={(e) => handleImageChange(idx, 'url', e.target.value)}
                  disabled={loading}
                />
                <input
                  type="text"
                  className="form-input w-48"
                  placeholder="Caption (e.g. Driveway view)"
                  value={img.caption}
                  onChange={(e) => handleImageChange(idx, 'caption', e.target.value)}
                  disabled={loading}
                />
                {formData.images.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm btn-delete"
                    onClick={() => handleRemoveImageRow(idx)}
                    disabled={loading}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            ))}

            <button
              type="button"
              className="btn btn-secondary btn-sm mt-2"
              onClick={handleAddImageRow}
              disabled={loading}
            >
              <Plus size={15} /> Add Another Image URL
            </button>
          </div>
        </div>

        {/* Form Actions */}
        <div className="form-card-actions">
          <Link to="/host/chargers" className="btn btn-secondary" disabled={loading}>
            Cancel
          </Link>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? (
              <LoadingSpinner size="small" message="Saving Charger Listing..." />
            ) : isEditing ? (
              'Save Changes'
            ) : (
              'Create Charger Listing'
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

export default HostChargerFormPage;
