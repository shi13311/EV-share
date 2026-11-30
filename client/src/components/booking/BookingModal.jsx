import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context';
import {
  X,
  Zap,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Plus,
  Smartphone,
  CreditCard,
  Landmark,
  Wallet,
  ShieldCheck,
  AlertTriangle
} from 'lucide-react';
import { vehicleService, bookingService, chargerService, paymentService, authService } from '../../services';
import LoadingSpinner from '../common/LoadingSpinner';
import { getLocalDateString, getLocalTomorrowString } from '../../utils/dateUtils';
import { calculateEstimatedPricing } from '../../utils/pricingUtils';

const PAYMENT_METHODS = [
  {
    id: 'UPI',
    label: 'UPI',
    description: 'Google Pay, PhonePe, Paytm, QR',
    Icon: Smartphone,
    online: true
  },
  {
    id: 'CARD',
    label: 'Debit / Credit Card',
    description: 'Visa, Mastercard, RuPay',
    Icon: CreditCard,
    online: true
  },
  {
    id: 'NETBANKING',
    label: 'Net Banking',
    description: 'All major Indian banks',
    Icon: Landmark,
    online: true
  },
  {
    id: 'PAY_ON_ARRIVAL',
    label: 'Pay on Arrival',
    description: 'Pay at charging location',
    Icon: Wallet,
    online: false
  }
];

const DURATION_OPTIONS = [
  { label: '30 mins', value: 30 },
  { label: '1 hour', value: 60 },
  { label: '1.5 hrs', value: 90 },
  { label: '2 hours', value: 120 }
];

export const BookingModal = ({
  isOpen = true,
  inline = false,
  onClose,
  charger,
  date: propDate,
  initialDate,
  slot: propSlot,
  initialSlot = null,
  duration: propDuration,
  initialDuration = 60,
  onBookingSuccess
}) => {
  const { user: authUser } = useAuth();
  const todayStr = getLocalDateString();
  const tomorrowStr = getLocalTomorrowString();

  const resolvedSlot = propSlot || initialSlot || null;
  const resolvedDate = propDate || initialDate || todayStr;
  const resolvedDuration = propDuration || initialDuration || 60;

  // Flow Step: 1 = 'time', 2 = 'review', 3 = 'confirm'
  const [step, setStep] = useState(resolvedSlot ? 2 : 1);

  // Time Selection States
  const [selectedDate, setSelectedDate] = useState(resolvedDate);
  const [duration, setDuration] = useState(resolvedDuration);
  const [selectedSlot, setSelectedSlot] = useState(resolvedSlot);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState(null);
  const [availableSlots, setAvailableSlots] = useState([]);

  // Vehicles
  const [vehicles, setVehicles] = useState([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [loadingVehicles, setLoadingVehicles] = useState(true);

  // Payment States
  const [paymentMethod, setPaymentMethod] = useState('PAY_ON_ARRIVAL');
  const [paymentConfig, setPaymentConfig] = useState(null);
  const [verifyingPayment, setVerifyingPayment] = useState(false);

  // Submit / Result States
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [confirmedBooking, setConfirmedBooking] = useState(null);

  // Reset state when opening
  useEffect(() => {
    if (!isOpen && !inline) return;

    const startSlot = propSlot || initialSlot || null;
    setStep(startSlot ? 2 : 1);
    setSelectedDate(propDate || initialDate || todayStr);
    setDuration(propDuration || initialDuration || 60);
    setSelectedSlot(startSlot);
    setSubmitError(null);
    setConfirmedBooking(null);

    // Fetch user's vehicles
    const fetchVehicles = async () => {
      try {
        setLoadingVehicles(true);
        const res = await vehicleService.getVehicles();
        const list = res.data?.vehicles || [];
        setVehicles(list);
        if (list.length > 0) {
          const primary = list.find((v) => v.isPrimary) || list[0];
          setSelectedVehicleId(primary._id);
        }
      } catch {
        // Handled gracefully in UI
      } finally {
        setLoadingVehicles(false);
      }
    };

    // Fetch payment gateway configuration
    const fetchPaymentConfig = async () => {
      try {
        const res = await paymentService.getConfig();
        const conf = res?.data?.gateway ? res.data : (res?.gateway ? res : (res?.data?.data || res?.data || res));
        if (conf) {
          setPaymentConfig(conf);
          if (conf.isConfigured) {
            setPaymentMethod('UPI');
          } else {
            setPaymentMethod('PAY_ON_ARRIVAL');
          }
        }
      } catch {
        setPaymentConfig({ isConfigured: false, isSandbox: true });
        setPaymentMethod('PAY_ON_ARRIVAL');
      }
    };

    fetchVehicles();
    fetchPaymentConfig();
  }, [isOpen, inline, charger?._id, propDate, initialDate, propSlot, initialSlot, propDuration, initialDuration, todayStr]);

  // Fetch genuinely available slots from backend whenever date or duration changes
  useEffect(() => {
    if ((!isOpen && !inline) || !charger?._id || !selectedDate) return;

    const fetchSlots = async () => {
      try {
        setSlotsLoading(true);
        setSlotsError(null);
        const res = await chargerService.getChargerAvailability(
          charger._id,
          selectedDate,
          duration
        );
        const availPayload = res.data?.data !== undefined ? res.data?.data : res.data;

        if (availPayload?.available === false) {
          setAvailableSlots([]);
          setSlotsError(availPayload.reason || 'No available slots on this date.');
        } else {
          setAvailableSlots(availPayload?.slots || []);
        }
      } catch (err) {
        setSlotsError(err.message || 'Unable to check available times. Please try another date.');
        setAvailableSlots([]);
      } finally {
        setSlotsLoading(false);
      }
    };

    fetchSlots();
  }, [isOpen, inline, charger?._id, selectedDate, duration]);

  if ((!isOpen && !inline) || !charger) return null;

  // Calculate transparent pricing breakdown based on backend model
  const pricingSummary = calculateEstimatedPricing(charger?.pricing, duration, {
    powerOutput: charger?.powerOutput || 7.4
  });
  const estimatedPrice = pricingSummary.totalAmount;
  const selectedVehicle = vehicles.find((v) => v._id === selectedVehicleId);

  // Submit Final Booking & Payment
  const handleConfirmBooking = async () => {
    if (!selectedVehicleId) {
      setSubmitError('Please register or select an electric vehicle to reserve this slot.');
      return;
    }

    if (!selectedSlot) {
      setSubmitError('Please choose an available charging slot.');
      return;
    }

    // Guard: Online payment selected but gateway keys are missing
    if (paymentMethod !== 'PAY_ON_ARRIVAL' && !paymentConfig?.isConfigured) {
      setSubmitError('Razorpay credentials are not configured in the server environment. Please select "Pay on Arrival" to confirm your booking without online payment.');
      return;
    }

    let newBooking = null;
    try {
      setSubmitting(true);
      setSubmitError(null);

      // 1. Reserve the slot
      const res = await bookingService.createBooking({
        chargerId: charger._id,
        vehicleId: selectedVehicleId,
        date: selectedDate,
        startTime: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
        paymentMethod
      });

      newBooking = res.data?.data?.booking || res.data?.booking;

      // 2. If Pay on Arrival: booking is confirmed with UNPAID status
      if (paymentMethod === 'PAY_ON_ARRIVAL') {
        setConfirmedBooking(newBooking);
        if (onBookingSuccess) {
          onBookingSuccess(newBooking);
        }
        return;
      }

      // 3. If online payment selected but gateway is not configured
      if (!paymentConfig?.isConfigured) {
        setSubmitError(
          'Online payment is unavailable because Razorpay credentials (RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET) are not configured in server/.env. Please select "Pay on Arrival" to complete your booking.'
        );
        return;
      }

      // 4. Online payment via Razorpay
      const orderRes = await paymentService.createOrder(newBooking._id, paymentMethod);
      const orderData = orderRes?.data?.orderId ? orderRes.data : (orderRes?.data?.data || orderRes?.data || orderRes);

      const scriptLoaded = await paymentService.loadRazorpayScript();
      if (!scriptLoaded || !window.Razorpay) {
        setSubmitting(false);
        setSubmitError('Payment gateway script failed to load. Your slot has been reserved; you can pay on arrival.');
        setConfirmedBooking(newBooking);
        if (onBookingSuccess) {
          onBookingSuccess(newBooking);
        }
        return;
      }

      const currentUser = authUser || (typeof authService.getCurrentUser === 'function' ? authService.getCurrentUser() : null) || {};

      const options = {
        key: orderData.keyId,
        amount: orderData.amountInMinorUnits,
        currency: orderData.currency || 'INR',
        name: 'EV-Share',
        description: `Charging Session ${newBooking.bookingCode}`,
        order_id: orderData.orderId,
        prefill: {
          name: currentUser.name || '',
          email: currentUser.email || '',
          contact: currentUser.mobile || currentUser.phone || ''
        },
        notes: {
          bookingId: newBooking._id,
          bookingCode: newBooking.bookingCode,
          method: paymentMethod
        },
        theme: {
          color: '#059669'
        },
        handler: async (response) => {
          try {
            setVerifyingPayment(true);
            const verifyRes = await paymentService.verifyPayment({
              paymentId: orderData.paymentId,
              bookingId: newBooking._id,
              providerOrderId: response.razorpay_order_id || orderData.orderId,
              providerPaymentId: response.razorpay_payment_id,
              providerSignature: response.razorpay_signature
            });

            const paidBooking = verifyRes?.data?.booking || verifyRes?.data?.data?.booking || {
              ...newBooking,
              paymentStatus: 'PAID'
            };
            paidBooking.paymentStatus = 'PAID';
            paidBooking.providerPaymentId = response.razorpay_payment_id;
            paidBooking.paymentMethod = paymentMethod;
            setConfirmedBooking(paidBooking);
            if (onBookingSuccess) {
              onBookingSuccess(paidBooking);
            }
          } catch (vErr) {
            setSubmitError(vErr.message || 'Payment signature verification failed. Slot reserved but payment unconfirmed.');
            setConfirmedBooking(newBooking);
            if (onBookingSuccess) {
              onBookingSuccess(newBooking);
            }
          } finally {
            setVerifyingPayment(false);
            setSubmitting(false);
          }
        },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
            setSubmitError('Payment was cancelled. Your charging slot has been reserved; you can pay on arrival or retry online.');
            setConfirmedBooking(newBooking);
            if (onBookingSuccess) {
              onBookingSuccess(newBooking);
            }
          }
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (resp) => {
        setSubmitError(resp.error?.description || 'Payment was declined or cancelled. Your slot is reserved as unpaid.');
        setSubmitting(false);
        setConfirmedBooking(newBooking);
        if (onBookingSuccess) {
          onBookingSuccess(newBooking);
        }
      });
      rzp.open();
    } catch (err) {
      setSubmitting(false);
      setVerifyingPayment(false);
      if (newBooking) {
        setConfirmedBooking(newBooking);
        if (onBookingSuccess) {
          onBookingSuccess(newBooking);
        }
      }
      const msg = err.message || 'Unable to reserve slot.';
      if (
        msg.toLowerCase().includes('overlap') ||
        msg.toLowerCase().includes('already booked') ||
        msg.toLowerCase().includes('no longer available') ||
        err.status === 409
      ) {
        setSubmitError('This slot was just booked by another driver. Please pick another time.');
      } else if (newBooking) {
        setSubmitError(`Your slot was reserved, but payment initialization failed: ${msg}. You can pay on arrival or retry.`);
      } else {
        setSubmitError(msg);
      }
    } finally {
      if (paymentMethod === 'PAY_ON_ARRIVAL' || !paymentConfig?.isConfigured) {
        setSubmitting(false);
      }
    }
  };

  // Render Inner Content of Steps & Success Receipt
  const renderStepContent = () => {
    if (confirmedBooking) {
      const isPaid = confirmedBooking.paymentStatus === 'PAID';
      const methodLabel =
        confirmedBooking.paymentMethod === 'PAY_ON_ARRIVAL'
          ? 'Pay on Arrival'
          : confirmedBooking.paymentMethod === 'CARD'
          ? 'Debit / Credit Card'
          : confirmedBooking.paymentMethod || 'Pay on Arrival';

      return (
        <div className="booking-success-view text-center">
          <div className="success-icon-badge mx-auto mb-3">
            <CheckCircle2 size={44} className="text-emerald-600" />
          </div>
          <h3 className="text-xl font-bold text-slate-900 mb-1">
            {isPaid ? 'Payment Confirmed & Slot Booked!' : 'Your Slot is Reserved!'}
          </h3>
          <p className="text-sm text-muted mb-4">
            {isPaid
              ? 'Your payment was successfully verified and your charging slot is secured.'
              : "We've reserved this charging station for your vehicle. Pay host upon arrival."}
          </p>

          <div className="simple-receipt-card text-left mb-5">
            <div className="receipt-line">
              <span className="receipt-key">Booking Code:</span>
              <span className="receipt-val font-mono font-bold text-primary">
                {confirmedBooking.bookingCode}
              </span>
            </div>
            <div className="receipt-line">
              <span className="receipt-key">Station:</span>
              <span className="receipt-val font-semibold">{charger.title}</span>
            </div>
            <div className="receipt-line">
              <span className="receipt-key">Date & Time:</span>
              <span className="receipt-val font-medium">
                {confirmedBooking.date} • {confirmedBooking.startTime} – {confirmedBooking.endTime}
              </span>
            </div>
            <div className="receipt-line">
              <span className="receipt-key">Payment Method:</span>
              <span className="receipt-val font-semibold text-slate-800">
                {methodLabel}
              </span>
            </div>
            <div className="receipt-line">
              <span className="receipt-key">Payment Status:</span>
              <span className="receipt-val">
                <span
                  className={`badge ${isPaid ? 'badge-success' : 'badge-warning'}`}
                >
                  {isPaid ? 'PAID (Verified)' : 'Unpaid (Pay on Arrival)'}
                </span>
              </span>
            </div>
            {confirmedBooking.providerPaymentId && (
              <div className="receipt-line">
                <span className="receipt-key">Payment ID:</span>
                <span className="receipt-val font-mono text-2xs text-slate-600">
                  {confirmedBooking.providerPaymentId}
                </span>
              </div>
            )}
            <div className="receipt-line receipt-total-line">
              <span className="receipt-key">Total Amount:</span>
              <span className="receipt-val font-bold text-base text-primary font-mono">
                ₹{confirmedBooking.pricingSnapshot?.totalAmount || estimatedPrice}
              </span>
            </div>
          </div>

          <div className="flex gap-3 justify-center">
            <Link to="/driver/bookings" className="btn btn-primary btn-sm" onClick={onClose}>
              Go to My Bookings
            </Link>
            <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      );
    }

    if (step === 1) {
      return (
        <div className="booking-step-content">
          {/* Date Selection */}
          <div className="form-group mb-4">
            <label className="form-label text-xs font-semibold uppercase text-muted mb-1.5 flex items-center gap-1.5">
              <Calendar size={14} className="text-primary" /> Select Date
            </label>
            <div className="quick-dates-row">
              <button
                type="button"
                className={`date-chip ${selectedDate === todayStr ? 'date-chip-active' : ''}`}
                onClick={() => {
                  setSelectedDate(todayStr);
                  setSelectedSlot(null);
                }}
              >
                Today
              </button>
              <button
                type="button"
                className={`date-chip ${selectedDate === tomorrowStr ? 'date-chip-active' : ''}`}
                onClick={() => {
                  setSelectedDate(tomorrowStr);
                  setSelectedSlot(null);
                }}
              >
                Tomorrow
              </button>
              <input
                type="date"
                min={todayStr}
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  setSelectedSlot(null);
                }}
                className="date-input-chip"
                aria-label="Pick custom date"
              />
            </div>
          </div>

          {/* Duration Selection */}
          <div className="form-group mb-4">
            <label className="form-label text-xs font-semibold uppercase text-muted mb-1.5 flex items-center gap-1.5">
              <Clock size={14} className="text-primary" /> Charging Duration
            </label>
            <div className="duration-pills-row">
              {DURATION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`duration-pill ${duration === opt.value ? 'duration-pill-active' : ''}`}
                  onClick={() => {
                    setDuration(opt.value);
                    setSelectedSlot(null);
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Available Slots Grid */}
          <div className="form-group mb-4">
            <div className="flex justify-between items-center mb-1.5">
              <label className="form-label text-xs font-semibold uppercase text-muted m-0">
                Available Time Slots
              </label>
              {selectedSlot && (
                <span className="text-2xs text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  Selected: {selectedSlot.startTime} – {selectedSlot.endTime}
                </span>
              )}
            </div>

            {slotsLoading ? (
              <div className="py-8 text-center">
                <LoadingSpinner size="small" message="Querying open slots..." />
              </div>
            ) : slotsError || availableSlots.length === 0 ? (
              <div className="empty-slots-box p-4 text-center border rounded bg-slate-50">
                <AlertCircle size={22} className="text-muted mx-auto mb-1.5" />
                <p className="text-xs font-semibold text-slate-700 m-0">
                  {slotsError || 'No available charging slots on this date.'}
                </p>
                <p className="text-2xs text-muted mt-1 m-0">Please pick another date or adjust duration.</p>
              </div>
            ) : (
              <div className="simple-slots-grid">
                {availableSlots.map((s, idx) => {
                  const isSelected =
                    selectedSlot &&
                    selectedSlot.startTime === s.startTime &&
                    selectedSlot.endTime === s.endTime;

                  return (
                    <button
                      key={`${s.startTime}-${idx}`}
                      type="button"
                      disabled={!s.available}
                      onClick={() => setSelectedSlot(s)}
                      className={`simple-slot-btn ${
                        !s.available
                          ? 'slot-disabled'
                          : isSelected
                          ? 'slot-selected'
                          : 'slot-available'
                      }`}
                    >
                      <span>{s.startTime} – {s.endTime}</span>
                      {s.available ? (
                        isSelected && <span className="text-2xs ml-1">✓</span>
                      ) : (
                        <span className="text-3xs text-muted block">Booked</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Step 1 Actions */}
          <div className="modal-actions-row">
            <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm flex-1 flex justify-center items-center gap-1.5"
              disabled={!selectedSlot}
              onClick={() => setStep(2)}
            >
              <span>Review Booking</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      );
    }

    if (step === 2) {
      const rateDisplay = `₹${pricingSummary.tariffRate}${pricingSummary.tariffUnit}`;
      const energyOrDuration =
        pricingSummary.pricingType === 'PER_KWH'
          ? `${pricingSummary.estimatedKwh} kWh`
          : `${duration} mins`;
      const energyLabel =
        pricingSummary.pricingType === 'PER_KWH'
          ? 'Estimated energy'
          : 'Estimated duration';

      return (
        <div className="booking-step-content">
          <div className="booking-review-clean">
            {/* Charger Info */}
            <div className="booking-review-row">
              <span className="booking-review-label">Charger</span>
              <div className="booking-review-value">
                <span className="font-semibold text-slate-900 block">{charger.title}</span>
                <span className="text-xs text-slate-500 block">
                  {charger.address ? `${charger.address}, ` : ''}{charger.city}
                </span>
              </div>
            </div>

            <div className="booking-review-divider" />

            {/* Date & Time */}
            <div className="booking-review-row">
              <span className="booking-review-label">Date & Time</span>
              <span className="booking-review-value font-medium text-slate-800">
                {selectedDate} • {selectedSlot?.startTime} – {selectedSlot?.endTime}
              </span>
            </div>

            <div className="booking-review-divider" />

            {/* Duration */}
            <div className="booking-review-row">
              <span className="booking-review-label">Duration</span>
              <span className="booking-review-value text-slate-800">
                {duration} mins
              </span>
            </div>

            <div className="booking-review-divider" />

            {/* Registered Vehicle */}
            <div className="booking-review-row items-center">
              <span className="booking-review-label">Registered Vehicle</span>
              <div className="booking-review-value">
                {loadingVehicles ? (
                  <span className="text-xs text-slate-400">Loading vehicle...</span>
                ) : vehicles.length === 0 ? (
                  <div className="inline-flex items-center gap-2">
                    <span className="text-xs text-slate-500">No vehicle registered</span>
                    <Link
                      to="/driver/vehicles/new"
                      className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold underline inline-flex items-center gap-0.5"
                    >
                      <Plus size={11} /> Add EV
                    </Link>
                  </div>
                ) : vehicles.length === 1 ? (
                  <span className="text-xs font-semibold text-slate-800">
                    {vehicles[0].make} {vehicles[0].model} ({vehicles[0].registrationNumber})
                  </span>
                ) : (
                  <select
                    className="form-select text-xs py-1 px-2.5 rounded border border-slate-200 text-slate-800 bg-white"
                    value={selectedVehicleId}
                    onChange={(e) => setSelectedVehicleId(e.target.value)}
                  >
                    {vehicles.map((v) => (
                      <option key={v._id} value={v._id}>
                        {v.make} {v.model} ({v.registrationNumber}) {v.isPrimary ? '• Primary' : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="booking-review-divider my-3" />

            {/* Simplified 3-Line Pricing */}
            <div className="booking-review-pricing space-y-1.5">
              <div className="booking-review-row">
                <span className="text-slate-600 text-xs">Rate</span>
                <span className="text-slate-900 font-medium font-mono text-xs">
                  {rateDisplay}
                </span>
              </div>

              <div className="booking-review-row">
                <span className="text-slate-600 text-xs">{energyLabel}</span>
                <span className="text-slate-900 font-medium font-mono text-xs">
                  {energyOrDuration}
                </span>
              </div>

              <div className="booking-review-row pt-2 mt-1 border-t border-slate-100">
                <span className="font-bold text-slate-900 text-sm">Estimated total</span>
                <span className="font-extrabold text-base text-emerald-600 font-mono">
                  ₹{pricingSummary.totalAmount}
                </span>
              </div>
            </div>
          </div>

          {/* Step 2 Actions */}
          <div className="modal-actions-row mt-5">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setStep(1)}
            >
              <ArrowLeft size={14} /> Back
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm flex-1 flex justify-center items-center gap-1.5"
              disabled={loadingVehicles || vehicles.length === 0}
              onClick={() => setStep(3)}
            >
              <span>Continue to Confirm</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      );
    }

    // Step 3: Confirm & Pay
    const isOnlineMethod = paymentMethod !== 'PAY_ON_ARRIVAL';
    const isGatewayMissing = isOnlineMethod && !paymentConfig?.isConfigured;

    return (
      <div className="booking-step-content">
        {submitError && (
          <div className="auth-alert alert-error mb-4">
            <AlertCircle size={16} />
            <span>{submitError}</span>
          </div>
        )}

        <div className="booking-review-clean">
          <div className="text-center mb-3">
            <h4 className="font-bold text-base text-slate-900 mb-0.5">Confirm & Pay</h4>
            <p className="text-xs text-slate-500 m-0">
              Review payment summary and choose your payment method.
            </p>
          </div>

          {/* Compact Payment Summary (Requirement 4) */}
          <div className="payment-summary-block mb-3.5 p-3 rounded-lg bg-slate-50 border border-slate-100">
            <div className="flex justify-between items-start text-xs py-1">
              <span className="text-slate-500">Station</span>
              <span className="font-semibold text-slate-800 text-right">
                {charger.title} {charger.city ? `• ${charger.city}` : ''}
              </span>
            </div>
            <div className="flex justify-between text-xs py-1">
              <span className="text-slate-500">Date & Slot</span>
              <span className="text-slate-800 font-medium">
                {selectedDate} • {selectedSlot?.startTime} – {selectedSlot?.endTime}
              </span>
            </div>
            <div className="flex justify-between text-xs py-1">
              <span className="text-slate-500">Duration</span>
              <span className="text-slate-800">{duration} mins</span>
            </div>
            <div className="flex justify-between text-xs py-1">
              <span className="text-slate-500">Energy tariff</span>
              <span className="font-mono text-slate-800">
                ₹{pricingSummary.tariffRate}{pricingSummary.tariffUnit}
              </span>
            </div>
            {pricingSummary.pricingType === 'PER_KWH' && (
              <div className="flex justify-between text-xs py-1">
                <span className="text-slate-500">Estimated energy</span>
                <span className="font-mono text-slate-800">{pricingSummary.estimatedKwh} kWh</span>
              </div>
            )}
            {pricingSummary.platformFee && (
              <div className="flex justify-between text-xs py-1">
                <span className="text-slate-500">Platform fee</span>
                <span className="font-mono text-slate-800">₹{pricingSummary.platformFee}</span>
              </div>
            )}
            {pricingSummary.tax && (
              <div className="flex justify-between text-xs py-1">
                <span className="text-slate-500">Tax</span>
                <span className="font-mono text-slate-800">₹{pricingSummary.tax}</span>
              </div>
            )}
            <div className="flex justify-between items-center text-sm pt-2 mt-1 border-t border-slate-200">
              <span className="font-bold text-slate-900">Total Payable</span>
              <span className="font-extrabold text-base text-emerald-600 font-mono">
                ₹{pricingSummary.totalAmount}
              </span>
            </div>
          </div>

          {/* Payment Method UI (Requirement 1) */}
          <div className="payment-method-section mb-2">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Select Payment Method
              </span>
              {paymentConfig?.isConfigured ? (
                <span className="inline-flex items-center gap-1 text-3xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  <ShieldCheck size={11} /> Secured by Razorpay
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-3xs font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                  <AlertTriangle size={11} /> Sandbox / Test Mode
                </span>
              )}
            </div>

            <div className="payment-methods-grid">
              {PAYMENT_METHODS.map((method) => {
                const isSelected = paymentMethod === method.id;
                const IconComponent = method.Icon;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => setPaymentMethod(method.id)}
                    className={`payment-method-card ${isSelected ? 'selected' : ''}`}
                    aria-label={`Select ${method.label}`}
                    aria-pressed={isSelected}
                  >
                    <div className="payment-card-left">
                      <div className="payment-method-icon-box">
                        <IconComponent size={18} />
                      </div>
                      <div className="payment-method-texts">
                        <span className="payment-method-title">{method.label}</span>
                        <span className="payment-method-subtitle">{method.description}</span>
                      </div>
                    </div>
                    <div className={`payment-radio-circle ${isSelected ? 'active' : ''}`}>
                      {isSelected && <span className="payment-radio-dot" />}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Test Mode / Gateway Configuration Notice (Requirement 3) */}
            {isGatewayMissing && (
              <div className="payment-sandbox-notice mt-3 p-2.5 rounded-lg border border-amber-200 bg-amber-50/80 text-xs text-amber-900">
                <div className="flex items-start gap-2">
                  <AlertTriangle size={15} className="text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-semibold m-0 text-amber-900">Payment Gateway Not Configured</p>
                    <p className="text-2xs text-amber-800 m-0 mt-0.5 leading-relaxed">
                      Razorpay credentials (<code className="font-mono text-3xs bg-amber-100 px-1 rounded">RAZORPAY_KEY_ID</code> and <code className="font-mono text-3xs bg-amber-100 px-1 rounded">RAZORPAY_KEY_SECRET</code>) are not configured in the server environment. Online payments are disabled to prevent failed transactions.
                    </p>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('PAY_ON_ARRIVAL')}
                      className="mt-2 text-2xs font-semibold text-emerald-800 bg-white hover:bg-emerald-50 px-2.5 py-1 rounded border border-emerald-300 inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <CheckCircle2 size={12} className="text-emerald-600" />
                      Switch to Pay on Arrival
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Step 3 Actions */}
        <div className="modal-actions-row mt-5">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setStep(2)}
            disabled={submitting || verifyingPayment}
          >
            <ArrowLeft size={14} /> Back
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm flex-1 flex justify-center items-center gap-2"
            disabled={submitting || verifyingPayment || vehicles.length === 0 || isGatewayMissing}
            onClick={handleConfirmBooking}
          >
            {submitting || verifyingPayment ? (
              <>
                <LoadingSpinner size="small" />
                <span>{verifyingPayment ? 'Verifying payment...' : 'Securing your slot...'}</span>
              </>
            ) : isGatewayMissing ? (
              <span>Select Pay on Arrival to Confirm</span>
            ) : paymentMethod === 'PAY_ON_ARRIVAL' ? (
              <>
                <CheckCircle2 size={16} />
                <span>Confirm Booking (Pay on Arrival)</span>
              </>
            ) : (
              <>
                <CreditCard size={16} />
                <span>Pay ₹{pricingSummary.totalAmount} via Razorpay</span>
              </>
            )}
          </button>
        </div>
      </div>
    );
  };

  // When rendered INLINE directly under a charger card:
  if (inline) {
    return (
      <div
        className="inline-booking-card"
        role="region"
        aria-label={`Book slot for ${charger.title}`}
      >
        {/* Inline Header */}
        <div className="inline-booking-header">
          <div className="inline-booking-title-group">
            <div className="inline-booking-icon">
              <Zap size={18} className="text-emerald-600" />
            </div>
            <div>
              <h4 className="inline-booking-title">
                {confirmedBooking ? 'Slot Confirmed!' : 'Book a Charging Slot'}
              </h4>
              <p className="inline-booking-subtitle">
                {charger.title} {charger.city ? `• ${charger.city}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="inline-close-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close inline booking"
            title="Cancel and close booking"
          >
            <X size={15} />
            <span>Close</span>
          </button>
        </div>

        {/* Stepper Bar (when not yet confirmed) */}
        {!confirmedBooking && (
          <div className="booking-stepper-bar">
            <button
              type="button"
              className={`stepper-item ${step === 1 ? 'active' : step > 1 ? 'completed' : ''}`}
              onClick={() => setStep(1)}
            >
              <span className="step-num">{step > 1 ? '✓' : '1'}</span>
              <span className="step-label">Select Time</span>
            </button>
            <span className="stepper-arrow">›</span>
            <button
              type="button"
              className={`stepper-item ${step === 2 ? 'active' : step > 2 ? 'completed' : ''}`}
              onClick={() => {
                if (selectedSlot) setStep(2);
              }}
              disabled={!selectedSlot}
            >
              <span className="step-num">{step > 2 ? '✓' : '2'}</span>
              <span className="step-label">Review</span>
            </button>
            <span className="stepper-arrow">›</span>
            <div className={`stepper-item ${step === 3 ? 'active' : ''}`}>
              <span className="step-num">3</span>
              <span className="step-label">Confirm</span>
            </div>
          </div>
        )}

        {/* Inline Content Body */}
        <div className="inline-booking-body">
          {renderStepContent()}
        </div>
      </div>
    );
  }

  // Modal Fallback (if invoked as floating dialog)
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-content simple-booking-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-modal-title"
      >
        {/* Header */}
        <div className="modal-header">
          <div>
            <h3 id="booking-modal-title" className="modal-title font-bold text-lg flex items-center gap-2">
              <Zap size={18} className="text-primary" />
              <span>{confirmedBooking ? 'Booking Confirmed' : 'Book a Charging Slot'}</span>
            </h3>
            <p className="text-xs text-muted mt-0.5">
              {charger.title || 'Charging Station'} {charger.city ? `• ${charger.city}` : ''}
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Step Indicator */}
        {!confirmedBooking && (
          <div className="booking-stepper-bar">
            <button
              type="button"
              className={`stepper-item ${step === 1 ? 'active' : step > 1 ? 'completed' : ''}`}
              onClick={() => setStep(1)}
            >
              <span className="step-num">{step > 1 ? '✓' : '1'}</span>
              <span className="step-label">Select Time</span>
            </button>
            <span className="stepper-arrow">›</span>
            <button
              type="button"
              className={`stepper-item ${step === 2 ? 'active' : step > 2 ? 'completed' : ''}`}
              onClick={() => {
                if (selectedSlot) setStep(2);
              }}
              disabled={!selectedSlot}
            >
              <span className="step-num">{step > 2 ? '✓' : '2'}</span>
              <span className="step-label">Review</span>
            </button>
            <span className="stepper-arrow">›</span>
            <div className={`stepper-item ${step === 3 ? 'active' : ''}`}>
              <span className="step-num">3</span>
              <span className="step-label">Confirm</span>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="modal-body p-6">
          {renderStepContent()}
        </div>
      </div>
    </div>
  );
};

export default BookingModal;
