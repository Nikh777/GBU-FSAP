import mongoose from 'mongoose';

const ticketReplySchema = new mongoose.Schema(
  {
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    senderRole: {
      type: String,
      enum: ['FACULTY', 'SUPER ADMIN'],
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    createdAtIST: {
      type: String,
      required: true,
    },
  },
  { _id: true }
);

const supportTicketSchema = new mongoose.Schema(
  {
    ticketNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    facultyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    category: {
      type: String,
      enum: ['ALLOCATION_ISSUE', 'TECHNICAL_GLITCH', 'SUBJECT_DISCREPANCY', 'ACCOUNT_ACCESS', 'OTHER'],
      default: 'ALLOCATION_ISSUE',
      required: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    priority: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      default: 'MEDIUM',
      required: true,
    },
    status: {
      type: String,
      enum: ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'],
      default: 'OPEN',
      required: true,
      index: true,
    },
    screenshotUrl: {
      type: String,
      default: null,
    },
    replies: [ticketReplySchema],
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolvedAtIST: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

supportTicketSchema.index({ facultyId: 1, status: 1 });
supportTicketSchema.index({ createdAt: -1 });

export const SupportTicket = mongoose.model('SupportTicket', supportTicketSchema);
