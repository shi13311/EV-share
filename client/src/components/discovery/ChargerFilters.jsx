import React, { useState } from 'react';
import {
  SlidersHorizontal,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Zap,
  DollarSign,
  Compass,
  X,
  Check,
  Filter
} from 'lucide-react';
import {
  CHARGER_TYPES,
  CONNECTOR_TYPES,
  CHARGING_SPEEDS,
  AMENITIES_LIST
} from '../../utils/constants';

const RADIUS_OPTIONS = [5, 10, 25, 50];

const SORT_OPTIONS = [
  { value: 'nearest', label: 'Nearest First' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'power_desc', label: 'Power: High to Low' }
];

export const ChargerFilters = ({
  filters,
  onChange,
  onReset,
  hasLocation = false
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const handleFieldChange = (field, value) => {
    onChange({ ...filters, [field]: value });
  };

  const handleAmenityToggle = (amenity) => {
    const current = filters.amenities || [];
    const exists = current.includes(amenity);
    const updated = exists
      ? current.filter((a) => a !== amenity)
      : [...current, amenity];
    onChange({ ...filters, amenities: updated });
  };

  const removeFilter = (field) => {
    if (field === 'amenities') {
      onChange({ ...filters, amenities: [] });
    } else {
      onChange({ ...filters, [field]: undefined });
    }
  };

  const activeFilters = [];
  if (filters.connectorType) {
    const label = CONNECTOR_TYPES.find((c) => c.value === filters.connectorType)?.label || filters.connectorType;
    activeFilters.push({ key: 'connectorType', label: `Connector: ${label}` });
  }
  if (filters.chargerType) {
    const label = CHARGER_TYPES.find((t) => t.value === filters.chargerType)?.label || filters.chargerType;
    activeFilters.push({ key: 'chargerType', label: `Type: ${label}` });
  }
  if (filters.chargingSpeed) {
    const label = CHARGING_SPEEDS.find((s) => s.value === filters.chargingSpeed)?.label || filters.chargingSpeed;
    activeFilters.push({ key: 'chargingSpeed', label: `Speed: ${label}` });
  }
  if (filters.maxPrice) {
    activeFilters.push({ key: 'maxPrice', label: `Max ₹${filters.maxPrice}` });
  }
  if (filters.minPower) {
    activeFilters.push({ key: 'minPower', label: `Min ${filters.minPower} kW` });
  }
  if (filters.amenities && filters.amenities.length > 0) {
    activeFilters.push({
      key: 'amenities',
      label: `Amenities (${filters.amenities.length})`
    });
  }

  const activeFilterCount = activeFilters.length;

  return (
    <div className="discovery-filters-container">
      {/* Quick Filters Bar */}
      <div className="filters-quick-bar">
        {/* Radius Selector */}
        <div className="filter-radius-group">
          <span className="filter-label-inline">
            <Compass size={14} className="text-primary" /> Radius:
          </span>
          <div className="radius-pill-group" role="group" aria-label="Search Radius">
            {RADIUS_OPTIONS.map((r) => (
              <button
                type="button"
                key={r}
                className={`radius-pill ${Number(filters.radius) === r ? 'active' : ''}`}
                onClick={() => handleFieldChange('radius', r)}
                aria-pressed={Number(filters.radius) === r}
              >
                {r} km
              </button>
            ))}
          </div>
        </div>

        {/* Sort Selector */}
        <div className="filter-sort-group">
          <label htmlFor="sort-select" className="filter-label-inline">Sort:</label>
          <select
            id="sort-select"
            className="filter-select-sm"
            value={filters.sort || 'nearest'}
            onChange={(e) => handleFieldChange('sort', e.target.value)}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Expand / Collapse More Filters */}
        <div className="filter-actions-group">
          <button
            type="button"
            className={`btn btn-secondary btn-sm toggle-filters-btn ${activeFilterCount > 0 ? 'has-active' : ''}`}
            onClick={() => setIsExpanded(!isExpanded)}
            aria-expanded={isExpanded}
          >
            <SlidersHorizontal size={14} />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="filter-count-badge">{activeFilterCount}</span>
            )}
            {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          {activeFilterCount > 0 && (
            <button
              type="button"
              className="btn btn-outline btn-sm reset-filters-btn"
              onClick={onReset}
              title="Reset all filters"
            >
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Active Filter Chips Row */}
      {activeFilters.length > 0 && (
        <div className="active-filter-chips-row">
          <span className="active-chips-label">Active:</span>
          {activeFilters.map((af) => (
            <span key={af.key} className="active-filter-chip">
              <span>{af.label}</span>
              <button
                type="button"
                onClick={() => removeFilter(af.key)}
                className="chip-remove-btn"
                aria-label={`Remove filter ${af.label}`}
              >
                <X size={12} />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={onReset}
            className="clear-all-text-btn"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Expandable Advanced Filters Drawer */}
      {isExpanded && (
        <div className="filters-advanced-drawer">
          <div className="filters-drawer-grid">
            {/* Connector Standard */}
            <div className="filter-drawer-item">
              <label htmlFor="filter-connector" className="filter-label">Connector Standard</label>
              <select
                id="filter-connector"
                className="form-select filter-select"
                value={filters.connectorType || ''}
                onChange={(e) => handleFieldChange('connectorType', e.target.value || undefined)}
              >
                <option value="">All Connectors</option>
                {CONNECTOR_TYPES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Charger Type */}
            <div className="filter-drawer-item">
              <label htmlFor="filter-type" className="filter-label">Station Type</label>
              <select
                id="filter-type"
                className="form-select filter-select"
                value={filters.chargerType || ''}
                onChange={(e) => handleFieldChange('chargerType', e.target.value || undefined)}
              >
                <option value="">All Station Types</option>
                {CHARGER_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Charging Speed */}
            <div className="filter-drawer-item">
              <label htmlFor="filter-speed" className="filter-label">Charging Speed</label>
              <select
                id="filter-speed"
                className="form-select filter-select"
                value={filters.chargingSpeed || ''}
                onChange={(e) => handleFieldChange('chargingSpeed', e.target.value || undefined)}
              >
                <option value="">All Speed Tiers</option>
                {CHARGING_SPEEDS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Max Price */}
            <div className="filter-drawer-item">
              <label htmlFor="filter-max-price" className="filter-label">Max Price (₹ / unit)</label>
              <div className="relative flex items-center">
                <input
                  id="filter-max-price"
                  type="number"
                  min="1"
                  placeholder="e.g. 25"
                  className="form-input filter-input w-full"
                  value={filters.maxPrice || ''}
                  onChange={(e) =>
                    handleFieldChange('maxPrice', e.target.value ? Number(e.target.value) : undefined)
                  }
                />
              </div>
            </div>

            {/* Min Power Output */}
            <div className="filter-drawer-item">
              <label htmlFor="filter-min-power" className="filter-label">Min Power (kW)</label>
              <div className="relative flex items-center">
                <input
                  id="filter-min-power"
                  type="number"
                  min="1"
                  placeholder="e.g. 11"
                  className="form-input filter-input w-full"
                  value={filters.minPower || ''}
                  onChange={(e) =>
                    handleFieldChange('minPower', e.target.value ? Number(e.target.value) : undefined)
                  }
                />
              </div>
            </div>
          </div>

          {/* Amenities Multi-Select */}
          <div className="filter-amenities-section">
            <span className="filter-label mb-2 block">Amenities on Site</span>
            <div className="filter-amenities-chips">
              {AMENITIES_LIST.map((amenity) => {
                const isSelected = filters.amenities?.includes(amenity);
                return (
                  <button
                    type="button"
                    key={amenity}
                    className={`amenity-chip-btn ${isSelected ? 'active' : ''}`}
                    onClick={() => handleAmenityToggle(amenity)}
                    aria-pressed={isSelected}
                  >
                    <span className="amenity-checkbox-dot">
                      {isSelected && <Check size={10} />}
                    </span>
                    <span>{amenity}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChargerFilters;
