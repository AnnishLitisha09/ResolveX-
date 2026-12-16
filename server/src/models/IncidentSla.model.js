import mongoose from 'mongoose';
import {
  PRIORITY_LEVEL_LIST,
  SLA_TRACKING_STATUSES,
} from '../config/incidentConstants.js';

const incidentSlaSchema = new mongoose.Schema(
  {
    incidentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Incident',
      required: true,
      unique: true,
      index: true,
    },
    priorityLevel: {
      type: String,
      enum: PRIORITY_LEVEL_LIST,
      required: true,
    },
    responseDeadline: {
      type: Date,
      required: true,
    },
    resolutionDeadline: {
      type: Date,
      required: true,
      index: true,
    },
    policyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SlaPolicy',
      default: null,
    },
    status: {
      type: String,
      enum: SLA_TRACKING_STATUSES,
      default: 'ON_TRACK',
      index: true,
    },
    escalationLevel: {
      type: Number,
      min: 0,
      default: 0,
    },
    lastCheckedAt: {
      type: Date,
      default: null,
    },
    warningSentAt: {
      type: Date,
      default: null,
    },
    overdueMarkedAt: {
      type: Date,
      default: null,
    },
    escalatedAt: {
      type: Date,
      default: null,
    },
    respondedAt: {
      type: Date,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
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

incidentSlaSchema.index({ status: 1, resolutionDeadline: 1 });

export const IncidentSla = mongoose.model('IncidentSla', incidentSlaSchema);
