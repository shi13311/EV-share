import { config } from '../config/env.js';

/**
 * Pricing Calculation Service
 *
 * Computes pricing snapshots for charging slot reservations and
 * calculates final payable amounts including server-side platform fees and taxes.
 */

/**
 * Convert standard amount (e.g. INR Rupees) to minor units (e.g. Paise)
 * @param {number} amount
 * @param {string} [currency='INR']
 * @returns {number}
 */
export const toMinorUnits = (amount, currency = 'INR') => {
  const num = Number(amount);
  if (isNaN(num)) return 0;
  return Math.round(num * 100);
};

/**
 * Convert minor units (e.g. Paise) to standard amount (e.g. INR Rupees)
 * @param {number} minorUnits
 * @param {string} [currency='INR']
 * @returns {number}
 */
export const fromMinorUnits = (minorUnits, currency = 'INR') => {
  const num = Number(minorUnits);
  if (isNaN(num)) return 0;
  return Math.round(num) / 100;
};

/**
 * Calculate booking price based on charger pricing and reservation duration
 *
 * @param {object} pricing - Charger pricing configuration: { type, amount, currency }
 * @param {number} durationMinutes - Reservation duration in minutes
 * @param {object} [options] - Additional parameters (e.g. powerOutput in kW)
 * @returns {object} Pricing summary: { pricingType, amount, currency, subtotal, fees, platformFee, tax, totalAmount }
 */
export const calculateBookingPrice = (pricing, durationMinutes, options = {}) => {
  if (!pricing || typeof pricing.amount !== 'number') {
    throw new Error('Valid charger pricing configuration with numeric amount is required');
  }

  const duration = Number(durationMinutes);
  if (isNaN(duration) || duration <= 0) {
    throw new Error('Duration must be a positive number of minutes');
  }

  const hours = duration / 60;
  let subtotal = 0;

  switch (pricing.type) {
    case 'PER_HOUR': {
      subtotal = Math.round(pricing.amount * hours * 100) / 100;
      break;
    }
    case 'FIXED': {
      subtotal = Math.round(pricing.amount * 100) / 100;
      break;
    }
    case 'PER_KWH': {
      // Estimated energy delivered = powerOutput (kW) * duration (hours)
      const powerOutput = options.powerOutput && options.powerOutput > 0 ? options.powerOutput : 7.4;
      const estimatedKwh = powerOutput * hours;
      subtotal = Math.round(pricing.amount * estimatedKwh * 100) / 100;
      break;
    }
    default: {
      // Standard per-hour calculation fallback
      subtotal = Math.round(pricing.amount * hours * 100) / 100;
      break;
    }
  }

  const platformFeePercent = options.platformFeePercent !== undefined
    ? Number(options.platformFeePercent)
    : (config.platformFeePercent || 0);

  const taxPercent = options.taxPercent !== undefined
    ? Number(options.taxPercent)
    : (config.taxPercent || 0);

  const platformFee = platformFeePercent > 0
    ? Math.round(subtotal * (platformFeePercent / 100) * 100) / 100
    : 0;

  const taxableBase = subtotal + platformFee;
  const tax = taxPercent > 0
    ? Math.round(taxableBase * (taxPercent / 100) * 100) / 100
    : 0;

  const fees = platformFee;
  const totalAmount = Math.round((subtotal + platformFee + tax) * 100) / 100;

  return {
    pricingType: pricing.type || 'PER_HOUR',
    amount: pricing.amount,
    currency: pricing.currency || 'INR',
    subtotal,
    fees,
    platformFee,
    tax,
    totalAmount
  };
};

/**
 * Calculate final payable amount for a booking including fees and taxes
 *
 * @param {object} pricingOrSnapshot - Charger pricing or Booking pricing snapshot
 * @param {number} [durationMinutes] - Duration in minutes if calculating from charger pricing
 * @param {object} [options] - Optional overrides for fee/tax percentages
 * @returns {object} { subtotal, platformFee, tax, total, currency, amountInMinorUnits }
 */
export const calculateFinalAmount = (pricingOrSnapshot, durationMinutes, options = {}) => {
  let subtotal = 0;
  let currency = 'INR';

  if (pricingOrSnapshot && typeof pricingOrSnapshot.subtotal === 'number') {
    subtotal = pricingOrSnapshot.subtotal;
    currency = pricingOrSnapshot.currency || 'INR';
  } else if (pricingOrSnapshot && typeof pricingOrSnapshot.amount === 'number') {
    const base = calculateBookingPrice(pricingOrSnapshot, durationMinutes, options);
    subtotal = base.subtotal;
    currency = base.currency;
  } else {
    throw new Error('Valid pricing configuration is required to calculate final amount');
  }

  const platformFeePercent = options.platformFeePercent !== undefined
    ? Number(options.platformFeePercent)
    : (config.platformFeePercent || 0);

  const taxPercent = options.taxPercent !== undefined
    ? Number(options.taxPercent)
    : (config.taxPercent || 0);

  const platformFee = platformFeePercent > 0
    ? Math.round(subtotal * (platformFeePercent / 100) * 100) / 100
    : 0;

  const taxableBase = subtotal + platformFee;
  const tax = taxPercent > 0
    ? Math.round(taxableBase * (taxPercent / 100) * 100) / 100
    : 0;

  const total = Math.round((subtotal + platformFee + tax) * 100) / 100;
  const amountInMinorUnits = toMinorUnits(total, currency);

  return {
    subtotal,
    platformFee,
    tax,
    total,
    currency,
    amountInMinorUnits
  };
};

export default {
  calculateBookingPrice,
  calculateFinalAmount,
  toMinorUnits,
  fromMinorUnits
};
