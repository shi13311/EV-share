/**
 * Application Constants
 */
export const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');

export const APP_NAME = 'EV-Share';
export const APP_TAGLINE = 'Peer-to-Peer EV Charging Platform';

// User roles
export const USER_ROLES = {
  DRIVER: 'driver',
  HOST: 'host',
  ADMIN: 'admin'
};

// Charger listing options (Module 4)
export const CHARGER_TYPES = [
  { value: 'HOME_AC', label: 'Home AC (Standard domestic socket / wall mount)' },
  { value: 'WALLBOX', label: 'Dedicated Wallbox (Fast AC home charger)' },
  { value: 'PORTABLE', label: 'Portable EV Charger' },
  { value: 'DC_FAST', label: 'DC Fast Charger (High speed commercial/public)' },
  { value: 'OTHER', label: 'Other Charger' }
];

export const CONNECTOR_TYPES = [
  { value: 'TYPE_2', label: 'Type 2 (IEC 62196 - European / Indian standard AC)' },
  { value: 'CCS2', label: 'CCS2 (Combined Charging System - Fast DC)' },
  { value: 'CHADEMO', label: 'CHAdeMO (Japanese standard DC)' },
  { value: 'GB_T', label: 'GB/T (Chinese standard)' },
  { value: 'OTHER', label: 'Other Connector' }
];

export const CHARGING_SPEEDS = [
  { value: 'SLOW', label: 'Slow (Up to 3.3 kW)' },
  { value: 'NORMAL', label: 'Normal (3.3 kW - 7.4 kW)' },
  { value: 'FAST', label: 'Fast (7.4 kW - 22 kW)' },
  { value: 'RAPID', label: 'Rapid (50 kW+)' }
];

export const PRICING_TYPES = [
  { value: 'PER_KWH', label: 'Per kWh (Pay per unit consumed)' },
  { value: 'PER_HOUR', label: 'Per Hour (Time-based fee)' },
  { value: 'FIXED', label: 'Fixed Session (Flat rate per charge)' },
  { value: 'CUSTOM', label: 'Custom' }
];

export const AMENITIES_LIST = [
  'Parking',
  'Covered Parking',
  'WiFi',
  'CCTV',
  'Restroom',
  'Waiting Area',
  'Food',
  'Security'
];
