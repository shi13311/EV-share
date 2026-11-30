/**
 * Payment Provider Base Interface
 * Defines standard contract for all payment gateway integrations.
 */
export class PaymentProvider {
  /**
   * Provider identifier name
   * @returns {string}
   */
  get name() {
    throw new Error('Property "name" must be implemented by payment provider');
  }

  /**
   * Return client-safe public key identifier
   * @returns {string}
   */
  getKeyId() {
    throw new Error('Method "getKeyId" must be implemented by payment provider');
  }

  /**
   * Create an order with the payment gateway
   * @param {object} params
   * @param {number} params.amountInMinorUnits - e.g. paise for INR (integer)
   * @param {string} params.currency - e.g. 'INR'
   * @param {string} params.receipt - Unique booking or payment reference
   * @param {object} [params.notes] - Custom metadata
   * @returns {Promise<{ id: string, amount: number, currency: string, receipt: string, status: string }>}
   */
  async createOrder(params) {
    throw new Error('Method "createOrder" must be implemented by payment provider');
  }

  /**
   * Verify frontend checkout payment signature
   * @param {object} params
   * @param {string} params.orderId - Provider Order ID
   * @param {string} params.paymentId - Provider Payment ID
   * @param {string} params.signature - HMAC signature returned by client
   * @returns {boolean}
   */
  verifyPaymentSignature(params) {
    throw new Error('Method "verifyPaymentSignature" must be implemented by payment provider');
  }

  /**
   * Verify incoming webhook payload signature
   * @param {object} params
   * @param {Buffer|string} params.rawBody - Exact unparsed request body buffer
   * @param {string} params.signature - Signature header from webhook
   * @param {string} [params.secret] - Webhook secret override
   * @returns {boolean}
   */
  verifyWebhookSignature(params) {
    throw new Error('Method "verifyWebhookSignature" must be implemented by payment provider');
  }

  /**
   * Fetch payment details directly from provider
   * @param {string} providerPaymentId
   * @returns {Promise<object>}
   */
  async fetchPayment(providerPaymentId) {
    throw new Error('Method "fetchPayment" must be implemented by payment provider');
  }

  /**
   * Issue a full or partial refund
   * @param {object} params
   * @param {string} params.providerPaymentId
   * @param {number} [params.amountInMinorUnits] - Optional partial refund in minor units
   * @param {object} [params.notes]
   * @returns {Promise<{ id: string, amount: number, status: string }>}
   */
  async refund(params) {
    throw new Error('Method "refund" must be implemented by payment provider');
  }
}

export default PaymentProvider;
