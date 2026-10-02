import mongoose from 'mongoose';

const allocationWindowSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      default: 'Odd Semester 2025-26 Faculty Subject Allocation',
      trim: true,
    },
    academicSession: {
      type: String,
      required: true,
      default: '2025-26',
      trim: true,
    },
    status: {
      type: String,
      enum: ['UPCOMING', 'OPEN', 'CLOSING_SOON', 'CLOSED', 'FINALIZED'],
      default: 'UPCOMING',
      required: true,
    },
    startTime: {
      type: Date,
      required: true,
    },
    endTime: {
      type: Date,
      required: true,
    },
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
    },
    autoClose: {
      type: Boolean,
      default: true,
    },
    finalizedAt: {
      type: Date,
      default: null,
    },
    finalizedAtIST: {
      type: String,
      default: null,
    },
    finalizedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    summarySnapshot: {
      totalSubjects: { type: Number, default: 0 },
      allocatedSubjects: { type: Number, default: 0 },
      unallocatedSubjects: { type: Number, default: 0 },
      fcfsAllocations: { type: Number, default: 0 },
      manualAllocations: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
  }
);

allocationWindowSchema.index({ status: 1 });

export const AllocationWindow = mongoose.model('AllocationWindow', allocationWindowSchema);
