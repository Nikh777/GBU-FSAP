import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    facultyId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['FACULTY', 'SUPER ADMIN'],
      default: 'FACULTY',
      required: true,
    },
    department: {
      type: String,
      default: 'School of Information and Communication Technology (ICT)',
      trim: true,
    },
    designation: {
      type: String,
      default: 'Assistant Professor',
      trim: true,
    },
    phoneNumber: {
      type: String,
      trim: true,
      default: '',
    },
    accountStatus: {
      type: String,
      enum: ['PENDING_VERIFICATION', 'ACTIVE', 'DISABLED', 'DEACTIVATED'],
      default: 'ACTIVE',
      index: true,
    },
    // 6-character Email Verification Code fields
    verificationCodeHash: {
      type: String,
      default: null,
    },
    verificationExpiresAt: {
      type: Date,
      default: null,
    },
    verificationAttempts: {
      type: Number,
      default: 0,
    },
    lastVerificationCodeSentAt: {
      type: Date,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ role: 1 });

export const User = mongoose.model('User', userSchema);
