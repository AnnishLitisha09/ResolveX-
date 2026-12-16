import mongoose from 'mongoose';
import {
  ACTIVITY_ACTION_TYPES,
  INCIDENT_STATUS_LIST,
} from '../config/incidentConstants.js';
import { ROLE_LIST } from '../config/roles.js';

const incidentActivitySchema = new mongoose.Schema(
  {
    incidentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Incident',
      required: true,
      index: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    actorRole: {
      type: String,
      enum: ROLE_LIST,
      required: true,
    },
    actionType: {
      type: String,
      enum: ACTIVITY_ACTION_TYPES,
      required: true,
    },
    fromStatus: {
      type: String,
      enum: [...INCIDENT_STATUS_LIST, null],
      default: null,
    },
    toStatus: {
      type: String,
      enum: [...INCIDENT_STATUS_LIST, null],
      default: null,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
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

incidentActivitySchema.index({ incidentId: 1, createdAt: 1 });

export const IncidentActivity = mongoose.model('IncidentActivity', incidentActivitySchema);
