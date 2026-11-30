import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  User,
  Mail,
  Phone,
  Shield,
  Calendar,
  Edit3,
  Layers,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Zap
} from 'lucide-react';
import { useAuth } from '../../context';
import { hostService } from '../../services';
import LoadingSpinner from '../../components/common/LoadingSpinner';

export const HostProfilePage = () => {
  const { user, checkAuthStatus } = useAuth();

  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({
    name: user?.name || '',
    mobile: user?.mobile || '',
    profileImage: user?.profileImage || ''
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const handleChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value
    }));
    setError(null);
  };

  const handleEditToggle = () => {
    setIsEditing(!isEditing);
    setError(null);
    setSuccess(null);
    if (!isEditing) {
      setFormData({
        name: user?.name || '',
        mobile: user?.mobile || '',
        profileImage: user?.profileImage || ''
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || formData.name.trim().length < 2) {
      setError('Full name must be at least 2 characters');
      return;
    }
    const mobileRegex = /^\+?[0-9]{7,15}$/;
    if (!mobileRegex.test(formData.mobile.trim().replace(/[\s-]/g, ''))) {
      setError('Please provide a valid mobile phone number (7-15 digits)');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      await hostService.updateProfile({
        name: formData.name.trim(),
        mobile: formData.mobile.trim(),
        profileImage: formData.profileImage.trim() || null
      });

      // Refresh central authentication state
      await checkAuthStatus();
      setSuccess('Host profile updated successfully!');
      setIsEditing(false);
    } catch (err) {
      setError(err.message || 'Failed to update host profile');
    } finally {
      setLoading(false);
    }
  };

  const formattedDate = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      })
    : 'N/A';

  return (
    <div className="profile-page-container">
      <div className="profile-header-bar">
        <Link to="/host/dashboard" className="btn btn-outline btn-sm">
          <ArrowLeft size={16} /> Back to Dashboard
        </Link>
        <Link to="/host/chargers" className="btn btn-secondary btn-sm">
          <Layers size={16} /> My Chargers
        </Link>
      </div>

      <div className="profile-card">
        <div className="profile-hero">
          <div className="profile-avatar-box">
            {user?.profileImage ? (
              <img src={user.profileImage} alt={user.name} className="profile-avatar-img" />
            ) : (
              <User size={48} className="profile-avatar-placeholder" />
            )}
          </div>
          <div className="profile-hero-info">
            <h1 className="profile-name">{user?.name}</h1>
            <div className="profile-badges-row">
              <span className={`status-badge ${user?.status === 'active' ? 'status-healthy' : 'status-unhealthy'}`}>
                <span className="status-dot" /> {user?.status}
              </span>
              <span className="user-role-badge role-host">Charger Host</span>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-outline btn-sm profile-edit-btn"
            onClick={handleEditToggle}
          >
            <Edit3 size={16} /> {isEditing ? 'Cancel Editing' : 'Edit Profile'}
          </button>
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

        {isEditing ? (
          <form onSubmit={handleSubmit} className="profile-edit-form">
            <h3 className="section-subtitle-sm">Edit Host Profile</h3>
            <div className="form-group">
              <label htmlFor="name" className="form-label">Full Name</label>
              <input
                id="name"
                name="name"
                type="text"
                required
                className="form-input"
                value={formData.name}
                onChange={handleChange}
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label htmlFor="email" className="form-label">Email Address (Read-only)</label>
              <input
                id="email"
                type="email"
                readOnly
                disabled
                className="form-input form-input-disabled"
                value={user?.email || ''}
              />
              <small className="form-help-text">Email address cannot be changed.</small>
            </div>

            <div className="form-group">
              <label htmlFor="mobile" className="form-label">Mobile Number</label>
              <input
                id="mobile"
                name="mobile"
                type="tel"
                required
                className="form-input"
                value={formData.mobile}
                onChange={handleChange}
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label htmlFor="profileImage" className="form-label">Profile Image URL (Optional)</label>
              <input
                id="profileImage"
                name="profileImage"
                type="url"
                className="form-input"
                placeholder="https://example.com/avatar.jpg"
                value={formData.profileImage}
                onChange={handleChange}
                disabled={loading}
              />
            </div>

            <div className="profile-form-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleEditToggle}
                disabled={loading}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={loading}
              >
                {loading ? <LoadingSpinner size="small" message="Saving..." /> : 'Save Changes'}
              </button>
            </div>
          </form>
        ) : (
          <div className="profile-details-grid">
            <div className="profile-detail-box">
              <div className="detail-label">
                <Mail size={16} /> Email Address
              </div>
              <div className="detail-value">{user?.email}</div>
            </div>

            <div className="profile-detail-box">
              <div className="detail-label">
                <Phone size={16} /> Mobile Phone
              </div>
              <div className="detail-value">{user?.mobile}</div>
            </div>

            <div className="profile-detail-box">
              <div className="detail-label">
                <Shield size={16} /> Account Status
              </div>
              <div className="detail-value capitalize">{user?.status}</div>
            </div>

            <div className="profile-detail-box">
              <div className="detail-label">
                <Calendar size={16} /> Member Since
              </div>
              <div className="detail-value">{formattedDate}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default HostProfilePage;
