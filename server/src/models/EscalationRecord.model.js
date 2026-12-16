import mongoose from 'mongoose';
import { SLA_EVENT_TYPES } from '../config/incidentConstants.js';

const escalationRecordSchema = new mongoose.Schema(
  {
    incidentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Incident',
      required: true,
      index: true,
    },
    incidentSlaId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'IncidentSla',
      required: true,
    },
    eventType: {
      type: String,
      enum: SLA_EVENT_TYPES,
      required: true,
      index: true,
    },
    thresholdPct: {
      type: Number,
      required: true,
    },
    elapsedPct: {
      type: Number,
      required: true,
    },
    escalationLevel: {
      type: Number,
      required: true,
      default: 0,
    },
    escalatedToLevel: {
      type: String,
      trim: true,
      default: 'DEPARTMENT_ADMIN',
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    triggeredAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Guarantees database-level idempotency so a threshold event cannot be recorded twice
escalationRecordSchema.index(
  { incidentSlaId: 1, eventType: 1, escalationLevel: 1 },
  { unique: true }
);

export const EscalationRecord = mongoose.model('EscalationRecord', escalationRecordSchema);
