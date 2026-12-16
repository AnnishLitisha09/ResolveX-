import mongoose from 'mongoose';
import {
  ASSIGNMENT_STATUS_LIST,
  ASSIGNMENT_STATUSES,
} from '../config/incidentConstants.js';

const evidenceSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
    originalName: { type: String, trim: true, default: '' },
    mimeType: { type: String, trim: true, default: '' },
    sizeBytes: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

const investigationNoteSchema = new mongoose.Schema(
  {
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true, maxlength: 2000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const assignmentSchema = new mongoose.Schema(
  {
    incidentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Incident',
      required: true,
      index: true,
    },
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: {
        values: ASSIGNMENT_STATUS_LIST,
        message: 'Invalid assignment status',
      },
      default: ASSIGNMENT_STATUSES.ASSIGNED,
      required: true,
      index: true,
    },
    assignedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    investigationNotes: {
      type: [investigationNoteSchema],
      default: [],
    },
    beforeImages: {
      type: [evidenceSchema],
      default: [],
    },
    afterImages: {
      type: [evidenceSchema],
      default: [],
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 1000,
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

assignmentSchema.index({ workerId: 1, status: 1, createdAt: -1 });
assignmentSchema.index({ incidentId: 1, createdAt: -1 });

export const Assignment = mongoose.model('Assignment', assignmentSchema);
