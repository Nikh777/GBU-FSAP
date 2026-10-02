import mongoose from 'mongoose';

const semesterSchema = new mongoose.Schema(
  {
    programId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Program',
      required: true,
    },
    semesterNumber: {
      type: Number,
      required: true,
    },
    academicYear: {
      type: String,
      default: '2025-26',
      trim: true,
    },
    term: {
      type: String,
      enum: ['ODD', 'EVEN'],
      default: 'ODD',
    },
    batch: {
      type: String,
      trim: true,
      default: '',
    },
    section: {
      type: String,
      trim: true,
      default: 'A',
    },
    studentStrength: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

semesterSchema.index({ programId: 1, semesterNumber: 1, section: 1 });

export const Semester = mongoose.model('Semester', semesterSchema);
