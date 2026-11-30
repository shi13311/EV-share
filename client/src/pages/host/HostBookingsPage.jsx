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
  FileText,
  User
} from 'lucide-react';
import { bookingService, hostService } from '../../services';
import LoadingSpinner from '../../components/common/LoadingSpinner';

export const HostBookingsPage = () => {
  const [bookings, setBookings] = useState([]);
  const [chargers, setChargers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filter state
  const [selectedCharger, setSelectedCharger] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [filterType, setFilterType] = useState('upcoming'); // 'upcoming', 'past', 'all'

  // Load host chargers for filter dropdown
  useEffect(() => {
    const fetchChargers = async () => {
      try {
        const res = await hostService.getMyChargers({ limit: 50 });
        setChargers(res.data?.chargers || []);
      } catch (err) {
        // Silent fail for dropdown options
      }
    };
    fetchChargers();
  }, []);

  const fetchHostBookings = async (page = 1) => {
    try {
      setLoading(true);
      setError(null);

      const params = { page, limit: 10 };
      if (selectedCharger) params.charger = selectedCharger;
      if (selectedStatus) params.status = selectedStatus;
      if (selectedDate) params.date = selectedDate;

      if (filterType === 'upcoming') {
        params.upcoming = true;
      } else if (filterType === 'past') {
        params.past = true;
      }

      const res = await bookingService.getHostBookings(params);
      setBookings(res.data?.bookings || []);
      setPagination(res.data?.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err.message || 'Failed to load bookings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHostBookings(1);
  }, [selectedCharger, selectedStatus, selectedDate, filterType]);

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
      {/* Page Header */}
      <div className="chargers-header-row mb-6">
        <div>
          <h1 className="page-title">Charger Reservations</h1>
          <p className="text-muted text-sm">
            Monitor incoming and historical bookings for your charging stations.
          </p>
        </div>
        <Link to="/host/chargers" className="btn btn-outline btn-sm">
          Manage Chargers
        </Link>
      </div>

      {/* Filter Bar */}
      <div className="filters-card p-4 border rounded-lg mb-6 bg-surface">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {/* Quick Filter: Upcoming / Past / All */}
          <div>
            <label className="text-xs text-muted block mb-1">Time Horizon</label>
            <select
              className="form-select text-xs w-full"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
            >
              <option value="upcoming">Upcoming Bookings</option>
              <option value="past">Past / Completed</option>
              <option value="all">All Bookings</option>
            </select>
          </div>

          {/* Charger Filter */}
          <div>
            <label className="text-xs text-muted block mb-1">Station / Charger</label>
            <select
              className="form-select text-xs w-full"
              value={selectedCharger}
              onChange={(e) => setSelectedCharger(e.target.value)}
            >
              <option value="">All Chargers</option>
              {chargers.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div>
            <label className="text-xs text-muted block mb-1">Status</label>
            <select
              className="form-select text-xs w-full"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>

          {/* Date Filter */}
          <div>
            <label className="text-xs text-muted block mb-1">Date</label>
            <input
              type="date"
              className="form-input text-xs w-full"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Bookings List */}
      {loading ? (
        <div className="py-12">
          <LoadingSpinner size="large" message="Loading reservations..." />
        </div>
      ) : error ? (
        <div className="alert-box alert-error mb-6">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      ) : bookings.length === 0 ? (
        <div className="empty-state-card text-center py-12">
          <FileText size={48} className="mx-auto text-muted mb-3" />
          <h3 className="text-base font-bold mb-1">No reservations found</h3>
          <p className="text-xs text-muted">
            There are no bookings matching the selected criteria.
          </p>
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
                  <div className="text-xs text-muted">
                    Driver: <strong>{b.driver?.name || 'EV Driver'}</strong>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs text-muted">Estimated Tariff</div>
                  <div className="text-base font-bold text-primary">
                    ₹{b.pricingSnapshot?.totalAmount} {b.pricingSnapshot?.currency || 'INR'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-t border-b my-3 text-xs">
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

              <div className="flex justify-between items-center mt-2">
                <span className="text-3xs text-muted">
                  Booked on {new Date(b.createdAt).toLocaleDateString()}
                </span>
                <Link
                  to={`/host/bookings/${b._id}`}
                  className="btn btn-outline btn-sm flex items-center gap-1"
                >
                  <span>View Details</span>
                  <ArrowRight size={14} />
                </Link>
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
                onClick={() => fetchHostBookings(pagination.page - 1)}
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
                onClick={() => fetchHostBookings(pagination.page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default HostBookingsPage;
