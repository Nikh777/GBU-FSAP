import mongoose from 'mongoose';

const allocatedFacultySchema = new mongoose.Schema(
  {
    facultyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    facultyName: {
      type: String,
      required: true,
    },
    facultyEmail: {
      type: String,
      default: '',
    },
    facultyPhone: {
      type: String,
      default: '',
    },
    allocationType: {
      type: String,
      enum: ['FACULTY_FCFS', 'ADMIN_MANUAL'],
      required: true,
    },
    allocatedAt: {
      type: Date,
      required: true,
    },
    allocatedAtIST: {
      type: String,
      required: true,
    },
  },
  { _id: false }
);

const subjectSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      trim: true,
      default: '', // May be blank for general elective placeholder rows
    },
    name: {
      type: String,
      required: true,
      trim: true,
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
    credits: {
      type: Number,
      required: true,
      default: 3,
    },
    type: {
      type: String,
      enum: ['CORE', 'ELECTIVE', 'LAB', 'PROJECT', 'GP', 'OTHER'],
      default: 'CORE',
    },
    electiveBasket: {
      type: String,
      trim: true,
      default: null,
    },
    capacity: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },
    status: {
      type: String,
      enum: ['AVAILABLE', 'ALLOCATED', 'LOCKED'],
      default: 'AVAILABLE',
    },
    // Derived fast-read representation of authoritative allocations
    allocatedFaculty: [allocatedFacultySchema],
    
    // Optional eligibility restrictions
    eligibleFacultyIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    eligibleDepartments: [
      {
        type: String,
        trim: true,
      },
    ],
    
    // Excel Mapping coordinates for preserving subject_allocation.xlsx template
    sheetName: {
      type: String,
      required: true,
      trim: true,
    },
    rowIdx: {
      type: Number,
      required: true,
    },
    active: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

subjectSchema.index({ programId: 1, semesterId: 1 });
subjectSchema.index({ code: 1 });
subjectSchema.index({ status: 1 });
subjectSchema.index({ sheetName: 1, rowIdx: 1 }, { unique: true });

export const Subject = mongoose.model('Subject', subjectSchema);
