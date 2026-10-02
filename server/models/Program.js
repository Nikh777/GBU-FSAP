import mongoose from 'mongoose';

const programSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    department: {
      type: String,
      default: 'School of ICT',
      trim: true,
    },
    sheetName: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ['UG', 'PG', 'INTEGRATED'],
      default: 'UG',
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

programSchema.index({ sheetName: 1 });

export const Program = mongoose.model('Program', programSchema);
