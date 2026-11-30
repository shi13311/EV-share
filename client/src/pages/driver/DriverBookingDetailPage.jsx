import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Car,
  MapPin,
  Zap,
  CheckCircle2,
  AlertCircle,
  XCircle,
  DollarSign,
  ShieldCheck,
  AlertTriangle,
  CreditCard,
  Receipt
} from 'lucide-react';
import { bookingService, paymentService, authService } from '../../services';
import { useAuth } from '../../context';
import LoadingSpinner from '../../components/common/LoadingSpinner';

export const DriverBookingDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState(null);

  // Payment states
  const [paying, setPaying] = useState(false);
  const [paymentError, setPaymentError] = useState(null);
  const [paymentSuccess, setPaymentSuccess] = useState(null);

  const fetchBooking = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await bookingService.getBookingDetails(id);
      const data = res?.data?.booking || res?.booking || res?.data;
      setBooking(data);
    } catch (err) {
      setError(err.message || 'Failed to load booking details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBooking();
  }, [id]);

  if (loading) {
    return (
      <div className="discovery-page-container">
        <LoadingSpinner size="large" message="Loading booking details..." />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="discovery-page-container">
        <div className="empty-state-card text-center py-10">
          <AlertCircle size={40} className="mx-auto text-danger mb-2" />
          <h2 className="text-lg font-bold mb-1">Booking Not Found</h2>
          <p className="text-xs text-muted mb-4">{error || 'Unable to locate the requested booking reservation.'}</p>
          <Link to="/driver/bookings" className="btn btn-primary btn-sm">
            <ArrowLeft size={16} /> Back to My Bookings
          </Link>
        </div>
      </div>
    );
  }

  // Check cancellation eligibility
  const now = new Date();
  const startAt = new Date(booking.startAt);
  // Cutoff is 30 minutes before start time
  const cutoffTime = new Date(startAt.getTime() - 30 * 60 * 1000);
  const isWithinCancelWindow = now < cutoffTime;
  const isEligibleToCancel = (booking.status === 'CONFIRMED' || booking.status === 'PENDING') && isWithinCancelWindow;

  const handleCancelBooking = async () => {
    try {
      setCancelling(true);
      setCancelError(null);
      const res = await bookingService.cancelBooking(id, { reason: cancelReason });
      setBooking(res.data?.booking);
      setShowCancelModal(false);
    } catch (err) {
      setCancelError(err.message || 'Failed to cancel booking');
    } finally {
      setCancelling(false);
    }
  };

  const handleInitiatePayment = async () => {
    try {
      setPaying(true);
      setPaymentError(null);
      setPaymentSuccess(null);

      // 1. Create Payment Order on backend
      const res = await paymentService.createOrder(
        booking._id,
        booking.paymentMethod !== 'PAY_ON_ARRIVAL' ? booking.paymentMethod : 'UPI'
      );
      const orderData = res?.data?.orderId ? res.data : (res?.data?.data || res?.data || res);

      if (!orderData || !orderData.orderId) {
        setPaying(false);
        throw new Error('Failed to obtain payment order from gateway');
      }

      // If Razorpay credentials are not configured, display clear guidance instead of fabricating success
      if (orderData.isConfigured === false || !orderData.keyId || orderData.keyId.includes('mock')) {
        setPaying(false);
        setPaymentError(
          'Online payment is in test/sandbox mode because live Razorpay credentials (RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET) are not configured. You can pay on arrival at the charging station.'
        );
        return;
      }

      // 2. Load Razorpay script
      const scriptLoaded = await paymentService.loadRazorpayScript();

      if (!scriptLoaded || !window.Razorpay) {
        setPaying(false);
        setPaymentError('Unable to load Razorpay payment SDK. Please verify internet connectivity.');
        return;
      }

      const currentUser = user || (typeof authService.getCurrentUser === 'function' ? authService.getCurrentUser() : null) || {};

      const options = {
        key: orderData.keyId,
        amount: orderData.amountInMinorUnits,
        currency: orderData.currency || 'INR',
        name: 'EV-Share Charging Network',
        description: `Charging Session ${booking.bookingCode}`,
        order_id: orderData.orderId,
        prefill: {
          name: currentUser.name || '',
          email: currentUser.email || '',
          contact: currentUser.mobile || currentUser.phone || ''
        },
        notes: {
          bookingId: booking._id,
          bookingCode: booking.bookingCode
        },
        theme: {
          color: '#059669'
        },
        handler: async (response) => {
          try {
            setPaying(true);
            const verifyRes = await paymentService.verifyPayment({
              paymentId: orderData.paymentId,
              bookingId: booking._id,
              providerOrderId: response.razorpay_order_id || orderData.orderId,
              providerPaymentId: response.razorpay_payment_id,
              providerSignature: response.razorpay_signature
            });
            setPaymentSuccess('Payment completed successfully!');
            const updated = verifyRes?.data?.booking || verifyRes?.data?.data?.booking;
            if (updated) {
              setBooking(updated);
            } else {
              await fetchBooking();
            }
          } catch (vErr) {
            setPaymentError(vErr.message || 'Payment signature verification failed.');
          } finally {
            setPaying(false);
          }
        },
        modal: {
          ondismiss: () => {
            setPaying(false);
            setPaymentError('Payment was cancelled. You can retry paying online or pay on arrival.');
          }
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', function (resp) {
        setPaymentError(resp.error?.description || 'Payment was declined or cancelled.');
        setPaying(false);
      });
      rzp.open();
    } catch (err) {
      setPaying(false);
      setPaymentError(err.message || 'Payment initiation failed. Please try again.');
    }
  };

  const isPaid = booking.paymentStatus === 'PAID';
  const isRefunded = booking.paymentStatus === 'REFUNDED' || booking.paymentStatus === 'PARTIALLY_REFUNDED';
  const isPaymentPending = booking.paymentStatus === 'PENDING' || booking.paymentStatus === 'UNPAID';

  return (
    <div className="discovery-page-container max-w-4xl mx-auto">
      <Link to="/driver/bookings" className="btn btn-outline btn-sm mb-4 inline-flex items-center gap-1">
        <ArrowLeft size={16} /> Back to My Bookings
      </Link>

      {/* Main Booking Header */}
      <div className="detail-card p-6 mb-6">
        <div className="flex justify-between items-start flex-wrap gap-4 mb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono text-base font-bold text-primary">
                {booking.bookingCode}
              </span>
              <span
                className={`badge ${
                  booking.status === 'CONFIRMED'
                    ? 'badge-success'
                    : booking.status === 'COMPLETED'
                    ? 'badge-secondary'
                    : booking.status === 'CANCELLED'
                    ? 'badge-error'
                    : 'badge-warning'
                }`}
              >
                {booking.status}
              </span>

              {/* Payment Status Badge */}
              <span
                className={`badge ${
                  isPaid
                    ? 'badge-success'
                    : isRefunded
                    ? 'badge-secondary'
                    : booking.paymentStatus === 'FAILED'
                    ? 'badge-error'
                    : 'badge-warning'
                }`}
              >
                {isPaid ? 'PAID' : isRefunded ? 'REFUNDED' : booking.paymentStatus || 'UNPAID'}
              </span>
            </div>
            <h1 className="text-xl font-bold">
              {booking.chargerSnapshot?.title || booking.charger?.title}
            </h1>
            <div className="flex items-center gap-1 text-xs text-muted mt-1">
              <MapPin size={14} />
              <span>
                {booking.chargerSnapshot?.address || booking.charger?.address},{' '}
                {booking.chargerSnapshot?.city || booking.charger?.city}
              </span>
            </div>
          </div>

          <div className="text-right">
            <span className="text-xs text-muted block">Final Payable Amount</span>
            <span className="text-xl font-bold text-primary">
              ₹{booking.pricingSnapshot?.totalAmount} {booking.pricingSnapshot?.currency || 'INR'}
            </span>
          </div>
        </div>

        {/* Cancellation Notice if Cancelled */}
        {booking.status === 'CANCELLED' && (
          <div className="alert-box alert-warning mt-4 text-xs">
            <AlertTriangle size={16} />
            <div>
              <strong>Reservation Cancelled:</strong> {booking.cancellation?.reason || 'Cancelled by driver'}
              {booking.cancellation?.cancelledAt && (
                <span className="block text-2xs text-muted mt-0.5">
                  Cancelled on {new Date(booking.cancellation.cancelledAt).toLocaleString()}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Feedback Messages */}
        {paymentSuccess && (
          <div className="alert-box alert-success mt-4 text-xs flex items-center gap-2">
            <CheckCircle2 size={16} />
            <span>{paymentSuccess}</span>
          </div>
        )}

        {paymentError && (
          <div className="alert-box alert-error mt-4 text-xs flex items-center gap-2">
            <AlertCircle size={16} />
            <span>{paymentError}</span>
          </div>
        )}
      </div>

      {/* Booking Details Grid */}
      <div className="grid md:grid-cols-2 gap-6 mb-6">
        {/* Schedule & Timing Card */}
        <div className="detail-card p-5">
          <h3 className="detail-card-title flex items-center gap-2 text-sm font-bold mb-4">
            <Clock size={16} className="text-primary" /> Schedule & Time Slot
          </h3>
          <div className="detail-list text-xs">
            <div className="detail-row py-2 border-b flex justify-between">
              <span className="text-muted">Booking Date</span>
              <span className="font-semibold">{booking.date}</span>
            </div>
            <div className="detail-row py-2 border-b flex justify-between">
              <span className="text-muted">Start Time</span>
              <span className="font-semibold">{booking.startTime}</span>
            </div>
            <div className="detail-row py-2 border-b flex justify-between">
              <span className="text-muted">End Time</span>
              <span className="font-semibold">{booking.endTime}</span>
            </div>
            <div className="detail-row py-2 flex justify-between">
              <span className="text-muted">Total Duration</span>
              <span className="font-semibold">{booking.durationMinutes} minutes</span>
            </div>
          </div>
        </div>

        {/* Vehicle Snapshot Card */}
        <div className="detail-card p-5">
          <h3 className="detail-card-title flex items-center gap-2 text-sm font-bold mb-4">
            <Car size={16} className="text-primary" /> Vehicle Details (Booked)
          </h3>
          <div className="detail-list text-xs">
            <div className="detail-row py-2 border-b flex justify-between">
              <span className="text-muted">Make & Model</span>
              <span className="font-semibold">
                {booking.vehicleSnapshot?.make} {booking.vehicleSnapshot?.model}
              </span>
            </div>
            <div className="detail-row py-2 border-b flex justify-between">
              <span className="text-muted">Registration Number</span>
              <span className="font-mono font-semibold">
                {booking.vehicleSnapshot?.registrationNumber}
              </span>
            </div>
            <div className="detail-row py-2 flex justify-between">
              <span className="text-muted">Connector Standard</span>
              <span className="spec-badge-connector">
                {booking.vehicleSnapshot?.connectorType}
              </span>
            </div>
          </div>
        </div>

        {/* Charger Snapshot Card */}
        <div className="detail-card p-5">
          <h3 className="detail-card-title flex items-center gap-2 text-sm font-bold mb-4">
            <Zap size={16} className="text-primary" /> Charger Specifications (Snapshot)
          </h3>
          <div className="detail-list text-xs">
            <div className="detail-row py-2 border-b flex justify-between">
              <span className="text-muted">Station Name</span>
              <span className="font-semibold">{booking.chargerSnapshot?.title}</span>
            </div>
            <div className="detail-row py-2 border-b flex justify-between">
              <span className="text-muted">Charger Type</span>
              <span className="font-semibold">{booking.chargerSnapshot?.chargerType}</span>
            </div>
            <div className="detail-row py-2 border-b flex justify-between">
              <span className="text-muted">Connector Standard</span>
              <span className="spec-badge-connector">{booking.chargerSnapshot?.connectorType}</span>
            </div>
            <div className="detail-row py-2 flex justify-between">
              <span className="text-muted">Power Output</span>
              <span className="font-semibold text-primary">{booking.chargerSnapshot?.powerOutput} kW</span>
            </div>
          </div>
        </div>

        {/* Pricing Snapshot & Itemized Tariff Card */}
        <div className="detail-card p-5">
          <h3 className="detail-card-title flex items-center gap-2 text-sm font-bold mb-4">
            <DollarSign size={16} className="text-primary" /> Itemized Pricing & Tax
          </h3>
          <div className="detail-list text-xs">
            <div className="detail-row py-2 border-b flex justify-between">
              <span className="text-muted">Tariff Type</span>
              <span className="font-semibold">{booking.pricingSnapshot?.pricingType}</span>
            </div>
            <div className="detail-row py-2 border-b flex justify-between">
              <span className="text-muted">Base Rate</span>
              <span className="font-semibold">
                ₹{booking.pricingSnapshot?.amount} {booking.pricingSnapshot?.currency}
              </span>
            </div>
            <div className="detail-row py-2 border-b flex justify-between">
              <span className="text-muted">Energy / Duration Subtotal</span>
              <span className="font-semibold">₹{booking.pricingSnapshot?.subtotal}</span>
            </div>
            {booking.pricingSnapshot?.platformFee > 0 && (
              <div className="detail-row py-2 border-b flex justify-between">
                <span className="text-muted">Platform Service Fee</span>
                <span className="font-semibold">₹{booking.pricingSnapshot?.platformFee}</span>
              </div>
            )}
            {booking.pricingSnapshot?.tax > 0 && (
              <div className="detail-row py-2 border-b flex justify-between">
                <span className="text-muted">Applicable Taxes (GST)</span>
                <span className="font-semibold">₹{booking.pricingSnapshot?.tax}</span>
              </div>
            )}
            <div className="detail-row py-2 border-b flex justify-between font-bold">
              <span>Total Payable</span>
              <span className="text-primary text-sm">
                ₹{booking.pricingSnapshot?.totalAmount} {booking.pricingSnapshot?.currency}
              </span>
            </div>
            <div className="detail-row py-2 flex justify-between">
              <span className="text-muted">Payment Method</span>
              <span className="font-semibold">
                {booking.paymentMethod === 'PAY_ON_ARRIVAL'
                  ? 'Pay on Arrival'
                  : booking.paymentMethod || 'Online'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Payment Action Banner */}
      {!isPaid && !isRefunded && booking.status !== 'CANCELLED' && booking.status !== 'EXPIRED' && (
        <div className="detail-card p-6 mb-6 flex justify-between items-center flex-wrap gap-4 bg-primary-soft border border-primary/20">
          <div>
            <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
              <CreditCard size={18} className="text-primary" /> Payment Required
            </h4>
            <p className="text-xs text-muted mt-1">
              Please complete your online payment to finalize reservation and secure your charging slot.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleInitiatePayment}
            disabled={paying}
          >
            {paying ? 'Processing Checkout...' : `Pay ₹${booking.pricingSnapshot?.totalAmount} Now`}
          </button>
        </div>
      )}

      {/* Receipt Badge if Paid */}
      {isPaid && (
        <div className="detail-card p-6 mb-6 flex items-center justify-between flex-wrap gap-4 bg-success-soft border border-success/20">
          <div className="flex items-center gap-3">
            <CheckCircle2 size={24} className="text-success" />
            <div>
              <h4 className="font-bold text-sm text-foreground">Payment Confirmed & Verified</h4>
              <p className="text-xs text-muted">
                Transaction settled securely via Razorpay gateway. Your spot is reserved.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Receipt size={16} className="text-muted" />
            <span className="font-mono text-xs font-semibold">Ref: {booking.bookingCode}</span>
          </div>
        </div>
      )}

      {/* Actions Bar */}
      <div className="detail-card p-5 flex justify-between items-center flex-wrap gap-3">
        <div className="text-xs text-muted">
          {booking.status === 'CONFIRMED' && isWithinCancelWindow ? (
            <span>Cancellation allowed until 30 minutes before charging start.</span>
          ) : booking.status === 'CONFIRMED' ? (
            <span>Cancellation window has passed (less than 30 minutes remaining).</span>
          ) : null}
        </div>

        {isEligibleToCancel && (
          <button
            type="button"
            className="btn btn-outline text-danger border-danger hover:bg-danger hover:text-white"
            onClick={() => setShowCancelModal(true)}
          >
            Cancel Booking
          </button>
        )}
      </div>

      {/* Cancellation Modal */}
      {showCancelModal && (
        <div className="modal-backdrop">
          <div className="modal-content max-w-md p-6">
            <div className="flex items-center gap-2 text-danger font-bold text-base mb-2">
              <AlertTriangle size={20} />
              <span>Cancel Charging Reservation?</span>
            </div>
            <p className="text-xs text-muted mb-4">
              Are you sure you want to cancel your booking <strong>{booking.bookingCode}</strong> for {booking.date} ({booking.startTime} – {booking.endTime})? This will release the charging slot back to public availability.
            </p>

            {cancelError && (
              <div className="alert-box alert-error mb-4 text-xs">
                <AlertCircle size={14} />
                <span>{cancelError}</span>
              </div>
            )}

            <div className="form-group mb-4">
              <label className="text-xs font-semibold block mb-1">Reason for Cancellation (Optional)</label>
              <textarea
                rows={2}
                className="form-input text-xs w-full"
                placeholder="e.g., Change of plans, route altered..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                disabled={cancelling}
              />
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowCancelModal(false)}
                disabled={cancelling}
              >
                Keep Booking
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleCancelBooking}
                disabled={cancelling}
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DriverBookingDetailPage;
