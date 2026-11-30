import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Zap,
  Car,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Eye,
  EyeOff,
  MapPin,
  Check
} from 'lucide-react';
import { useAuth } from '../context';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const CONNECTOR_OPTIONS = [
  { value: 'CCS2', label: 'CCS Type 2 (Fast DC / Combo)' },
  { value: 'TYPE_2', label: 'Type 2 (AC - Mennekes)' },
  { value: 'CHAdeMO', label: 'CHAdeMO (DC Fast)' },
  { value: 'GB_T', label: 'GB/T' },
  { value: 'OTHER', label: 'Other / Standard' }
];

export const RegisterPage = () => {
  useDocumentTitle('Create Account');
  const navigate = useNavigate();
  const location = useLocation();
  const { register } = useAuth();

  // Role Selection ('driver' or 'host')
  // Check if role was passed via state or URL search param (e.g. ?role=host)
  const initialRole = () => {
    const searchParams = new URLSearchParams(location.search);
    const paramRole = searchParams.get('role');
    if (paramRole === 'host' || paramRole === 'driver') return paramRole;
    if (location.state?.role === 'host' || location.state?.role === 'driver') return location.state.role;
    if (location.state?.from === '/host/chargers/new' || location.state?.from?.pathname === '/host/chargers/new') return 'host';
    return 'driver';
  };

  const [selectedRole, setSelectedRole] = useState(initialRole);

  // Common Form Fields
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    mobile: '',
    password: '',
    confirmPassword: '',
    // Driver fields
    vehicleName: '',
    connectorType: 'CCS2',
    // Host fields
    chargerLocation: '',
    availableConnectors: ['TYPE_2', 'CCS2']
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));
    setError(null);
  };

  const handleRoleSelect = (role) => {
    setSelectedRole(role);
    setError(null);
  };

  const toggleHostConnector = (connVal) => {
    setFormData((prev) => {
      const exists = prev.availableConnectors.includes(connVal);
      const updated = exists
        ? prev.availableConnectors.filter((c) => c !== connVal)
        : [...prev.availableConnectors, connVal];
      return { ...prev, availableConnectors: updated };
    });
    setError(null);
  };

  const validateForm = () => {
    if (!formData.name.trim() || formData.name.trim().length < 2) {
      return 'Full name is required (minimum 2 characters)';
    }
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(formData.email.trim())) {
      return 'Please provide a valid email address';
    }
    const mobileRegex = /^\+?[0-9]{7,15}$/;
    if (!mobileRegex.test(formData.mobile.trim().replace(/[\s-]/g, ''))) {
      return 'Please provide a valid mobile number (7-15 digits)';
    }
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]).{8,}$/;
    if (!passwordRegex.test(formData.password)) {
      return 'Password must be at least 8 characters long and include an uppercase letter, lowercase letter, number, and special character';
    }
    if (formData.password !== formData.confirmPassword) {
      return 'Passwords do not match';
    }

    // Role-specific validation
    if (selectedRole === 'driver') {
      if (!formData.vehicleName.trim()) {
        return 'Please enter your Vehicle Name / Model (e.g. Tata Nexon EV)';
      }
      if (!formData.connectorType) {
        return 'Please select your EV charging connector type';
      }
    } else if (selectedRole === 'host') {
      if (!formData.chargerLocation.trim()) {
        return 'Please enter your Charger Location (city or area)';
      }
      if (!formData.availableConnectors || formData.availableConnectors.length === 0) {
        return 'Please select at least one connector type that your charging facility offers';
      }
    }

    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const payload = {
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        mobile: formData.mobile.trim(),
        password: formData.password,
        confirmPassword: formData.confirmPassword,
        role: selectedRole
      };

      if (selectedRole === 'driver') {
        payload.vehicleName = formData.vehicleName.trim();
        payload.connectorType = formData.connectorType;
      } else if (selectedRole === 'host') {
        payload.chargerLocation = formData.chargerLocation.trim();
        payload.availableConnectors = formData.availableConnectors;
      }

      const registeredUser = await register(payload);

      setSuccess(`Welcome to EV-Share, ${registeredUser.name}! Account created as ${selectedRole === 'host' ? 'Host' : 'Driver'}.`);

      // Post-registration redirects according to intended destination or authenticated role:
      const fromState = location.state?.from;
      const targetPath = typeof fromState === 'string' ? fromState : fromState?.pathname;

      setTimeout(() => {
        if (targetPath && targetPath.startsWith(`/${registeredUser.role}`)) {
          navigate(targetPath, { replace: true });
        } else if (registeredUser.role === 'host') {
          navigate(targetPath === '/host/chargers/new' ? '/host/chargers/new' : '/host/chargers', { replace: true });
        } else {
          navigate('/driver/chargers', { replace: true });
        }
      }, 1000);
    } catch (err) {
      setError(err.message || 'Registration failed. Please check your details and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card" style={{ maxWidth: '520px' }}>
        <div className="auth-header">
          <div className="auth-icon-badge">
            <Zap size={24} />
          </div>
          <h1 className="auth-title">Create an Account</h1>
          <p className="auth-subtitle">Join EV-Share to find or host charging stations</p>
        </div>

        {error && (
          <div className="auth-alert alert-error">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="auth-alert alert-success">
            <CheckCircle2 size={18} />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          {/* 1. Role Selection */}
          <div className="form-group mb-4">
            <label className="form-label font-bold text-sm">Select Your Account Type:</label>
            <div className="role-selector-grid">
              <button
                type="button"
                className={`role-option-btn ${selectedRole === 'driver' ? 'selected' : ''}`}
                onClick={() => handleRoleSelect('driver')}
              >
                <Car size={20} />
                <div className="role-option-text">
                  <strong>Driver</strong>
                  <small>Find and book EV charging slots</small>
                </div>
              </button>

              <button
                type="button"
                className={`role-option-btn ${selectedRole === 'host' ? 'selected' : ''}`}
                onClick={() => handleRoleSelect('host')}
              >
                <Zap size={20} />
                <div className="role-option-text">
                  <strong>Charger Host</strong>
                  <small>List and manage charging facilities</small>
                </div>
              </button>
            </div>
          </div>

          {/* 2. Common Fields */}
          <div className="form-group">
            <label htmlFor="name" className="form-label">Full Name *</label>
            <input
              id="name"
              name="name"
              type="text"
              required
              className="form-input"
              placeholder="e.g. John Doe"
              value={formData.name}
              onChange={handleChange}
              disabled={loading}
              autoComplete="name"
            />
          </div>

          <div className="form-group">
            <label htmlFor="mobile" className="form-label">Mobile Number *</label>
            <input
              id="mobile"
              name="mobile"
              type="tel"
              required
              className="form-input"
              placeholder="e.g. 9876543210"
              value={formData.mobile}
              onChange={handleChange}
              disabled={loading}
              autoComplete="tel"
            />
          </div>

          <div className="form-group">
            <label htmlFor="email" className="form-label">Email Address *</label>
            <input
              id="email"
              name="email"
              type="email"
              required
              className="form-input"
              placeholder="name@example.com"
              value={formData.email}
              onChange={handleChange}
              disabled={loading}
              autoComplete="email"
            />
          </div>

          {/* 3. Driver Role Fields */}
          {selectedRole === 'driver' && (
            <div className="role-specific-box p-3 border rounded bg-slate-50 mb-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-primary mb-2 flex items-center gap-1.5">
                <Car size={15} /> Driver EV Information
              </h4>

              <div className="form-group mb-2">
                <label htmlFor="vehicleName" className="form-label">Vehicle Name / Model *</label>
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
                />
              </div>

              <div className="form-group mb-0">
                <label htmlFor="connectorType" className="form-label">Charging Connector Type *</label>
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
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <small className="form-help-text">Used to match compatible stations automatically.</small>
              </div>
            </div>
          )}

          {/* 4. Host Role Fields */}
          {selectedRole === 'host' && (
            <div className="role-specific-box p-3 border rounded bg-slate-50 mb-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-primary mb-2 flex items-center gap-1.5">
                <MapPin size={15} /> Charger Host Setup
              </h4>

              <div className="form-group mb-3">
                <label htmlFor="chargerLocation" className="form-label">Charger Location *</label>
                <input
                  id="chargerLocation"
                  name="chargerLocation"
                  type="text"
                  required
                  className="form-input"
                  placeholder="e.g. Connaught Place, New Delhi or Sector 62, Noida"
                  value={formData.chargerLocation}
                  onChange={handleChange}
                  disabled={loading}
                />
                <small className="form-help-text">The general city or neighborhood of your charging point.</small>
              </div>

              <div className="form-group mb-0">
                <label className="form-label">Available Connector Types * (Select all offered)</label>
                <div className="connector-chips-grid flex flex-wrap gap-1.5 mt-1">
                  {CONNECTOR_OPTIONS.map((c) => {
                    const isSelected = formData.availableConnectors.includes(c.value);
                    return (
                      <button
                        key={c.value}
                        type="button"
                        className={`btn btn-xs ${isSelected ? 'btn-primary' : 'btn-outline'}`}
                        onClick={() => toggleHostConnector(c.value)}
                        disabled={loading}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                      >
                        {isSelected && <Check size={12} />}
                        <span>{c.label.split(' ')[0]}</span>
                      </button>
                    );
                  })}
                </div>
                <small className="form-help-text mt-1 block">
                  Selected: {formData.availableConnectors.length} connector type(s).
                </small>
              </div>
            </div>
          )}

          {/* 5. Password Fields with Show/Hide */}
          <div className="form-group">
            <label htmlFor="password" className="form-label">Password *</label>
            <div className="password-input-wrapper" style={{ position: 'relative' }}>
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                className="form-input"
                placeholder="At least 8 chars (uppercase, lowercase, number, special)"
                value={formData.password}
                onChange={handleChange}
                disabled={loading}
                autoComplete="new-password"
                style={{ paddingRight: '2.5rem' }}
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute',
                  right: '0.75rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: '#64748b',
                  display: 'flex',
                  alignItems: 'center'
                }}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="confirmPassword" className="form-label">Confirm Password *</label>
            <div className="password-input-wrapper" style={{ position: 'relative' }}>
              <input
                id="confirmPassword"
                name="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                required
                className="form-input"
                placeholder="Repeat your password"
                value={formData.confirmPassword}
                onChange={handleChange}
                disabled={loading}
                autoComplete="new-password"
                style={{ paddingRight: '2.5rem' }}
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                style={{
                  position: 'absolute',
                  right: '0.75rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: '#64748b',
                  display: 'flex',
                  alignItems: 'center'
                }}
              >
                {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-block btn-lg mt-2"
            disabled={loading}
          >
            {loading ? (
              <LoadingSpinner size="small" message="Creating account..." />
            ) : (
              <>
                <span>Register as {selectedRole === 'host' ? 'Charger Host' : 'Driver'}</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>

        <div className="auth-footer">
          <p>
            Already have an account? <Link to="/login" className="auth-link">Sign In</Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;
