import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  MapPin,
  Star,
  Calendar,
  Zap,
  ShieldCheck,
  ChevronRight,
  Wifi,
  Coffee,
  Car,
  X
} from 'lucide-react';
import { formatTariffString } from '../../utils/pricingUtils';

const formatConnector = (type) => {
  switch (type) {
    case 'TYPE_2':
      return 'Type 2 AC';
    case 'CCS2':
      return 'CCS2 DC';
    case 'CHADEMO':
      return 'CHAdeMO';
    case 'GB_T':
      return 'GB/T';
    default:
      return type || 'Standard';
  }
};

const formatSpeed = (speed) => {
  switch (speed) {
    case 'RAPID':
      return 'Rapid';
    case 'FAST':
      return 'Fast';
    case 'NORMAL':
      return 'Standard';
    case 'SLOW':
      return 'Slow';
    default:
      return speed || '';
  }
};

const isDcFast = (connectorType, chargingSpeed, powerOutput) => {
  return (
    connectorType === 'CCS2' ||
    connectorType === 'CHADEMO' ||
    chargingSpeed === 'RAPID' ||
    Number(powerOutput) >= 30
  );
};

export const ChargerCard = ({
  charger,
  isSelected = false,
  isBookingExpanded = false,
  onSelect = () => {},
  onBookSlot
}) => {
  const navigate = useNavigate();
  const [imgError, setImgError] = useState(false);

  const handleBookSlotClick = (e) => {
    e.stopPropagation();
    if (onBookSlot) {
      onBookSlot(charger);
    } else {
      navigate(`/driver/chargers/${charger._id}#book-slot`);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(charger);
    }
  };

  const isAvailable = charger.status === 'ACTIVE' && charger.verificationStatus === 'APPROVED';
  const priceType =
    charger.pricing?.type === 'PER_KWH'
      ? 'kWh'
      : charger.pricing?.type === 'PER_HOUR'
      ? 'hr'
      : charger.pricing?.type === 'FIXED'
      ? 'session'
      : 'unit';

  const tariffText = formatTariffString(charger.pricing);
  const tariffLabel =
    charger.pricing?.type === 'PER_KWH'
      ? 'Energy tariff'
      : charger.pricing?.type === 'PER_HOUR'
      ? 'Hourly tariff'
      : charger.pricing?.type === 'FIXED'
      ? 'Session tariff'
      : 'Energy tariff';

  const hasPhoto = charger.images && charger.images.length > 0 && charger.images[0]?.url && !imgError;
  const isFast = isDcFast(charger.connectorType, charger.chargingSpeed, charger.powerOutput);

  return (
    <article
      className={`discovery-charger-card-v2 ${isSelected ? 'selected' : ''} ${isBookingExpanded ? 'booking-active' : ''}`}
      onClick={() => onSelect(charger)}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      aria-label={`${charger.title}, ${charger.city || charger.address}, ${tariffText}`}
    >
      {/* Top Media / Illustration Banner */}
      <div className="charger-card-media-banner">
        {hasPhoto ? (
          <img
            src={charger.images[0].url}
            alt={charger.title}
            className="charger-card-img"
            loading="lazy"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className={`charger-card-fallback-banner ${isFast ? 'banner-fast' : 'banner-standard'}`}>
            <div className="banner-backdrop-pattern" />
            <div className="banner-center-icon">
              <Zap size={32} className="text-white opacity-90" />
            </div>
            <div className="banner-watermark">
              <span className="banner-logo-text">EV-Share</span>
              <span className="banner-sub-text">{isFast ? 'High Speed DC' : 'AC Destination'}</span>
            </div>
          </div>
        )}

        {/* Floating Top Badges */}
        <div className="banner-top-badges">
          <span className={`status-pill ${isAvailable ? 'status-pill-available' : 'status-pill-offline'}`}>
            <span className={`status-dot ${isAvailable ? 'dot-pulse' : ''}`} />
            <span>{isAvailable ? 'Available' : 'Unavailable'}</span>
          </span>

          {charger.powerOutput && (
            <span className="power-pill">
              <Zap size={12} className="fill-current" />
              <span>{charger.powerOutput} kW</span>
            </span>
          )}
        </div>

        {/* Distance Floating Tag */}
        {charger.distanceKm !== undefined && (
          <div className="banner-distance-pill">
            <MapPin size={11} />
            <span>{charger.distanceKm} km away</span>
          </div>
        )}
      </div>

      {/* Card Content Body */}
      <div className="charger-card-body">
        {/* Title & Rating / Verified Badge */}
        <div className="card-header-line">
          <div className="card-title-wrap">
            <h3 className="card-station-title" title={charger.title}>
              {charger.title}
            </h3>
            <div className="card-station-location">
              <MapPin size={13} className="text-muted flex-shrink-0" />
              <span className="truncate">{charger.address || charger.city || 'Location available on map'}</span>
            </div>
          </div>

          {/* Real Rating ONLY if ratingAverage > 0, otherwise verified badge */}
          {charger.ratingAverage > 0 ? (
            <div
              className="rating-pill"
              title={`${charger.ratingAverage.toFixed(1)} stars out of ${charger.ratingCount || 1} verified review(s)`}
            >
              <Star size={12} className="fill-amber-400 text-amber-500" />
              <span className="rating-num">{charger.ratingAverage.toFixed(1)}</span>
              {charger.ratingCount > 0 && <span className="rating-count">({charger.ratingCount})</span>}
            </div>
          ) : (
            <div className="verified-badge-mini" title="Hardware inspected & host verified">
              <ShieldCheck size={13} className="text-emerald-600" />
              <span>Verified</span>
            </div>
          )}
        </div>

        {/* Technical Specs Tags */}
        <div className="card-specs-row">
          <span className="spec-tag spec-connector">
            {formatConnector(charger.connectorType)}
          </span>
          {charger.chargingSpeed && (
            <span className="spec-tag spec-speed">
              {formatSpeed(charger.chargingSpeed)}
            </span>
          )}
          {charger.chargerType && (
            <span className="spec-tag spec-type">
              {charger.chargerType === 'PUBLIC' ? 'Public Station' : 'Residential'}
            </span>
          )}
        </div>

        {/* Amenities Micro Chips (WiFi, CCTV, Restroom, etc.) */}
        {charger.amenities && charger.amenities.length > 0 && (
          <div className="card-amenities-row">
            {charger.amenities.slice(0, 3).map((amenity) => (
              <span key={amenity} className="amenity-chip-micro">
                {amenity === 'WiFi' && <Wifi size={10} />}
                {amenity === 'Cafe' && <Coffee size={10} />}
                {amenity === 'Parking' && <Car size={10} />}
                <span>{amenity}</span>
              </span>
            ))}
            {charger.amenities.length > 3 && (
              <span className="amenity-chip-more">+{charger.amenities.length - 3}</span>
            )}
          </div>
        )}

        {/* Pricing & Booking CTA Footer */}
        <div className="card-pricing-footer">
          <div className="price-container">
            <span className="price-label">{tariffLabel}</span>
            <div className="price-value-line" title={tariffText}>
              <span className="currency-symbol">₹</span>
              <span className="price-number">
                {Number(charger.pricing?.amount || 0).toFixed(2)}
              </span>
              <span className="price-unit">/{priceType}</span>
            </div>
          </div>

          <div className="card-action-btns">
            <Link
              to={`/driver/chargers/${charger._id}`}
              className="btn btn-outline btn-sm card-view-btn"
              onClick={(e) => e.stopPropagation()}
              aria-label={`View details and specs for ${charger.title}`}
            >
              Details
            </Link>

            {isAvailable && (
              <button
                type="button"
                className={`btn ${isBookingExpanded ? 'btn-secondary card-book-btn-active' : 'btn-primary'} btn-sm card-book-btn`}
                onClick={handleBookSlotClick}
                aria-label={isBookingExpanded ? `Close booking for ${charger.title}` : `Book a charging slot at ${charger.title}`}
                aria-expanded={isBookingExpanded}
              >
                {isBookingExpanded ? (
                  <>
                    <X size={14} />
                    <span>Cancel</span>
                  </>
                ) : (
                  <>
                    <Calendar size={14} />
                    <span>Book Slot</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};

export default ChargerCard;
