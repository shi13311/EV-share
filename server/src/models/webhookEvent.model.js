import mongoose from 'mongoose';

const webhookEventSchema = new mongoose.Schema(
  {
    provider: {
      type: String,
      required: true,
      default: 'RAZORPAY',
      trim: true
    },
    eventId: {
      type: String,
      required: [true, 'Webhook event ID is required'],
      trim: true
    },
    eventType: {
      type: String,
      required: [true, 'Webhook event type is required'],
      trim: true
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true
    },
    processed: {
      type: Boolean,
      default: false,
      index: true
    },
    processedAt: {
      type: Date,
      default: null
    },
    error: {
      type: String,
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Compound unique index for strict replay/deduplication protection
webhookEventSchema.index({ provider: 1, eventId: 1 }, { unique: true });

const WebhookEvent = mongoose.model('WebhookEvent', webhookEventSchema);

export default WebhookEvent;
