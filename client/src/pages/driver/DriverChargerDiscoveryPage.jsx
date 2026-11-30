import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  MapPin,
  Compass,
  AlertCircle,
  Map,
  List,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  X,
  Zap,
  SlidersHorizontal
} from 'lucide-react';
import { chargerService } from '../../services';
import ChargerMap from '../../components/discovery/ChargerMap';
import ChargerCard from '../../components/discovery/ChargerCard';
import ChargerFilters from '../../components/discovery/ChargerFilters';
import BookingModal from '../../components/booking/BookingModal';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

// Skeleton loader component for loading states
const ChargerCardSkeleton = () => (
  <div className="discovery-card-skeleton" aria-hidden="true">
    <div className="skeleton-media shimmer" />
    <div className="skeleton-body">
      <div className="skeleton-line skeleton-title shimmer" />
      <div className="skeleton-line skeleton-sub shimmer" />
      <div className="skeleton-pills-row">
        <div className="skeleton-pill shimmer" />
        <div className="skeleton-pill shimmer" />
        <div className="skeleton-pill shimmer" />
      </div>
      <div className="skeleton-footer">
        <div className="skeleton-line skeleton-price shimmer" />
        <div className="skeleton-btn shimmer" />
      </div>
    </div>
  </div>
);

export const DriverChargerDiscoveryPage = () => {
  useDocumentTitle('Find EV Chargers');
  const [searchParams, setSearchParams] = useSearchParams();

  // Inline expanded booking charger ID (null when no inline booking form is open)
  const [expandedChargerId, setExpandedChargerId] = useState(null);

  // Controlled input states (for typing without triggering searches on keystroke)
  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const [locationInput, setLocationInput] = useState(
    searchParams.get('loc') || searchParams.get('city') || ''
  );

  // Active searched location state (set only on form submit or GPS)
  const [activeLocation, setActiveLocation] = useState(() => {
    const lat = searchParams.get('lat');
    const lng = searchParams.get('lng');
    if (lat && lng && !isNaN(Number(lat)) && !isNaN(Number(lng))) {
      return {
        latitude: Number(lat),
        longitude: Number(lng),
        label: searchParams.get('loc') || searchParams.get('city') || 'Specified Location'
      };
    }
    return null;
  });

  const [activeCityFallback, setActiveCityFallback] = useState(
    !searchParams.get('lat') ? searchParams.get('city') || '' : ''
  );

  const [activeKeyword, setActiveKeyword] = useState(searchParams.get('search') || '');

  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState(null);

  // Filters State
  const [filters, setFilters] = useState({
    radius: Number(searchParams.get('radius')) || 10,
    sort: searchParams.get('sort') || 'nearest',
    chargerType: searchParams.get('chargerType') || undefined,
    connectorType: searchParams.get('connectorType') || undefined,
    chargingSpeed: searchParams.get('chargingSpeed') || undefined,
    maxPrice: searchParams.get('maxPrice') ? Number(searchParams.get('maxPrice')) : undefined,
    minPower: searchParams.get('minPower') ? Number(searchParams.get('minPower')) : undefined,
    amenities: searchParams.get('amenities') ? searchParams.get('amenities').split(',') : []
  });

  // Results State
  const [chargers, setChargers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0, pages: 1 });
  const [selectedCharger, setSelectedCharger] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Mobile View Toggle ('map' | 'list')
  const [mobileView, setMobileView] = useState('list');

  // Race-condition prevention request tracker
  const requestIdRef = useRef(0);

  // Core fetch function
  const executeSearch = useCallback(
    async ({
      page = 1,
      location = activeLocation,
      cityFallback = activeCityFallback,
      keyword = activeKeyword,
      filterState = filters
    } = {}) => {
      const currentReqId = ++requestIdRef.current;
      try {
        setLoading(true);
        setError(null);

        const params = {
          page,
          limit: 12,
          radius: filterState.radius,
          sort: filterState.sort
        };

        if (location?.latitude !== undefined && location?.longitude !== undefined) {
          params.latitude = location.latitude;
          params.longitude = location.longitude;
        } else if (cityFallback && cityFallback.trim()) {
          params.city = cityFallback.trim();
        }

        if (keyword && keyword.trim()) {
          params.search = keyword.trim();
        }

        if (filterState.chargerType) params.chargerType = filterState.chargerType;
        if (filterState.connectorType) params.connectorType = filterState.connectorType;
        if (filterState.chargingSpeed) params.chargingSpeed = filterState.chargingSpeed;
        if (filterState.maxPrice !== undefined) params.maxPrice = filterState.maxPrice;
        if (filterState.minPower !== undefined) params.minPower = filterState.minPower;
        if (filterState.amenities?.length > 0) params.amenities = filterState.amenities.join(',');

        const res = await chargerService.getNearbyChargers(params);

        // Check if a newer search request has been issued
        if (currentReqId !== requestIdRef.current) return;

        // Response normalization
        const chargerList = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.chargers)
          ? res.data.chargers
          : Array.isArray(res?.data?.data)
          ? res.data.data
          : [];

        const pag = res?.pagination || res?.data?.pagination || {
          page: 1,
          limit: 12,
          total: chargerList.length,
          pages: 1
        };

        setChargers(chargerList);
        setPagination(pag);

        // Update URL query parameters for shareability
        const newUrlParams = new URLSearchParams();
        if (location?.latitude && location?.longitude) {
          newUrlParams.set('lat', location.latitude);
          newUrlParams.set('lng', location.longitude);
          if (location.label) newUrlParams.set('loc', location.label);
        } else if (cityFallback) {
          newUrlParams.set('city', cityFallback);
        }

        if (keyword) newUrlParams.set('search', keyword);
        if (filterState.radius && filterState.radius !== 10) newUrlParams.set('radius', filterState.radius);
        if (filterState.sort && filterState.sort !== 'nearest') newUrlParams.set('sort', filterState.sort);
        if (filterState.chargerType) newUrlParams.set('chargerType', filterState.chargerType);
        if (filterState.connectorType) newUrlParams.set('connectorType', filterState.connectorType);
        if (filterState.chargingSpeed) newUrlParams.set('chargingSpeed', filterState.chargingSpeed);
        if (filterState.maxPrice) newUrlParams.set('maxPrice', filterState.maxPrice);
        if (filterState.minPower) newUrlParams.set('minPower', filterState.minPower);
        if (filterState.amenities?.length > 0) newUrlParams.set('amenities', filterState.amenities.join(','));

        setSearchParams(newUrlParams, { replace: true });
      } catch (err) {
        if (currentReqId === requestIdRef.current) {
          setError(err.message || 'Unable to load charging stations. Please try again.');
          setChargers([]);
        }
      } finally {
        if (currentReqId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [activeLocation, activeCityFallback, activeKeyword, filters, setSearchParams]
  );

  // Initial mount load
  useEffect(() => {
    executeSearch({
      page: 1,
      location: activeLocation,
      cityFallback: activeCityFallback,
      keyword: activeKeyword,
      filterState: filters
    });
    // Run once on component mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Form submission: resolve entered text query
  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    const locQuery = locationInput.trim();
    const keywordQuery = searchInput.trim();

    setActiveKeyword(keywordQuery);

    if (!locQuery) {
      setActiveLocation(null);
      setActiveCityFallback('');
      setLocationError(null);
      executeSearch({
        page: 1,
        location: null,
        cityFallback: '',
        keyword: keywordQuery
      });
      return;
    }

    // Resolve location via geocoding service
    try {
      setLocationLoading(true);
      setLocationError(null);

      const geoRes = await chargerService.geocodeLocation(locQuery);
      const geoData = geoRes?.data;

      if (geoData?.latitude !== undefined && geoData?.longitude !== undefined) {
        const resolvedLoc = {
          latitude: geoData.latitude,
          longitude: geoData.longitude,
          label: geoData.displayName || locQuery
        };
        setActiveLocation(resolvedLoc);
        setActiveCityFallback('');
        setLocationError(null);

        executeSearch({
          page: 1,
          location: resolvedLoc,
          cityFallback: '',
          keyword: keywordQuery
        });
      } else {
        throw new Error('Coordinates not found');
      }
    } catch {
      // Geocoding failed: fallback to city search
      setActiveLocation(null);
      setActiveCityFallback(locQuery);
      setLocationError(
        `Unable to geocode coordinates for "${locQuery}". Showing chargers matching city "${locQuery}".`
      );

      executeSearch({
        page: 1,
        location: null,
        cityFallback: locQuery,
        keyword: keywordQuery
      });
    } finally {
      setLocationLoading(false);
    }
  };

  // Request Browser Geolocation on Demand
  const handleRequestLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser.');
      return;
    }

    setLocationLoading(true);
    setLocationError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;

        if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
          setLocationLoading(false);
          setLocationError('Received invalid GPS coordinates from browser.');
          return;
        }

        const gpsLoc = {
          latitude: lat,
          longitude: lng,
          label: 'My Current Location'
        };

        setActiveLocation(gpsLoc);
        setLocationInput('My Current Location');
        setActiveCityFallback('');
        setLocationLoading(false);
        setLocationError(null);

        executeSearch({
          page: 1,
          location: gpsLoc,
          cityFallback: '',
          keyword: searchInput.trim()
        });
      },
      (err) => {
        setLocationLoading(false);
        if (err.code === 1) {
          setLocationError('Location permission was denied. You can enter a city or area manually.');
        } else if (err.code === 2) {
          setLocationError('GPS position unavailable. Please search manually by city or landmark.');
        } else if (err.code === 3) {
          setLocationError('Location request timed out. Please retry or enter your city manually.');
        } else {
          setLocationError('Unable to retrieve current location. Please search manually.');
        }
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  // Filter change handler
  const handleFilterChange = (newFilters) => {
    setFilters(newFilters);
    executeSearch({
      page: 1,
      filterState: newFilters
    });
  };

  // Reset all search state
  const handleResetFilters = () => {
    const defaultFilters = {
      radius: 10,
      sort: 'nearest',
      chargerType: undefined,
      connectorType: undefined,
      chargingSpeed: undefined,
      maxPrice: undefined,
      minPower: undefined,
      amenities: []
    };
    setFilters(defaultFilters);
    setSearchInput('');
    setLocationInput('');
    setActiveKeyword('');
    setActiveLocation(null);
    setActiveCityFallback('');
    setLocationError(null);

    executeSearch({
      page: 1,
      location: null,
      cityFallback: '',
      keyword: '',
      filterState: defaultFilters
    });
  };

  // Clear location button
  const handleClearLocation = () => {
    setLocationInput('');
    setActiveLocation(null);
    setActiveCityFallback('');
    setLocationError(null);
    executeSearch({
      page: 1,
      location: null,
      cityFallback: ''
    });
  };

  // Pagination handler
  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > pagination.pages) return;
    executeSearch({ page: newPage });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="discovery-page-container">
      {/* Top Header & Search Section */}
      <div className="discovery-header-card">
        <div className="discovery-hero-titles">
          <div className="discovery-eyebrow">
            <Zap size={14} className="text-emerald-500 fill-emerald-500" />
            <span>Verified EV Charging Network</span>
          </div>
          <h1 className="discovery-page-title">Find an EV Charging Station</h1>
          <p className="discovery-page-subtitle">
            Search nearby chargers by location, connector type, charging speed, and real-time slot availability.
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} className="discovery-search-form">
          <div className="discovery-search-inputs-grid">
            {/* Location Input */}
            <div className="search-field-group">
              <label htmlFor="search-loc-input" className="search-field-label">
                <MapPin size={14} className="text-primary" /> Location / City
              </label>
              <div className="search-input-inner">
                <input
                  id="search-loc-input"
                  type="text"
                  className="search-input-field"
                  placeholder="e.g. Noida, Delhi, Gurugram, or landmark"
                  value={locationInput}
                  onChange={(e) => setLocationInput(e.target.value)}
                  aria-label="Location search input"
                />
                {locationInput && (
                  <button
                    type="button"
                    className="btn-icon-clear"
                    onClick={handleClearLocation}
                    title="Clear location"
                    aria-label="Clear location input"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>

            {/* Keyword / Station Name Input (Optional) */}
            <div className="search-field-group">
              <label htmlFor="search-keyword-input" className="search-field-label">
                <Search size={14} className="text-primary" /> Station Name / Host
              </label>
              <div className="search-input-inner">
                <input
                  id="search-keyword-input"
                  type="text"
                  className="search-input-field"
                  placeholder="e.g. Metro Hub, Tata Power, Residency"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  aria-label="Station name search"
                />
                {searchInput && (
                  <button
                    type="button"
                    className="btn-icon-clear"
                    onClick={() => setSearchInput('')}
                    title="Clear keyword"
                    aria-label="Clear keyword input"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>

            {/* Search Actions */}
            <div className="search-cta-group">
              <button
                type="button"
                className={`btn btn-secondary location-trigger-btn ${activeLocation ? 'location-active' : ''}`}
                onClick={handleRequestLocation}
                disabled={locationLoading}
                title="Locate me using GPS"
              >
                <Compass size={16} className={locationLoading ? 'animate-spin' : ''} />
                <span>{locationLoading ? 'Locating...' : 'My Location'}</span>
              </button>

              <button
                type="submit"
                className="btn btn-primary search-submit-btn"
                disabled={locationLoading}
              >
                {locationLoading ? (
                  <>
                    <RefreshCw size={15} className="animate-spin" />
                    <span>Searching...</span>
                  </>
                ) : (
                  <>
                    <Search size={15} />
                    <span>Find Chargers</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Location Status / Feedback Banner */}
        <div className="location-privacy-banner">
          {locationError ? (
            <div className="location-error-text">
              <AlertCircle size={15} />
              <span>{locationError}</span>
            </div>
          ) : activeLocation ? (
            <div className="location-active-text">
              <Compass size={14} className="text-primary" />
              <span>
                Searching within {filters.radius} km of <strong>{activeLocation.label}</strong>
              </span>
            </div>
          ) : activeCityFallback ? (
            <div className="location-active-text">
              <MapPin size={14} className="text-primary" />
              <span>Showing chargers matching: <strong>{activeCityFallback}</strong></span>
            </div>
          ) : (
            <span className="location-tip-text">
              Showing all verified stations. Use "My Location" or enter a city to see distance and nearby stations.
            </span>
          )}
        </div>
      </div>

      {/* Filter Component */}
      <ChargerFilters
        filters={filters}
        onChange={handleFilterChange}
        onReset={handleResetFilters}
        hasLocation={Boolean(activeLocation)}
      />

      {/* Mobile Map / List Toggle */}
      <div className="mobile-view-toggle-bar">
        <button
          type="button"
          className={`toggle-view-btn ${mobileView === 'list' ? 'active' : ''}`}
          onClick={() => setMobileView('list')}
        >
          <List size={16} />
          <span>Stations List ({pagination.total})</span>
        </button>
        <button
          type="button"
          className={`toggle-view-btn ${mobileView === 'map' ? 'active' : ''}`}
          onClick={() => setMobileView('map')}
        >
          <Map size={16} />
          <span>Interactive Map</span>
        </button>
      </div>

      {/* Main Split Layout: Left Map | Right Cards */}
      <div className="discovery-split-layout">
        {/* Left Column: Interactive Map */}
        <div className={`discovery-map-column ${mobileView === 'map' ? 'mobile-visible' : ''}`}>
          <div className="sticky-map-card">
            <ChargerMap
              chargers={chargers}
              userLocation={activeLocation}
              selectedCharger={selectedCharger}
              onSelectCharger={setSelectedCharger}
              radius={filters.radius}
            />
          </div>
        </div>

        {/* Right Column: Charger Cards List */}
        <div className={`discovery-list-column ${mobileView === 'list' ? 'mobile-visible' : ''}`}>
          {loading ? (
            <div className="discovery-skeletons-stack">
              <ChargerCardSkeleton />
              <ChargerCardSkeleton />
              <ChargerCardSkeleton />
              <ChargerCardSkeleton />
            </div>
          ) : error ? (
            <div className="discovery-error-card">
              <AlertCircle size={32} className="text-rose-500 mb-2" />
              <h3 className="text-base font-bold text-slate-800">Unable to Load Chargers</h3>
              <p className="text-sm text-slate-600 mb-3">{error}</p>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => executeSearch()}
              >
                <RefreshCw size={14} /> Retry Search
              </button>
            </div>
          ) : chargers.length === 0 ? (
            <div className="discovery-empty-card">
              <div className="empty-icon-box">
                <MapPin size={38} className="text-emerald-500" />
              </div>
              <h3 className="empty-title">No Chargers Found</h3>
              <p className="empty-desc">
                {activeLocation
                  ? `No verified active chargers found within ${filters.radius} km of ${activeLocation.label}. Try increasing the search radius or clearing specific connector filters.`
                  : activeCityFallback
                  ? `No active chargers found matching "${activeCityFallback}". Try searching another area or tapping "My Location".`
                  : 'No active chargers match your current filters. Try resetting filters to view all available stations.'}
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm mt-3"
                onClick={handleResetFilters}
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <>
              {/* Results Count Header */}
              <div className="list-results-header">
                <span className="results-count">
                  Found <strong>{pagination.total}</strong> active station
                  {pagination.total !== 1 ? 's' : ''}
                </span>
                {activeLocation && (
                  <span className="search-radius-tag">Within {filters.radius} km</span>
                )}
              </div>

              {/* Cards Stack with Inline Booking Expansion */}
              <div className="discovery-cards-stack">
                {chargers.map((charger) => {
                  const isExpanded = expandedChargerId === charger._id;
                  return (
                    <div
                      key={charger._id}
                      className={`charger-card-inline-group ${isExpanded ? 'is-booking-active' : ''}`}
                    >
                      <ChargerCard
                        charger={charger}
                        isSelected={selectedCharger?._id === charger._id}
                        isBookingExpanded={isExpanded}
                        onSelect={(c) => {
                          setSelectedCharger(c);
                          if (window.innerWidth < 900 && !isExpanded) {
                            setMobileView('map');
                          }
                        }}
                        onBookSlot={(c) => {
                          setExpandedChargerId((prev) => (prev === c._id ? null : c._id));
                          setSelectedCharger(c);
                        }}
                      />

                      {/* Inline Booking Form: Expands directly below this charger card */}
                      {isExpanded && (
                        <div
                          className="inline-booking-card-wrapper animate-slideDown"
                          id={`inline-booking-${charger._id}`}
                        >
                          <BookingModal
                            inline={true}
                            isOpen={true}
                            charger={charger}
                            onClose={() => setExpandedChargerId(null)}
                            onBookingSuccess={() => {
                              // Slot booked! The receipt is rendered inline
                            }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Pagination Controls */}
              {pagination.pages > 1 && (
                <div className="discovery-pagination-bar">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={pagination.page <= 1 || loading}
                    onClick={() => handlePageChange(pagination.page - 1)}
                  >
                    <ChevronLeft size={16} /> Previous
                  </button>

                  <span className="pagination-page-label">
                    Page <strong>{pagination.page}</strong> of <strong>{pagination.pages}</strong>
                  </span>

                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={pagination.page >= pagination.pages || loading}
                    onClick={() => handlePageChange(pagination.page + 1)}
                  >
                    Next <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default DriverChargerDiscoveryPage;
