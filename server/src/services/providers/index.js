import { RazorpayProvider } from './razorpay.provider.js';

let defaultProviderInstance = null;

export const getPaymentProvider = (providerName = 'RAZORPAY') => {
  const currentKey = (process.env.RAZORPAY_KEY_ID || '').trim();
  const currentSecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();

  switch (providerName.toUpperCase()) {
    case 'RAZORPAY':
    default:
      if (
        !defaultProviderInstance ||
        defaultProviderInstance.keyId !== currentKey ||
        defaultProviderInstance.keySecret !== currentSecret
      ) {
        defaultProviderInstance = new RazorpayProvider();
      }
      return defaultProviderInstance;
  }
};

export const defaultPaymentProvider = getPaymentProvider('RAZORPAY');

export { RazorpayProvider };
export default getPaymentProvider;
