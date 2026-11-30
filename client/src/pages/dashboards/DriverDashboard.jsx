import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Compass,
  Calendar,
  Car,
  Plus,
  ArrowRight,
  Clock,
  MapPin,
  BatteryCharging,
  Zap,
  CalendarCheck,
  Star,
  CheckCircle2,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';
import { useAuth } from '../../context';
import { vehicleService, bookingService, chargerService } from '../../services';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ChargerCard from '../../components/discovery/ChargerCard';
import BookingModal from '../../components/booking/BookingModal';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export const DriverDashboard = () => {
  useDocumentTitle('Driver Dashboard');
  const { user } = useAuth();
  const navigate = useNavigate();

  const [vehicles, setVehicles] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [recommendedChargers, setRecommendedChargers] = useState([]);
  const [loading, setLoading] = useState(true);

  // Granular section errors to distinguish failed API calls from genuine empty states
  const [errors, setErrors] = useState({
    vehicles: null,
    bookings: null,
    chargers: null
  });

  // Direct modal booking state
  const [bookingCharger, setBookingCharger] = useState(null);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      setErrors({ vehicles: null, bookings: null, chargers: null });

      const [vehiclesRes, bookingsRes, chargersRes] = await Promise.allSettled([
        vehicleService.getVehicles(),
        bookingService.getMyBookings({ limit: 5 }),
        chargerService.getNearbyChargers({ limit: 3 })
      ]);

      const newErrors = { vehicles: null, bookings: null, chargers: null };

      if (vehiclesRes.status === 'fulfilled') {
        setVehicles(vehiclesRes.value?.data?.vehicles || []);
      } else {
        newErrors.vehicles = vehiclesRes.reason?.message || 'Unable to load vehicle data.';
      }

      if (bookingsRes.status === 'fulfilled') {
        setBookings(bookingsRes.value?.data?.bookings || []);
      } else {
        newErrors.bookings = bookingsRes.reason?.message || 'Unable to load booking history.';
      }

      if (chargersRes.status === 'fulfilled') {
        setRecommendedChargers(chargersRes.value?.data?.data || []);
      } else {
        newErrors.chargers = chargersRes.reason?.message || 'Unable to load nearby chargers.';
      }

      setErrors(newErrors);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const allSectionsFailed = Boolean(errors.vehicles && errors.bookings && errors.chargers);

  const primaryVehicle = vehicles.find((v) => v.isPrimary) || vehicles[0] || null;

  // Identify next upcoming reservation (CONFIRMED or PENDING)
  const upcomingBooking = bookings.find((b) =>
    ['CONFIRMED', 'PENDING'].includes(b.status)
  );

  return (
    <div className="driver-dashboard-container">
      {/* 1. Primary Hero: Where can I charge my EV? */}
      <div className="dashboard-hero-card">
        <div className="dashboard-hero-content">
          <div className="dashboard-hero-badge">
            <Zap size={15} />
            <span>Driver Dashboard</span>
          </div>
          <h2 className="dashboard-hero-title">
            Welcome back, {user?.name?.split(' ')[0] || 'Driver'}!
          </h2>
          <p className="dashboard-hero-subtitle">
            Find charging stations near you, check real-time availability, and reserve your slot in 3 easy steps.
          </p>
          <div className="dashboard-hero-actions">
            <Link to="/driver/chargers" className="btn btn-primary btn-lg hero-cta-btn">
              <Compass size={20} />
              <span>Find a Charger</span>
              <ArrowRight size={18} />
            </Link>
            <Link to="/driver/bookings" className="btn btn-outline btn-lg">
              <Calendar size={18} />
              <span>My Bookings</span>
            </Link>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner message="Loading your dashboard..." />
      ) : allSectionsFailed ? (
        <div className="dashboard-section-block">
          <div className="empty-panel-box border-red-200 bg-red-50 text-center py-8">
            <AlertTriangle size={40} className="text-red-500 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-gray-900 mb-1">Dashboard Connection Error</h3>
            <p className="text-sm text-gray-600 max-w-md mx-auto mb-4">
              We couldn't connect to the server to load your vehicles, bookings, or nearby stations. Please check your network connection and try again.
            </p>
            <button
              type="button"
              onClick={fetchDashboardData}
              className="btn btn-primary btn-sm inline-flex items-center gap-2"
            >
              <RefreshCw size={15} />
              <span>Retry Dashboard</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 2. Upcoming Reservation Banner (Answers: Do I have an upcoming booking?) */}
          <div className="dashboard-section-block">
            {errors.bookings ? (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between text-sm text-red-700">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={16} className="text-red-500 shrink-0" />
                  <span>{errors.bookings}</span>
                </div>
                <button
                  type="button"
                  onClick={fetchDashboardData}
                  className="btn btn-outline btn-xs flex items-center gap-1 text-red-700 border-red-300 hover:bg-red-100"
                >
                  <RefreshCw size={12} /> Retry
                </button>
              </div>
            ) : upcomingBooking ? (
              <div className="upcoming-booking-card">
                <div className="upcoming-card-header">
                  <div className="upcoming-badge">
                    <Clock size={16} />
                    <span>Next Upcoming Reservation</span>
                  </div>
                  <span className={`status-pill status-pill-${upcomingBooking.status.toLowerCase()}`}>
                    {upcomingBooking.status}
                  </span>
                </div>

                <div className="upcoming-card-body">
                  <div className="upcoming-main-info">
                    <h3 className="upcoming-station-title">
                      {upcomingBooking.charger?.title || 'Charging Station'}
                    </h3>
                    <p className="upcoming-location">
                      <MapPin size={15} />
                      <span>
                        {upcomingBooking.charger?.address || ''}{' '}
                        {upcomingBooking.charger?.city ? `• ${upcomingBooking.charger.city}` : ''}
                      </span>
                    </p>
                  </div>

                  <div className="upcoming-schedule-grid">
                    <div className="schedule-item">
                      <span className="schedule-label">Date</span>
                      <span className="schedule-val">{upcomingBooking.date}</span>
                    </div>
                    <div className="schedule-item">
                      <span className="schedule-label">Time Slot</span>
                      <span className="schedule-val">
                        {upcomingBooking.startTime} - {upcomingBooking.endTime}
                      </span>
                    </div>
                    <div className="schedule-item">
                      <span className="schedule-label">Booking Code</span>
                      <span className="schedule-val booking-code-tag">
                        {upcomingBooking.bookingCode}
                      </span>
                    </div>
                    <div className="schedule-item">
                      <span className="schedule-label">Amount</span>
                      <span className="schedule-val amount-val">
                        ₹{upcomingBooking.pricingSnapshot?.totalAmount ?? upcomingBooking.totalPrice ?? '—'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="upcoming-card-footer">
                  <Link
                    to={`/driver/bookings/${upcomingBooking._id}`}
                    className="btn btn-secondary btn-sm"
                  >
                    View Booking Details
                  </Link>
                  {upcomingBooking.charger?._id && (
                    <Link
                      to={`/driver/chargers/${upcomingBooking.charger._id}`}
                      className="btn btn-outline btn-sm"
                    >
                      Station Info & Directions
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <div className="no-upcoming-banner">
                <div className="no-upcoming-content">
                  <CalendarCheck size={22} className="no-upcoming-icon" />
                  <div>
                    <h4>No active reservations scheduled</h4>
                    <p>You have no pending or confirmed bookings today. Find an available charger whenever you're ready.</p>
                  </div>
                </div>
                <Link to="/driver/chargers" className="btn btn-primary btn-sm">
                  <Compass size={15} /> Find Chargers
                </Link>
              </div>
            )}
          </div>

          {/* 3. Available Charging Stations (Answers: Where can I charge? How can I book?) */}
          {errors.chargers ? (
            <div className="dashboard-section-block">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-center justify-between text-sm text-amber-800">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={16} className="text-amber-600 shrink-0" />
                  <span>{errors.chargers}</span>
                </div>
                <button
                  type="button"
                  onClick={fetchDashboardData}
                  className="btn btn-outline btn-xs flex items-center gap-1 text-amber-800 border-amber-300 hover:bg-amber-100"
                >
                  <RefreshCw size={12} /> Retry
                </button>
              </div>
            </div>
          ) : recommendedChargers.length > 0 ? (
            <div className="dashboard-section-block">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                    <Zap size={18} className="text-primary" />
                    <span>Available Charging Stations</span>
                  </h3>
                  <p className="text-xs text-muted">Verified stations ready for booking</p>
                </div>
                <Link to="/driver/chargers" className="text-sm font-semibold text-primary hover:underline flex items-center gap-1">
                  <span>View All</span>
                  <ArrowRight size={14} />
                </Link>
              </div>

              <div className="discovery-cards-stack">
                {recommendedChargers.map((charger) => (
                  <ChargerCard
                    key={charger._id}
                    charger={charger}
                    onBookSlot={(c) => setBookingCharger(c)}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {/* 4. Vehicle & Recent History */}
          <div className="dashboard-grid-two-col">
            {/* Primary Vehicle Summary */}
            <div className="dashboard-card-panel">
              <div className="card-panel-header">
                <div className="card-panel-title">
                  <Car size={18} />
                  <h3>Primary Vehicle</h3>
                </div>
                <Link to="/driver/vehicles" className="card-panel-link">
                  Manage ({vehicles.length}) →
                </Link>
              </div>

              {errors.vehicles ? (
                <div className="empty-panel-box">
                  <AlertTriangle size={32} className="text-amber-500 mb-2" />
                  <h4 className="text-gray-900 font-semibold text-sm">Unable to load vehicle data</h4>
                  <p className="text-xs text-muted max-w-xs">{errors.vehicles}</p>
                  <button
                    type="button"
                    onClick={fetchDashboardData}
                    className="btn btn-outline btn-xs mt-3 flex items-center gap-1.5"
                  >
                    <RefreshCw size={12} /> Retry
                  </button>
                </div>
              ) : primaryVehicle ? (
                <div className="vehicle-summary-body">
                  <div className="vehicle-title-row">
                    <div>
                      <h4 className="vehicle-make-model">
                        {primaryVehicle.make} {primaryVehicle.model}
                      </h4>
                      <span className="vehicle-reg-tag">
                        {primaryVehicle.registrationNumber}
                      </span>
                    </div>
                    {primaryVehicle.isPrimary && (
                      <span className="badge-primary-pill">
                        <Star size={13} fill="currentColor" /> Primary
                      </span>
                    )}
                  </div>

                  <div className="vehicle-specs-grid">
                    <div className="spec-card">
                      <Zap size={16} className="spec-icon" />
                      <div>
                        <span className="spec-sub">Connector</span>
                        <span className="spec-main">{primaryVehicle.connectorType}</span>
                      </div>
                    </div>

                    <div className="spec-card">
                      <BatteryCharging size={16} className="spec-icon" />
                      <div>
                        <span className="spec-sub">Battery Capacity</span>
                        <span className="spec-main">{primaryVehicle.batteryCapacity} kWh</span>
                      </div>
                    </div>
                  </div>

                  <div className="vehicle-actions-row">
                    <Link to="/driver/chargers" className="btn btn-primary btn-sm">
                      <Compass size={15} /> Find Compatible Chargers
                    </Link>
                    <Link to="/driver/vehicles/new" className="btn btn-outline btn-sm">
                      <Plus size={15} /> Add Another EV
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="empty-panel-box">
                  <Car size={36} className="empty-icon" />
                  <h4>No Vehicle Registered</h4>
                  <p>Register your electric vehicle to automatically prefill slot bookings.</p>
                  <Link to="/driver/vehicles/new" className="btn btn-primary btn-sm mt-3">
                    <Plus size={16} /> Register EV
                  </Link>
                </div>
              )}
            </div>

            {/* Recent Bookings List */}
            <div className="dashboard-card-panel">
              <div className="card-panel-header">
                <div className="card-panel-title">
                  <Calendar size={18} />
                  <h3>Recent Bookings</h3>
                </div>
                <Link to="/driver/bookings" className="card-panel-link">
                  View All →
                </Link>
              </div>

              {errors.bookings ? (
                <div className="empty-panel-box">
                  <AlertTriangle size={32} className="text-amber-500 mb-2" />
                  <h4 className="text-gray-900 font-semibold text-sm">Unable to load booking history</h4>
                  <p className="text-xs text-muted max-w-xs">{errors.bookings}</p>
                  <button
                    type="button"
                    onClick={fetchDashboardData}
                    className="btn btn-outline btn-xs mt-3 flex items-center gap-1.5"
                  >
                    <RefreshCw size={12} /> Retry
                  </button>
                </div>
              ) : bookings.length > 0 ? (
                <div className="recent-bookings-list">
                  {bookings.slice(0, 4).map((b) => (
                    <div key={b._id} className="recent-booking-item">
                      <div className="recent-booking-info">
                        <span className="recent-booking-station">
                          {b.charger?.title || 'Charging Station'}
                        </span>
                        <span className="recent-booking-meta">
                          {b.date} • {b.startTime} - {b.endTime}
                        </span>
                      </div>
                      <div className="recent-booking-right">
                        <span className={`status-pill status-pill-${b.status.toLowerCase()}`}>
                          {b.status}
                        </span>
                        <Link
                          to={`/driver/bookings/${b._id}`}
                          className="btn btn-outline btn-xs"
                        >
                          View
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-panel-box">
                  <CalendarCheck size={36} className="empty-icon" />
                  <h4>No Booking History</h4>
                  <p>Your previous and upcoming charging sessions will show up here.</p>
                  <Link to="/driver/chargers" className="btn btn-primary btn-sm mt-3">
                    <Compass size={16} /> Explore Chargers
                  </Link>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Direct Booking Modal */}
      {bookingCharger && (
        <BookingModal
          isOpen={Boolean(bookingCharger)}
          onClose={() => setBookingCharger(null)}
          charger={bookingCharger}
          onBookingSuccess={() => {
            setBookingCharger(null);
            fetchDashboardData();
          }}
        />
      )}
    </div>
  );
};

export default DriverDashboard;
