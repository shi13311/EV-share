import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Car,
  MapPin,
  Zap,
  DollarSign,
  AlertCircle,
  User,
  ShieldCheck
} from 'lucide-react';
import { bookingService } from '../../services';
import LoadingSpinner from '../../components/common/LoadingSpinner';

export const HostBookingDetailPage = () => {
  const { id } = useParams();

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchBooking = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await bookingService.getHostBookingDetails(id);
        setBooking(res.data?.booking);
      } catch (err) {
        setError(err.message || 'Failed to load booking details');
      } finally {
        setLoading(false);
      }
    };

    fetchBooking();
  }, [id]);

  if (loading) {
    return (
      <div className="discovery-page-container">
        <LoadingSpinner size="large" message="Loading reservation details..." />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="discovery-page-container">
        <div className="empty-state-card text-center py-10">
          <AlertCircle size={40} className="mx-auto text-danger mb-2" />
          <h2 className="text-lg font-bold mb-1">Reservation Not Found</h2>
          <p className="text-xs text-muted mb-4">{error || 'Unable to locate this reservation for your chargers.'}</p>
          <Link to="/host/bookings" className="btn btn-primary btn-sm">
            <ArrowLeft size={16} /> Back to Reservations
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="discovery-page-container max-w-4xl mx-auto">
      <Link to="/host/bookings" className="btn btn-outline btn-sm mb-4 inline-flex items-center gap-1">
        <ArrowLeft size={16} /> Back to Reservations
      </Link>

      {/* Main Header */}
      <div className="detail-card p-6 mb-6">
        <div className="flex justify-between items-start flex-wrap gap-4 mb-3">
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
            </div>
            <h1 className="text-xl font-bold">
              {booking.chargerSnapshot?.title || booking.charger?.title}
            </h1>
            <div className="flex items-center gap-2 text-xs text-muted mt-1">
              <User size={14} />
              <span>Driver: <strong>{booking.driver?.name || 'EV Driver'}</strong></span>
            </div>
          </div>

          <div className="text-right">
            <span className="text-xs text-muted block">Estimated Tariff</span>
            <span className="text-xl font-bold text-primary">
              ₹{booking.pricingSnapshot?.totalAmount} {booking.pricingSnapshot?.currency || 'INR'}
            </span>
          </div>
        </div>
      </div>

      {/* Details Grid */}
      <div className="grid md:grid-cols-2 gap-6">
        {/* Schedule */}
        <div className="detail-card p-5">
          <h3 className="detail-card-title flex items-center gap-2 text-sm font-bold mb-4">
            <Clock size={16} className="text-primary" /> Schedule & Time Slot
          </h3>
          <div className="detail-list text-xs">
            <div className="detail-row py-2 border-b flex justify-between">
              <span className="text-muted">Reservation Date</span>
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
              <span className="text-muted">Duration</span>
              <span className="font-semibold">{booking.durationMinutes} minutes</span>
            </div>
          </div>
        </div>

        {/* Vehicle (Basic Safe Info Only) */}
        <div className="detail-card p-5">
          <h3 className="detail-card-title flex items-center gap-2 text-sm font-bold mb-4">
            <Car size={16} className="text-primary" /> Driver Vehicle Information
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
              <span className="spec-badge-connector">{booking.vehicleSnapshot?.connectorType}</span>
            </div>
          </div>
        </div>

        {/* Charger Snapshot */}
        <div className="detail-card p-5">
          <h3 className="detail-card-title flex items-center gap-2 text-sm font-bold mb-4">
            <Zap size={16} className="text-primary" /> Station Hardware (Booked)
          </h3>
          <div className="detail-list text-xs">
            <div className="detail-row py-2 border-b flex justify-between">
              <span className="text-muted">Charger Title</span>
              <span className="font-semibold">{booking.chargerSnapshot?.title}</span>
            </div>
            <div className="detail-row py-2 border-b flex justify-between">
              <span className="text-muted">Connector</span>
              <span className="spec-badge-connector">{booking.chargerSnapshot?.connectorType}</span>
            </div>
            <div className="detail-row py-2 flex justify-between">
              <span className="text-muted">Power Output</span>
              <span className="font-semibold text-primary">{booking.chargerSnapshot?.powerOutput} kW</span>
            </div>
          </div>
        </div>

        {/* Commercials */}
        <div className="detail-card p-5">
          <h3 className="detail-card-title flex items-center gap-2 text-sm font-bold mb-4">
            <DollarSign size={16} className="text-primary" /> Tariff & Snapshot
          </h3>
          <div className="detail-list text-xs">
            <div className="detail-row py-2 border-b flex justify-between">
              <span className="text-muted">Billing Model</span>
              <span className="font-semibold">{booking.pricingSnapshot?.pricingType}</span>
            </div>
            <div className="detail-row py-2 border-b flex justify-between">
              <span className="text-muted">Rate</span>
              <span className="font-semibold">
                ₹{booking.pricingSnapshot?.amount} {booking.pricingSnapshot?.currency}
              </span>
            </div>
            <div className="detail-row py-2 flex justify-between font-bold">
              <span>Estimated Tariff</span>
              <span className="text-primary text-sm">
                ₹{booking.pricingSnapshot?.totalAmount} {booking.pricingSnapshot?.currency}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HostBookingDetailPage;
