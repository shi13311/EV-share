/**
 * Shared pricing calculation and formatting utilities.
 * Mirrors the backend calculation in server/src/services/pricing.service.js
 */

export const calculateEstimatedPricing = (pricing, durationMinutes = 60, options = {}) => {
  if (!pricing || typeof pricing.amount !== 'number') {
    return {
      tariffRate: '0.00',
      tariffLabel: 'Energy tariff',
      tariffUnit: '/kWh',
      tariffDisplay: 'Energy tariff: ₹0.00/kWh',
      estimatedKwh: 0,
      hours: 1,
      subtotal: '0.00',
      platformFee: null,
      tax: null,
      totalAmount: '0.00',
      pricingType: 'PER_KWH',
      disclaimer: 'Final cost may vary based on actual energy consumed.'
    };
  }

  const duration = Number(durationMinutes) || 60;
  const hours = duration / 60;
  const rate = Number(pricing.amount) || 0;
  const powerOutput = options.powerOutput && Number(options.powerOutput) > 0 ? Number(options.powerOutput) : 7.4;
  const pricingType = pricing.type || 'PER_HOUR';

  let subtotal = 0;
  let estimatedKwh = 0;
  let tariffLabel = 'Energy tariff';
  let tariffUnit = '/kWh';
  let disclaimer = 'Final cost may vary based on actual energy consumed.';

  switch (pricingType) {
    case 'PER_KWH': {
      tariffLabel = 'Energy tariff';
      tariffUnit = '/kWh';
      // Energy = kW * hours (e.g. 7.4 kW * 1h = 7.4 kWh)
      estimatedKwh = Math.round(powerOutput * hours * 10) / 10;
      subtotal = Math.round(rate * (powerOutput * hours) * 100) / 100;
      disclaimer = 'Final cost may vary based on actual energy consumed.';
      break;
    }
    case 'PER_HOUR': {
      tariffLabel = 'Hourly tariff';
      tariffUnit = '/hr';
      subtotal = Math.round(rate * hours * 100) / 100;
      disclaimer = 'Final cost may vary based on actual session duration.';
      break;
    }
    case 'FIXED': {
      tariffLabel = 'Session tariff';
      tariffUnit = ' flat';
      subtotal = Math.round(rate * 100) / 100;
      disclaimer = 'Flat fee per charging session.';
      break;
    }
    default: {
      subtotal = Math.round(rate * hours * 100) / 100;
      break;
    }
  }

  const platformFeePercent = options.platformFeePercent !== undefined ? Number(options.platformFeePercent) : 0;
  const taxPercent = options.taxPercent !== undefined ? Number(options.taxPercent) : 0;

  const platformFee = platformFeePercent > 0 ? Math.round(subtotal * (platformFeePercent / 100) * 100) / 100 : 0;
  const taxableBase = subtotal + platformFee;
  const tax = taxPercent > 0 ? Math.round(taxableBase * (taxPercent / 100) * 100) / 100 : 0;
  const totalAmount = Math.round((subtotal + platformFee + tax) * 100) / 100;

  const tariffRateFormatted = rate.toFixed(2);
  const tariffDisplay = `${tariffLabel}: ₹${tariffRateFormatted}${tariffUnit}`;

  return {
    tariffRate: tariffRateFormatted,
    tariffLabel,
    tariffUnit,
    tariffDisplay,
    estimatedKwh,
    powerOutput,
    hours,
    durationMinutes: duration,
    subtotal: subtotal.toFixed(2),
    platformFee: platformFee > 0 ? platformFee.toFixed(2) : null,
    tax: tax > 0 ? tax.toFixed(2) : null,
    totalAmount: totalAmount.toFixed(2),
    pricingType,
    disclaimer
  };
};

export const formatTariffString = (pricing) => {
  if (!pricing) return 'Energy tariff: ₹0.00/kWh';
  const rate = Number(pricing.amount || 0).toFixed(2);
  if (pricing.type === 'PER_KWH') {
    return `Energy tariff: ₹${rate}/kWh`;
  } else if (pricing.type === 'PER_HOUR') {
    return `Hourly tariff: ₹${rate}/hr`;
  } else if (pricing.type === 'FIXED') {
    return `Session tariff: ₹${rate} flat`;
  }
  return `Energy tariff: ₹${rate}/kWh`;
};
