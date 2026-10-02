import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null, // null indicates global broadcast to all faculty
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: [
        'WINDOW_OPENED',
        'WINDOW_CLOSING',
        'WINDOW_CLOSED',
        'ALLOCATION_SUCCESS',
        'SUBJECT_CONFLICT',
        'MANUAL_ALLOCATION',
        'REASSIGNMENT',
        'TICKET_REPLY',
        'FINAL_ALLOCATION_PUBLISHED',
        'SYSTEM'
      ],
      default: 'SYSTEM',
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    link: {
      type: String,
      default: '',
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    createdAtIST: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ recipientId: 1, isRead: 1 });

export const Notification = mongoose.model('Notification', notificationSchema);
