import mongoose from 'mongoose';
import { ROLE_LIST, ROLES } from '../config/roles.js';

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters'],
      maxlength: [100, 'Full name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: ROLE_LIST,
        message: 'Role must be one of CITIZEN, DEPARTMENT_ADMIN, or FIELD_WORKER',
      },
      default: ROLES.CITIZEN,
      required: true,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator(value) {
          if (!value) return true;
          return /^\+?[0-9\s\-()]{7,20}$/.test(value);
        },
        message: 'Phone number must contain 7 to 20 valid digits/formatting characters',
      },
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
      index: true,
    },
    skills: {
      type: [String],
      default: [],
      validate: {
        validator(arr) {
          return Array.isArray(arr) && arr.length <= 10;
        },
        message: 'A worker can have at most 10 skills',
      },
    },
    baseLocation: {
      address: { type: String, trim: true, default: '' },
      latitude: { type: Number, min: -90, max: 90, default: null },
      longitude: { type: Number, min: -180, max: 180, default: null },
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index({ role: 1, isActive: 1, isAvailable: 1 });
userSchema.index({ departmentId: 1, role: 1 });

userSchema.pre('validate', function deduplicateSkills(next) {
  if (Array.isArray(this.skills) && this.skills.length > 0) {
    const seen = new Set();
    const cleaned = [];
    for (const raw of this.skills) {
      if (typeof raw !== 'string') continue;
      const trimmed = raw.trim();
      const key = trimmed.toLowerCase();
      if (trimmed && !seen.has(key)) {
        seen.add(key);
        cleaned.push(trimmed);
      }
    }
    this.skills = cleaned;
  }
  next();
});

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return this.toJSON();
};

export const User = mongoose.model('User', userSchema);
