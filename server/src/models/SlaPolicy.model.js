import mongoose from 'mongoose';
import {
  PRIORITY_LEVEL_LIST,
  SLA_DEFAULT_THRESHOLDS,
} from '../config/incidentConstants.js';

const slaPolicySchema = new mongoose.Schema(
  {
    priorityLevel: {
      type: String,
      enum: PRIORITY_LEVEL_LIST,
      required: true,
      unique: true,
    },
    responseHours: {
      type: Number,
      required: true,
      min: 0.25,
    },
    resolutionHours: {
      type: Number,
      required: true,
      min: 0.5,
    },
    warningThresholdPct: {
      type: Number,
      default: SLA_DEFAULT_THRESHOLDS.warningPct,
      min: 1,
      max: 99,
    },
    overdueThresholdPct: {
      type: Number,
      default: SLA_DEFAULT_THRESHOLDS.overduePct,
      min: 50,
      max: 200,
    },
    escalationThresholdPct: {
      type: Number,
      default: SLA_DEFAULT_THRESHOLDS.escalationPct,
      min: 100,
      max: 500,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    description: {
      type: String,
      trim: true,
      default: 'Demonstration SLA policy (not a municipal standard).',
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

export const SlaPolicy = mongoose.model('SlaPolicy', slaPolicySchema);
