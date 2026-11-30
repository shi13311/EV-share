import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  KeyRound,
  Lock,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import { authService } from '../services/authService';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]).{8,}$/;

export const ForgotPasswordPage = () => {
  useDocumentTitle('Password Recovery');
  // Step 1: 'email', Step 2: 'otp', Step 3: 'password', Step 4: 'success'
  const [step, setStep] = useState('email');

  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetTicket, setResetTicket] = useState('');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  // Resend cooldown timer
  useEffect(() => {
    let timer;
    if (cooldownSeconds > 0) {
      timer = setInterval(() => {
        setCooldownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  // Step 1: Request OTP for email
  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedEmail) {
      setError('Please enter your email address');
      return;
    }

    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Please provide a valid email address (e.g., name@example.com)');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      await authService.forgotPassword(trimmedEmail);
      setCooldownSeconds(60);
      setStep('otp');
    } catch (err) {
      setError(err.message || 'Unable to process your request at this time. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify 6-digit OTP
  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const trimmedOtp = otp.trim();

    if (!trimmedOtp || !/^\d{6}$/.test(trimmedOtp)) {
      setError('Please enter a valid 6-digit verification code.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await authService.verifyOtp(email.trim().toLowerCase(), trimmedOtp);
      const ticket = res?.data?.resetTicket || res?.resetTicket;
      if (!ticket) {
        throw new Error('Failed to obtain password reset authorization.');
      }
      setResetTicket(ticket);
      setStep('password');
    } catch (err) {
      setError(err.message || 'Invalid or expired verification code.');
    } finally {
      setLoading(false);
    }
  };

  // Step 3: Set New Password
  const handleResetPassword = async (e) => {
    e.preventDefault();

    if (!password) {
      setError('Please enter a new password');
      return;
    }

    if (!PASSWORD_REGEX.test(password)) {
      setError('Password must be at least 8 characters long and include uppercase, lowercase, number, and special character.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      await authService.resetPassword({
        resetTicket,
        password,
        confirmPassword
      });
      setStep('success');
    } catch (err) {
      setError(err.message || 'Failed to update password. Please restart the process.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        {/* Header */}
        <div className="auth-header">
          <div className="auth-icon-badge">
            {step === 'password' ? <Lock size={24} /> : <KeyRound size={24} />}
          </div>
          <h1 className="auth-title">
            {step === 'email' && 'Reset Your Password'}
            {step === 'otp' && 'Enter Verification Code'}
            {step === 'password' && 'Create New Password'}
            {step === 'success' && 'Password Updated!'}
          </h1>
          <p className="auth-subtitle">
            {step === 'email' && 'Enter your registered email address to receive a 6-digit verification code.'}
            {step === 'otp' && `Enter the 6-digit code sent to ${email}. Valid for 10 minutes.`}
            {step === 'password' && 'Choose a strong password to secure your EV-Share account.'}
            {step === 'success' && 'Your password has been securely updated. You can now log in.'}
          </p>
        </div>

        {error && (
          <div className="auth-alert alert-error">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* STEP 1: ENTER EMAIL */}
        {step === 'email' && (
          <form onSubmit={handleRequestOtp} className="auth-form" noValidate>
            <div className="form-group">
              <label htmlFor="email" className="form-label">
                Registered Email Address
              </label>
              <div className="input-with-icon-wrapper">
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  className="form-input"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError(null);
                  }}
                  disabled={loading}
                  autoComplete="email"
                  autoFocus
                />
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block btn-lg"
              disabled={loading}
            >
              {loading ? (
                <LoadingSpinner size="small" message="Sending OTP..." />
              ) : (
                <>
                  <span>Send Verification Code</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>

            <div className="auth-footer mt-4">
              <Link to="/login" className="back-to-login-link">
                <ArrowLeft size={15} /> Back to Sign In
              </Link>
            </div>
          </form>
        )}

        {/* STEP 2: ENTER OTP */}
        {step === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="auth-form" noValidate>
            <div className="form-group">
              <label htmlFor="otp" className="form-label">
                6-Digit Verification Code (OTP)
              </label>
              <input
                id="otp"
                name="otp"
                type="text"
                maxLength={6}
                required
                className="form-input text-center"
                style={{ fontSize: '1.5rem', letterSpacing: '0.5rem', textAlign: 'center', fontWeight: '700' }}
                placeholder="123456"
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value.replace(/\D/g, ''));
                  setError(null);
                }}
                disabled={loading}
                autoFocus
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block btn-lg"
              disabled={loading || otp.length !== 6}
            >
              {loading ? (
                <LoadingSpinner size="small" message="Verifying code..." />
              ) : (
                <>
                  <span>Verify Code</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.25rem' }}>
              <button
                type="button"
                className="btn btn-link p-0 text-sm"
                onClick={() => {
                  setStep('email');
                  setOtp('');
                  setError(null);
                }}
              >
                Change Email
              </button>

              <button
                type="button"
                className="btn btn-link p-0 text-sm"
                disabled={cooldownSeconds > 0 || loading}
                onClick={handleRequestOtp}
              >
                {cooldownSeconds > 0 ? (
                  `Resend in ${cooldownSeconds}s`
                ) : (
                  <>
                    <RefreshCw size={13} style={{ marginRight: '4px', display: 'inline' }} /> Resend Code
                  </>
                )}
              </button>
            </div>

            <div className="auth-footer mt-4">
              <Link to="/login" className="back-to-login-link">
                <ArrowLeft size={15} /> Back to Sign In
              </Link>
            </div>
          </form>
        )}

        {/* STEP 3: SET NEW PASSWORD */}
        {step === 'password' && (
          <form onSubmit={handleResetPassword} className="auth-form" noValidate>
            <div className="form-group">
              <label htmlFor="new-password" className="form-label">
                New Password
              </label>
              <div className="password-input-wrapper">
                <input
                  id="new-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  className="form-input"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError(null);
                  }}
                  disabled={loading}
                  autoComplete="new-password"
                  autoFocus
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="confirm-password" className="form-label">
                Confirm New Password
              </label>
              <div className="password-input-wrapper">
                <input
                  id="confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  className="form-input"
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setError(null);
                  }}
                  disabled={loading}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                >
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block btn-lg"
              disabled={loading}
            >
              {loading ? (
                <LoadingSpinner size="small" message="Updating password..." />
              ) : (
                <>
                  <span>Save New Password</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>
        )}

        {/* STEP 4: SUCCESS */}
        {step === 'success' && (
          <div className="auth-success-box">
            <div className="auth-success-icon-wrap">
              <CheckCircle2 size={32} />
            </div>
            <h3 className="auth-success-title">Password Reset Complete!</h3>
            <p className="auth-success-desc">
              Your password has been securely updated and active sessions have been revoked.
            </p>

            <div className="auth-success-actions mt-4">
              <Link to="/login" className="btn btn-primary btn-block btn-lg">
                <span>Sign In Now</span>
                <ArrowRight size={18} />
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ForgotPasswordPage;
