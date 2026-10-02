import mongoose from 'mongoose';

const systemSettingsSchema = new mongoose.Schema(
  {
    institutionName: {
      type: String,
      default: 'Gautam Buddha University (GBU)',
    },
    shortName: {
      type: String,
      default: 'GBU-FSAP',
    },
    school: {
      type: String,
      default: 'School of Information and Communication Technology (ICT)',
    },
    maxAllocationsPerFaculty: {
      type: Number,
      default: 4,
    },
    allowFacultyRelease: {
      type: Boolean,
      default: false, // Per specification: Only Super Admin can release or reassign
    },
    liveActivityLimit: {
      type: Number,
      default: 20,
    },
    maintenanceMode: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

export const SystemSettings = mongoose.model('SystemSettings', systemSettingsSchema);
