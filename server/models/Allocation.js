import mongoose from 'mongoose';

const allocationSchema = new mongoose.Schema(
  {
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
      index: true,
    },
    facultyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    programId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Program',
      required: true,
    },
    semesterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Semester',
      required: true,
    },
    allocationType: {
      type: String,
      enum: ['FACULTY_FCFS', 'ADMIN_MANUAL'],
      required: true,
      default: 'FACULTY_FCFS',
    },
    status: {
      type: String,
      enum: ['CONFIRMED', 'CANCELLED', 'REASSIGNED', 'RELEASED'],
      required: true,
      default: 'CONFIRMED',
      index: true,
    },
    allocatedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    allocatedAtIST: {
      type: String,
      required: true,
    },
    // Tracking reassignment history
    previousFacultyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reassignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reassignedAt: {
      type: Date,
      default: null,
    },
    reassignedAtIST: {
      type: String,
      default: null,
    },
    // Tracking voluntary release / unselect history
    releasedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    releasedAt: {
      type: Date,
      default: null,
    },
    releasedAtIST: {
      type: String,
      default: null,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index to prevent duplicate active allocations for the same faculty and subject
allocationSchema.index(
  { subjectId: 1, facultyId: 1, status: 1 },
  { 
    unique: true, 
    partialFilterExpression: { status: 'CONFIRMED' } 
  }
);

export const Allocation = mongoose.model('Allocation', allocationSchema);
