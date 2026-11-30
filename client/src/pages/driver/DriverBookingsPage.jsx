import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Clock,
  Car,
  MapPin,
  Zap,
  ArrowRight,
  Filter,
  AlertCircle,
  CheckCircle2,
  XCircle,
  FileText,
  Star
} from 'lucide-react';
import { bookingService } from '../../services';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ReviewModal from '../../components/review/ReviewModal';

export const DriverBookingsPage = () => {
  const [activeTab, setActiveTab] = useState('upcoming');
  const [bookings, setBookings] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reviewingBooking, setReviewingBooking] = useState(null);

  const fetchBookings = async (page = 1, tab = activeTab) => {
    try {
      setLoading(true);
      setError(null);

      const params = { page, limit: 10 };
      if (tab === 'upcoming') {
        params.upcoming = true;
      } else if (tab === 'past') {
        params.past = true;
      } else if (tab === 'cancelled') {
        params.status = 'CANCELLED';
      }

      const res = await bookingService.getMyBookings(params);
      setBookings(res.data?.bookings || []);
      setPagination(res.data?.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err.message || 'Failed to load bookings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings(1, activeTab);
  }, [activeTab]);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'CONFIRMED':
        return <span className="badge badge-success">Confirmed</span>;
      case 'COMPLETED':
        return <span className="badge badge-secondary">Completed</span>;
      case 'CANCELLED':
        return <span className="badge badge-error">Cancelled</span>;
      case 'PENDING':
        return <span className="badge badge-warning">Pending</span>;
      default:
        return <span className="badge badge-outline">{status}</span>;
    }
  };

  return (
    <div className="discovery-page-container">
      {/* Header */}
      <div className="chargers-header-row mb-6">
        <div>
          <h1 className="page-title">My Bookings</h1>
          <p className="text-muted text-sm">
            Track and manage your EV charging slot reservations.
          </p>
        </div>
        <Link to="/driver/chargers" className="btn btn-primary">
          <Zap size={16} /> Find Chargers
        </Link>
      </div>

      {/* Tabs Row */}
      <div className="flex gap-2 border-b mb-6 pb-2">
        <button
          type="button"
          className={`btn btn-sm ${activeTab === 'upcoming' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setActiveTab('upcoming')}
        >
          Upcoming Bookings
        </button>
        <button
          type="button"
          className={`btn btn-sm ${activeTab === 'past' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setActiveTab('past')}
        >
          Past Bookings
        </button>
        <button
          type="button"
          className={`btn btn-sm ${activeTab === 'cancelled' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setActiveTab('cancelled')}
        >
          Cancelled
        </button>
        <button
          type="button"
          className={`btn btn-sm ${activeTab === 'all' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setActiveTab('all')}
        >
          All
        </button>
      </div>

      {/* Content Area */}
      {loading ? (
        <div className="py-12">
          <LoadingSpinner size="large" message="Loading your bookings..." />
        </div>
      ) : error ? (
        <div className="alert-box alert-error mb-6">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      ) : bookings.length === 0 ? (
        <div className="empty-state-card py-12 text-center">
          <FileText size={48} className="mx-auto text-muted mb-3" />
          <h3 className="text-base font-bold mb-1">No bookings found</h3>
          <p className="text-xs text-muted mb-4">
            {activeTab === 'upcoming'
              ? 'You have no upcoming charging reservations scheduled.'
              : `No ${activeTab} reservations found.`}
          </p>
          <Link to="/driver/chargers" className="btn btn-primary btn-sm">
            Book a Charging Slot Now
          </Link>
        </div>
      ) : (
        <div className="grid gap-4">
          {bookings.map((b) => (
            <div key={b._id} className="booking-list-card p-5 border rounded-lg shadow-sm">
              <div className="flex justify-between items-start flex-wrap gap-2 mb-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono font-bold text-sm text-primary">
                      {b.bookingCode}
                    </span>
                    {getStatusBadge(b.status)}
                  </div>
                  <h3 className="font-bold text-base">
                    {b.chargerSnapshot?.title || b.charger?.title || 'Charging Station'}
                  </h3>
                  <div className="flex items-center gap-1.5 text-xs text-muted">
                    <MapPin size={13} />
                    <span>
                      {b.chargerSnapshot?.address || b.charger?.address},{' '}
                      {b.chargerSnapshot?.city || b.charger?.city}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs text-muted">Estimated Amount</div>
                  <div className="text-base font-bold text-primary">
                    ₹{b.pricingSnapshot?.totalAmount} {b.pricingSnapshot?.currency || 'INR'}
                  </div>
                </div>
              </div>

              <div className="booking-card-details-grid grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-t border-b my-3 text-xs">
                <div>
                  <span className="text-muted block">Date</span>
                  <span className="font-semibold flex items-center gap-1 mt-0.5">
                    <Calendar size={13} className="text-primary" /> {b.date}
                  </span>
                </div>
                <div>
                  <span className="text-muted block">Time Slot</span>
                  <span className="font-semibold flex items-center gap-1 mt-0.5">
                    <Clock size={13} className="text-primary" /> {b.startTime} – {b.endTime}
                  </span>
                </div>
                <div>
                  <span className="text-muted block">Duration</span>
                  <span className="font-semibold mt-0.5 block">{b.durationMinutes} mins</span>
                </div>
                <div>
                  <span className="text-muted block">Vehicle</span>
                  <span className="font-semibold flex items-center gap-1 mt-0.5 truncate">
                    <Car size={13} className="text-primary" />{' '}
                    {b.vehicleSnapshot?.make || b.vehicle?.make} {b.vehicleSnapshot?.model || b.vehicle?.model}
                  </span>
                </div>
              </div>

              <div className="flex justify-between items-center mt-2 flex-wrap gap-2">
                <span className="text-3xs text-muted">
                  Booked on {new Date(b.createdAt).toLocaleDateString()}
                </span>
                <div className="flex items-center gap-2">
                  {b.status === 'COMPLETED' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm flex items-center gap-1"
                      onClick={() => setReviewingBooking(b)}
                    >
                      <Star size={13} className="fill-current" />
                      <span>Write Review</span>
                    </button>
                  )}
                  <Link
                    to={`/driver/bookings/${b._id}`}
                    className="btn btn-outline btn-sm flex items-center gap-1"
                  >
                    <span>View Details</span>
                    <ArrowRight size={14} />
                  </Link>
                </div>
              </div>
            </div>
          ))}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex justify-between items-center mt-4">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={pagination.page <= 1}
                onClick={() => fetchBookings(pagination.page - 1, activeTab)}
              >
                Previous
              </button>
              <span className="text-xs text-muted">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => fetchBookings(pagination.page + 1, activeTab)}
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}

      {/* Review Modal (Module 9) */}
      {reviewingBooking && (
        <ReviewModal
          booking={reviewingBooking}
          isOpen={Boolean(reviewingBooking)}
          onClose={() => setReviewingBooking(null)}
          onSuccess={() => fetchBookings(pagination.page, activeTab)}
        />
      )}
    </div>
  );
};

export default DriverBookingsPage;
