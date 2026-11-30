import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Zap,
  Info,
  ChevronRight,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { chargerService } from '../../services';
import LoadingSpinner from '../common/LoadingSpinner';
import BookingModal from '../booking/BookingModal';
import { getLocalDateString, getLocalTomorrowString } from '../../utils/dateUtils';
import { calculateEstimatedPricing } from '../../utils/pricingUtils';

const DURATION_OPTIONS = [
  { label: '30 mins', value: 30 },
  { label: '1 hour', value: 60 },
  { label: '1.5 hrs', value: 90 },
  { label: '2 hours', value: 120 }
];

export const ChargingSlotSelector = ({
  charger,
  chargerId: propChargerId,
  pricing: propPricing,
  powerOutput: propPowerOutput
}) => {
  const chargerId = charger?._id || propChargerId;
  const pricing = charger?.pricing || propPricing;
  const powerOutput = charger?.powerOutput || propPowerOutput || 7.4;

  const todayStr = getLocalDateString();
  const tomorrowStr = getLocalTomorrowString();

  const [date, setDate] = useState(todayStr);
  const [duration, setDuration] = useState(60);
  const [availability, setAvailability] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);

  const fetchAvailability = async () => {
    try {
      setLoading(true);
      setError(null);
      setSelectedSlot(null);

      const res = await chargerService.getChargerAvailability(chargerId, date, duration);
      const availPayload = res.data?.data !== undefined ? res.data?.data : res.data;
      setAvailability(availPayload);
    } catch (err) {
      setError(err.message || 'Failed to check slot availability');
      setAvailability(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (chargerId && date) {
      fetchAvailability();
    }
  }, [chargerId, date, duration]);

  const handleSlotClick = (slot) => {
    if (!slot.available) return;
    setSelectedSlot(slot);
  };

  // Calculate pricing breakdown using shared pricing utility
  const estimate = calculateEstimatedPricing(pricing, duration, { powerOutput });

  return (
    <div className="charging-slot-selector-card">
      {/* Header */}
      <div className="slot-card-header">
        <div className="slot-header-title">
          <div className="slot-header-icon-box">
            <Clock size={20} className="text-emerald-600" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 m-0">Book a Charging Slot</h3>
            <p className="text-xs text-muted m-0">
              Select date, duration, and time slot to reserve
            </p>
          </div>
        </div>
        <span className="timezone-tag">
          IST ({availability?.timezone || 'Asia/Kolkata'})
        </span>
      </div>

      {/* Date & Duration Controls */}
      <div className="slot-config-grid">
        {/* Date Selector with Quick Pills */}
        <div className="slot-control-group">
          <label className="slot-control-label">
            <Calendar size={13} className="text-primary" /> Select Date
          </label>
          <div className="slot-date-picker-row">
            <button
              type="button"
              className={`slot-date-chip ${date === todayStr ? 'active' : ''}`}
              onClick={() => setDate(todayStr)}
            >
              Today
            </button>
            <button
              type="button"
              className={`slot-date-chip ${date === tomorrowStr ? 'active' : ''}`}
              onClick={() => setDate(tomorrowStr)}
            >
              Tomorrow
            </button>
            <input
              type="date"
              value={date}
              min={todayStr}
              onChange={(e) => setDate(e.target.value)}
              className="slot-date-input"
              aria-label="Pick custom date"
            />
          </div>
        </div>

        {/* Duration Pills */}
        <div className="slot-control-group">
          <label className="slot-control-label">
            <Clock size={13} className="text-primary" /> Desired Duration
          </label>
          <div className="slot-duration-pills">
            {DURATION_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`slot-duration-pill ${duration === opt.value ? 'active' : ''}`}
                onClick={() => setDuration(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Slots Results Container */}
      <div className="slot-grid-section">
        {loading ? (
          <div className="py-8 flex flex-col items-center justify-center">
            <LoadingSpinner size="small" message="Querying live slot availability..." />
          </div>
        ) : error ? (
          <div className="slot-alert alert-error">
            <AlertCircle size={18} className="flex-shrink-0" />
            <div className="text-xs">
              <strong>Error checking slots:</strong> {error}
            </div>
          </div>
        ) : availability && !availability.available ? (
          <div className="slot-alert alert-warning">
            <AlertCircle size={18} className="flex-shrink-0" />
            <div className="text-xs">
              <strong>Unavailable on {date}:</strong>{' '}
              {availability.reason || 'No charging slots open for the selected duration.'}
              <p className="mt-1 text-slate-600">Please choose another date or a shorter duration.</p>
            </div>
          </div>
        ) : (
          <div>
            <div className="slots-header-line">
              <span className="slots-count-text">
                Available Slots: <strong>{availability?.availableSlotsCount || 0} open</strong>
              </span>
              {availability?.isException && (
                <span className="badge badge-info text-2xs">Special Schedule Today</span>
              )}
            </div>

            <div className="slots-pills-grid" role="listbox" aria-label="Available time slots">
              {availability?.slots?.map((slot, index) => {
                const isSelected =
                  selectedSlot &&
                  selectedSlot.startTime === slot.startTime &&
                  selectedSlot.endTime === slot.endTime;

                return (
                  <button
                    key={`${slot.startTime}-${index}`}
                    type="button"
                    disabled={!slot.available}
                    onClick={() => handleSlotClick(slot)}
                    role="option"
                    aria-selected={isSelected}
                    className={`time-slot-pill ${
                      !slot.available
                        ? 'slot-blocked'
                        : isSelected
                        ? 'slot-selected'
                        : 'slot-available'
                    }`}
                  >
                    <span className="time-slot-time">
                      {slot.startTime} – {slot.endTime}
                    </span>
                    {slot.available ? (
                      <span className="time-slot-status">
                        {isSelected ? '✓ Selected' : 'Available'}
                      </span>
                    ) : (
                      <span className="time-slot-status status-booked">Booked</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Selected Slot Confirmation & Estimated Price Summary */}
      {selectedSlot && (
        <div className="slot-reservation-summary">
          <div className="summary-left-col">
            <div className="summary-title-line">
              <CheckCircle2 size={16} className="text-emerald-600 flex-shrink-0" />
              <span className="font-bold text-sm text-slate-900">
                Selected: {date} ({selectedSlot.startTime} – {selectedSlot.endTime})
              </span>
            </div>
            <div className="summary-calc-line mt-1">
              {estimate.pricingType === 'PER_KWH' ? (
                <div className="text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Energy tariff: ₹{estimate.tariffRate}/kWh</span>
                  <span className="text-slate-400 mx-1.5">•</span>
                  <span>Est. energy: <strong>{estimate.estimatedKwh} kWh</strong> (~{estimate.powerOutput} kW × {estimate.hours}h)</span>
                  <div className="text-2xs text-slate-500 mt-0.5">
                    * {estimate.disclaimer}
                  </div>
                </div>
              ) : estimate.pricingType === 'PER_HOUR' ? (
                <div className="text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Hourly tariff: ₹{estimate.tariffRate}/hr</span>
                  <span className="text-slate-400 mx-1.5">•</span>
                  <span>Duration: <strong>{estimate.hours} hr(s)</strong> ({duration} mins)</span>
                  <div className="text-2xs text-slate-500 mt-0.5">
                    * {estimate.disclaimer}
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Session tariff: ₹{estimate.tariffRate} flat</span>
                  <div className="text-2xs text-slate-500 mt-0.5">
                    * {estimate.disclaimer}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="summary-right-col">
            <div className="summary-price-box">
              <span className="summary-price-label">Estimated Total</span>
              <span className="summary-price-amount font-mono">₹{estimate.totalAmount}</span>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-md slot-book-submit-btn"
              onClick={() => setIsBookingModalOpen(true)}
            >
              <span>Reserve Slot</span>
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Inline Booking Modal / Confirmation */}
      {isBookingModalOpen && selectedSlot && (
        <div className="inline-booking-card-wrapper mt-4 animate-slideDown">
          <BookingModal
            inline={true}
            isOpen={true}
            charger={charger || { _id: chargerId, pricing, powerOutput }}
            date={date}
            slot={selectedSlot}
            duration={duration}
            onClose={() => setIsBookingModalOpen(false)}
            onBookingSuccess={() => {
              fetchAvailability();
            }}
          />
        </div>
      )}
    </div>
  );
};

export default ChargingSlotSelector;
