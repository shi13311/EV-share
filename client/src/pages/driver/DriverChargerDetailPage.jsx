import React, { useState, useEffect } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import {
  Zap,
  MapPin,
  Clock,
  ArrowLeft,
  DollarSign,
  ShieldCheck,
  Compass,
  Check,
  Navigation,
  Calendar,
  Layers,
  ExternalLink,
  Wifi,
  Coffee,
  Car,
  Star
} from 'lucide-react';
import { chargerService } from '../../services';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import ChargingSlotSelector from '../../components/charger/ChargingSlotSelector';
import ChargerReviewsSection from '../../components/review/ChargerReviewsSection';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { calculateEstimatedPricing, formatTariffString } from '../../utils/pricingUtils';

const formatConnector = (type) => {
  switch (type) {
    case 'TYPE_2':
      return 'Type 2 AC';
    case 'CCS2':
      return 'CCS2 DC (Fast)';
    case 'CHADEMO':
      return 'CHAdeMO DC';
    case 'GB_T':
      return 'GB/T Standard';
    default:
      return type || 'Standard';
  }
};

export const DriverChargerDetailPage = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();

  const [charger, setCharger] = useState(null);
  useDocumentTitle(charger?.title ? `${charger.title} | EV-Share` : 'Charger Details');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedImgIndex, setSelectedImgIndex] = useState(0);

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        setLoading(true);
        setError(null);

        const coords =
          searchParams.get('lat') && searchParams.get('lng')
            ? {
                latitude: Number(searchParams.get('lat')),
                longitude: Number(searchParams.get('lng'))
              }
            : null;

        const res = await chargerService.getPublicChargerDetails(id, coords);
        setCharger(res.data?.charger);
      } catch (err) {
        setError(err.message || 'Failed to load charger details');
      } finally {
        setLoading(false);
      }
    };

    fetchDetails();
  }, [id, searchParams]);

  if (loading) {
    return (
      <div className="discovery-page-container">
        <div className="py-20 flex justify-center">
          <LoadingSpinner size="large" message="Loading charger specifications and live availability..." />
        </div>
      </div>
    );
  }

  if (error || !charger) {
    return (
      <div className="discovery-page-container">
        <div className="discovery-empty-card py-16">
          <div className="empty-icon-box mb-3">
            <MapPin size={40} className="text-slate-400" />
          </div>
          <h2 className="text-xl font-bold text-slate-800 mb-2">Charging Station Not Found</h2>
          <p className="text-slate-600 max-w-md mx-auto mb-6">
            {error || 'The requested charging station is not available or does not exist.'}
          </p>
          <Link to="/driver/chargers" className="btn btn-primary inline-flex items-center gap-2">
            <ArrowLeft size={16} /> Back to Search Results
          </Link>
        </div>
      </div>
    );
  }

  const isAvailable = charger.status === 'ACTIVE' && charger.verificationStatus === 'APPROVED';
  const hasPhotos = charger.images && charger.images.length > 0;
  const priceType =
    charger.pricing?.type === 'PER_KWH'
      ? 'kWh'
      : charger.pricing?.type === 'PER_HOUR'
      ? 'hr'
      : charger.pricing?.type === 'FIXED'
      ? 'session'
      : 'unit';

  const pricingEstimate1h = calculateEstimatedPricing(charger.pricing, 60, {
    powerOutput: charger.powerOutput || 7.4
  });

  const mapsUrl =
    charger.location?.coordinates && charger.location.coordinates.length === 2
      ? `https://www.google.com/maps/search/?api=1&query=${charger.location.coordinates[1]},${charger.location.coordinates[0]}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${charger.address}, ${charger.city}`
        )}`;

  return (
    <div className="discovery-page-container">
      {/* Breadcrumb Navigation */}
      <div className="detail-breadcrumbs-bar mb-4">
        <Link to="/driver/chargers" className="breadcrumb-back-link">
          <ArrowLeft size={16} />
          <span>Back to Find Chargers</span>
        </Link>
        <span className="breadcrumb-separator">/</span>
        <span className="breadcrumb-current truncate">{charger.title}</span>
      </div>

      {/* Main Detail Two-Column Layout */}
      <div className="charger-detail-split-layout">
        {/* Left Column: Station Specifications & Content */}
        <div className="charger-detail-main-col">
          {/* Station Visual Banner / Gallery */}
          <div className="detail-hero-banner-card">
            {hasPhotos ? (
              <div className="detail-gallery-container">
                <div className="detail-gallery-main">
                  <img
                    src={charger.images[selectedImgIndex]?.url || charger.images[0].url}
                    alt={charger.images[selectedImgIndex]?.caption || charger.title}
                    className="detail-main-img"
                  />
                  {charger.images[selectedImgIndex]?.caption && (
                    <div className="detail-img-caption">
                      {charger.images[selectedImgIndex].caption}
                    </div>
                  )}
                </div>
                {charger.images.length > 1 && (
                  <div className="detail-gallery-thumbs">
                    {charger.images.map((img, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedImgIndex(idx)}
                        className={`gallery-thumb-btn ${selectedImgIndex === idx ? 'active' : ''}`}
                      >
                        <img src={img.url} alt={`Thumbnail ${idx + 1}`} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="detail-fallback-banner">
                <div className="detail-banner-content">
                  <div className="detail-banner-icon">
                    <Zap size={36} className="text-white" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-white mb-1">{charger.title}</h2>
                    <p className="text-sm text-emerald-100 m-0">
                      {charger.city || charger.address} • {charger.powerOutput} kW {formatConnector(charger.connectorType)}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Station Title Header Card */}
          <div className="detail-title-card">
            <div className="detail-title-top">
              <div>
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className={`status-pill ${isAvailable ? 'status-pill-available' : 'status-pill-offline'}`}>
                    <span className={`status-dot ${isAvailable ? 'dot-pulse' : ''}`} />
                    <span>{isAvailable ? 'Active Station' : 'Temporarily Unavailable'}</span>
                  </span>

                  {charger.ratingAverage > 0 ? (
                    <div className="rating-pill">
                      <Star size={13} className="fill-amber-400 text-amber-500" />
                      <span className="rating-num">{charger.ratingAverage.toFixed(1)}</span>
                      <span className="rating-count">({charger.ratingCount} reviews)</span>
                    </div>
                  ) : (
                    <div className="verified-badge-mini">
                      <ShieldCheck size={13} className="text-emerald-600" />
                      <span>Verified Station</span>
                    </div>
                  )}
                </div>

                <h1 className="detail-page-heading">{charger.title}</h1>

                <div className="detail-location-line">
                  <MapPin size={15} className="text-muted flex-shrink-0" />
                  <span>
                    {charger.address}, {charger.city}, {charger.state} {charger.postalCode ? `- ${charger.postalCode}` : ''}
                  </span>
                </div>
              </div>

              {charger.distanceKm !== undefined && (
                <div className="distance-badge-lg flex-shrink-0">
                  <Navigation size={16} />
                  <span>{charger.distanceKm} km away</span>
                </div>
              )}
            </div>
          </div>

          {/* Technical Specifications Grid */}
          <div className="detail-section-card">
            <h3 className="detail-card-heading">
              <Zap size={18} className="text-primary" /> Technical Specifications
            </h3>
            <div className="specs-items-grid">
              <div className="spec-item-box">
                <span className="spec-item-label">Connector Standard</span>
                <span className="spec-item-val font-semibold text-primary">
                  {formatConnector(charger.connectorType)}
                </span>
              </div>
              <div className="spec-item-box">
                <span className="spec-item-label">Power Output</span>
                <span className="spec-item-val font-bold text-slate-900">
                  {charger.powerOutput} kW
                </span>
              </div>
              <div className="spec-item-box">
                <span className="spec-item-label">Speed Category</span>
                <span className="spec-item-val font-semibold text-slate-700">
                  {charger.chargingSpeed || 'Standard'}
                </span>
              </div>
              <div className="spec-item-box">
                <span className="spec-item-label">Station Access</span>
                <span className="spec-item-val font-semibold text-slate-700">
                  {charger.chargerType === 'PUBLIC' ? 'Public Access' : 'Residential'}
                </span>
              </div>
            </div>
          </div>

          {/* Pricing & Commercials Card */}
          <div className="detail-section-card">
            <h3 className="detail-card-heading">
              <DollarSign size={18} className="text-primary" /> Tariff & Pricing Breakdown
            </h3>
            <div className="pricing-overview-box">
              <div className="pricing-primary-rate">
                <span className="text-xs text-muted uppercase font-semibold">
                  {charger.pricing?.type === 'PER_KWH' ? 'Energy Tariff' : 'Standard Tariff'}
                </span>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-2xl font-extrabold text-emerald-600 font-mono">
                    ₹{Number(charger.pricing?.amount || 0).toFixed(2)}
                  </span>
                  <span className="text-sm text-slate-600 font-medium">/{priceType}</span>
                </div>
                <div className="text-2xs font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 mt-1.5 inline-block">
                  {formatTariffString(charger.pricing)}
                </div>
              </div>

              <div className="pricing-model-desc">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-slate-800">
                    Billing Model: {charger.pricing?.type || 'Standard'}
                  </span>
                  {charger.pricing?.type === 'PER_KWH' && (
                    <span className="text-3xs font-semibold uppercase text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      ~{charger.powerOutput || 7.4} kW speed
                    </span>
                  )}
                </div>

                {charger.pricing?.type === 'PER_KWH' ? (
                  <div className="space-y-1.5">
                    <p className="text-xs text-slate-600 m-0">
                      Transparent cost calculated per kilowatt-hour (kWh) of electricity supplied to your vehicle.
                    </p>
                    <div className="text-xs bg-slate-50 border border-slate-200 rounded-md p-2.5">
                      <div className="font-semibold text-slate-800 mb-1">
                        1-Hour Session Estimate:
                      </div>
                      <div className="text-slate-600">
                        {pricingEstimate1h.estimatedKwh} kWh delivery (~{pricingEstimate1h.powerOutput} kW × 1 hr) ={' '}
                        <strong className="text-emerald-700 font-mono">₹{pricingEstimate1h.totalAmount}</strong>
                      </div>
                      <div className="text-2xs text-slate-500 italic mt-1">
                        * {pricingEstimate1h.disclaimer}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="text-xs text-slate-600 m-0">
                      {charger.pricing?.type === 'PER_HOUR'
                        ? 'Calculated hourly based on total connected parking and charging duration.'
                        : 'Flat rate per charging session.'}
                    </p>
                    <div className="text-2xs text-slate-500 italic mt-1">
                      * {pricingEstimate1h.disclaimer}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Description & On-Site Amenities */}
          <div className="detail-section-card">
            <h3 className="detail-card-heading">
              <Layers size={18} className="text-primary" /> Host Description & Amenities
            </h3>
            <div className="detail-desc-content">
              <p className="text-sm text-slate-700 leading-relaxed">
                {charger.description || 'No additional access instructions provided by host.'}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100">
              <span className="text-xs font-bold uppercase tracking-wider text-muted block mb-2">
                Available Amenities
              </span>
              {charger.amenities && charger.amenities.length > 0 ? (
                <div className="amenities-tags-grid">
                  {charger.amenities.map((a) => (
                    <span key={a} className="amenity-feature-pill">
                      {a === 'WiFi' && <Wifi size={13} className="text-primary" />}
                      {a === 'Cafe' && <Coffee size={13} className="text-primary" />}
                      {a === 'Parking' && <Car size={13} className="text-primary" />}
                      {!['WiFi', 'Cafe', 'Parking'].includes(a) && (
                        <Check size={13} className="text-primary" />
                      )}
                      <span>{a}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted">No specific amenities listed for this station.</p>
              )}
            </div>

            <div className="verified-host-banner mt-4">
              <ShieldCheck size={20} className="text-emerald-600 flex-shrink-0" />
              <div className="text-xs text-slate-600">
                <strong className="text-slate-800">Verified Station Hardware:</strong> This charger's electrical specifications and host identity are verified by EV-Share platform administrators.
              </div>
            </div>
          </div>

          {/* Location & Directions Card */}
          <div className="detail-section-card">
            <div className="flex justify-between items-center mb-3">
              <h3 className="detail-card-heading m-0">
                <Compass size={18} className="text-primary" /> Location & Directions
              </h3>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-outline btn-xs flex items-center gap-1.5"
              >
                <span>Get Directions</span>
                <ExternalLink size={12} />
              </a>
            </div>

            <div className="location-info-box">
              <p className="text-sm font-semibold text-slate-800 mb-1">
                {charger.address}
              </p>
              <p className="text-xs text-muted mb-2">
                {charger.city}, {charger.state} - {charger.postalCode}, {charger.country || 'India'}
              </p>
              {charger.location?.coordinates && (
                <div className="text-2xs font-mono text-slate-500 bg-slate-50 py-1 px-2 rounded inline-block">
                  GPS: {charger.location.coordinates[1]?.toFixed(5)}° N, {charger.location.coordinates[0]?.toFixed(5)}° E
                </div>
              )}
            </div>
          </div>

          {/* Ratings & Community Reviews */}
          <div className="detail-section-card">
            <ChargerReviewsSection chargerId={charger._id} />
          </div>
        </div>

        {/* Right Column: Sticky Booking Card & Slot Picker */}
        <div className="charger-detail-sidebar-col">
          <div className="sticky-booking-sidebar-card">
            <div id="book-slot">
              <ChargingSlotSelector
                charger={charger}
                chargerId={charger._id}
                pricing={charger.pricing}
                powerOutput={charger.powerOutput}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DriverChargerDetailPage;
