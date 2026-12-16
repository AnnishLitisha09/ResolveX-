import mongoose from 'mongoose';
import {
  IMPACT_LEVEL_LIST,
  INCIDENT_CATEGORIES,
  INCIDENT_STATUS_LIST,
  INCIDENT_STATUSES,
  PRIORITY_LEVEL_LIST,
  PRIORITY_LEVELS,
  RISK_LEVEL_LIST,
} from '../config/incidentConstants.js';

const imageEvidenceSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
    originalName: { type: String, trim: true, default: '' },
    mimeType: { type: String, trim: true, default: '' },
    sizeBytes: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

const locationSchema = new mongoose.Schema(
  {
    address: {
      type: String,
      required: [true, 'Location address is required'],
      trim: true,
      minlength: [3, 'Address must be at least 3 characters'],
      maxlength: [300, 'Address cannot exceed 300 characters'],
    },
    latitude: {
      type: Number,
      required: [true, 'Latitude is required'],
      min: [-90, 'Latitude must be between -90 and 90'],
      max: [90, 'Latitude must be between -90 and 90'],
    },
    longitude: {
      type: Number,
      required: [true, 'Longitude is required'],
      min: [-180, 'Longitude must be between -180 and 180'],
      max: [180, 'Longitude must be between -180 and 180'],
    },
  },
  { _id: false }
);

const incidentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Incident title is required'],
      trim: true,
      minlength: [5, 'Title must be at least 5 characters'],
      maxlength: [150, 'Title cannot exceed 150 characters'],
    },
    description: {
      type: String,
      required: [true, 'Incident description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [3000, 'Description cannot exceed 3000 characters'],
    },
    category: {
      type: String,
      enum: {
        values: INCIDENT_CATEGORIES,
        message: 'Invalid incident category',
      },
      required: [true, 'Category is required'],
      index: true,
    },
    location: {
      type: locationSchema,
      required: true,
    },
    images: {
      type: [imageEvidenceSchema],
      default: [],
    },
    citizenId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
      index: true,
    },
    priorityScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: 50,
    },
    priorityLevel: {
      type: String,
      enum: {
        values: PRIORITY_LEVEL_LIST,
        message: 'Invalid priority level',
      },
      required: true,
      default: PRIORITY_LEVELS.MEDIUM,
      index: true,
    },
    impactLevel: {
      type: String,
      enum: IMPACT_LEVEL_LIST,
      default: 'MODERATE',
    },
    affectedPopulation: {
      type: Number,
      min: [0, 'Affected population cannot be negative'],
      max: [10000000, 'Affected population estimate exceeds supported bounds'],
      default: 10,
    },
    reportedRisk: {
      type: String,
      enum: RISK_LEVEL_LIST,
      default: 'MODERATE',
    },
    priorityBreakdown: {
      score: { type: Number, min: 0, max: 100, default: 50 },
      factors: {
        severity: { type: Number, min: 0, max: 100, default: 50 },
        affectedPopulation: { type: Number, min: 0, max: 100, default: 20 },
        urgency: { type: Number, min: 0, max: 100, default: 50 },
        age: { type: Number, min: 0, max: 100, default: 0 },
        communitySupport: { type: Number, min: 0, max: 100, default: 20 },
      },
      explanation: { type: String, default: '' },
      calculatedAt: { type: Date, default: Date.now },
    },
    dismissedDuplicates: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Incident' }],
      default: [],
    },
    status: {
      type: String,
      enum: {
        values: INCIDENT_STATUS_LIST,
        message: 'Invalid incident status',
      },
      required: true,
      default: INCIDENT_STATUSES.SUBMITTED,
      index: true,
    },
    reportCount: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    slaDeadline: {
      type: Date,
      required: true,
      index: true,
    },
    isOverdue: {
      type: Boolean,
      default: false,
      index: true,
    },
    escalationLevel: {
      type: Number,
      min: 0,
      default: 0,
      index: true,
    },
    assignedWorkerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    resolutionNote: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    resolutionImages: {
      type: [imageEvidenceSchema],
      default: [],
    },
    resolvedAt: {
      type: Date,
      default: null,
      validate: {
        validator(value) {
          if (!value || !this.createdAt) return true;
          return new Date(value).getTime() >= new Date(this.createdAt).getTime();
        },
        message: 'resolvedAt cannot be earlier than incident createdAt',
      },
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

incidentSchema.index({ status: 1, category: 1, priorityLevel: 1, createdAt: -1 });
incidentSchema.index({ citizenId: 1, createdAt: -1 });
incidentSchema.index({ 'location.latitude': 1, 'location.longitude': 1 });
incidentSchema.index({ title: 'text', description: 'text', 'location.address': 'text' });

incidentSchema.pre('validate', function deduplicateDismissals(next) {
  if (Array.isArray(this.dismissedDuplicates) && this.dismissedDuplicates.length > 1) {
    const seen = new Set();
    this.dismissedDuplicates = this.dismissedDuplicates.filter((id) => {
      const key = id?.toString();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  next();
});

export const Incident = mongoose.model('Incident', incidentSchema);
