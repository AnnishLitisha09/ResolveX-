import mongoose from 'mongoose';
import { INCIDENT_CATEGORIES } from '../config/incidentConstants.js';

const reportImageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
    originalName: { type: String, trim: true, default: '' },
    mimeType: { type: String, trim: true, default: '' },
    sizeBytes: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

const reportLocationSchema = new mongoose.Schema(
  {
    address: { type: String, required: true, trim: true },
    latitude: { type: Number, required: true, min: -90, max: 90 },
    longitude: { type: Number, required: true, min: -180, max: 180 },
  },
  { _id: false }
);

/**
 * Preserves each individual citizen submission independently from the
 * consolidated Incident so multiple citizen reports can reference one incident.
 */
const reportSchema = new mongoose.Schema(
  {
    incidentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Incident',
      required: true,
      index: true,
    },
    citizenId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: [3, 'Report title must be at least 3 characters'],
      maxlength: 150,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: [10, 'Report description must be at least 10 characters'],
      maxlength: 3000,
    },
    category: {
      type: String,
      enum: INCIDENT_CATEGORIES,
      required: true,
    },
    location: {
      type: reportLocationSchema,
      required: true,
    },
    images: {
      type: [reportImageSchema],
      default: [],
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

reportSchema.index({ incidentId: 1, createdAt: 1 });
reportSchema.index({ citizenId: 1, createdAt: -1 });

export const Report = mongoose.model('Report', reportSchema);
