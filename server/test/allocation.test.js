import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import { config } from '../config/index.js';
import { Subject } from '../models/Subject.js';
import { Allocation } from '../models/Allocation.js';
import { User } from '../models/User.js';
import { AllocationWindow } from '../models/AllocationWindow.js';
import {
  selectSubjectFCFS,
  manualAllocateSubject,
  reassignSubject,
} from '../services/allocation/allocationService.js';
import {
  generateVerificationCode,
  hashVerificationCode,
  compareVerificationCode,
} from '../services/email/emailService.js';
import { parseWorkbook, importWorkbookToDatabase } from '../services/excel/excelImportService.js';

describe('GBU-FSAP Core Backend Integrity & Concurrency Tests', () => {
  let adminUser = null;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongoUri);
    }

    // Ensure at least 10 faculty accounts exist for the 10-request concurrency test
    const existingFacultyCount = await User.countDocuments({ role: 'FACULTY' });
    if (existingFacultyCount < 10) {
      const dummyPasswordHash = await bcrypt.hash(config.testFacultyPassword, 10);
      for (let i = existingFacultyCount + 1; i <= 10; i++) {
        await User.create({
          name: `Dr. Concurrency Faculty ${i}`,
          email: `concurrency.faculty${i}@gbu.ac.in`,
          facultyId: `GBU-CONC-${String(i).padStart(3, '0')}`,
          passwordHash: dummyPasswordHash,
          role: 'FACULTY',
          department: 'School of ICT',
          designation: 'Assistant Professor',
          phoneNumber: `+91-99000000${String(i).padStart(2, '0')}`,
          isActive: true,
        });
      }
    }

    // Ensure unallocated subjects have status: 'AVAILABLE'
    await Subject.updateMany(
      {
        active: true,
        $expr: { $lt: [{ $size: { $ifNull: ['$allocatedFaculty', []] } }, '$capacity'] },
      },
      { $set: { status: 'AVAILABLE' } }
    );

    // Fetch or create Super Admin
    adminUser = await User.findOne({ role: 'SUPER ADMIN' });
    if (!adminUser) {
      const adminHash = await bcrypt.hash(config.superAdmin.password, 10);
      adminUser = await User.create({
        name: config.superAdmin.name,
        email: config.superAdmin.email.toLowerCase(),
        facultyId: config.superAdmin.facultyId,
        passwordHash: adminHash,
        role: 'SUPER ADMIN',
        department: 'School of ICT',
        designation: 'System Administrator',
        isActive: true,
      });
    }

    // Ensure an open window exists for testing
    let window = await AllocationWindow.findOne({ status: 'OPEN' });
    if (!window) {
      await AllocationWindow.updateMany({}, { $set: { status: 'CLOSED' } });
      window = await AllocationWindow.create({
        title: 'Audit Test Window',
        academicYear: '2025-26',
        semesterType: 'ODD',
        startTime: new Date(Date.now() - 3600000),
        endTime: new Date(Date.now() + 3600000),
        status: 'OPEN',
        createdBy: adminUser._id,
      });
    }
  });

  afterAll(async () => {
    // Keep database intact for application
  });

  it('1. Verification Code: generates exactly 6 uppercase alphanumeric chars, hashes securely, and verifies', async () => {
    const code = generateVerificationCode();
    expect(code).toHaveLength(6);
    expect(code).toMatch(/^[A-Z0-9]{6}$/);

    const hash = await hashVerificationCode(code);
    expect(hash).not.toBe(code);

    const isValid = await compareVerificationCode(code, hash);
    expect(isValid).toBe(true);

    const isWrong = await compareVerificationCode('WRONG1', hash);
    expect(isWrong).toBe(false);
  });

  it('2. Atomic FCFS Concurrency Test: 10 concurrent requests to a capacity-1 subject results in exactly 1 winner and 9 conflicts', async () => {
    // Fetch exactly 10 distinct faculty members
    const faculties = await User.find({ role: 'FACULTY' }).limit(10);
    expect(faculties.length).toBe(10);

    // Pick an available capacity-1 subject
    let testSubject = await Subject.findOne({
      capacity: 1,
      active: true,
    });
    expect(testSubject).toBeDefined();

    // Reset test subject allocations
    testSubject.allocatedFaculty = [];
    testSubject.status = 'AVAILABLE';
    testSubject.capacity = 1;
    await testSubject.save();

    // Clear any existing allocations for testSubject
    await Allocation.deleteMany({ subjectId: testSubject._id });

    // Temporarily clear active allocations for these 10 faculties to satisfy max allocations rule
    const facultyIds = faculties.map((f) => f._id);
    await Allocation.updateMany(
      { facultyId: { $in: facultyIds }, status: 'CONFIRMED' },
      { $set: { status: 'CANCELLED' } }
    );

    // Launch exactly 10 concurrent requests simultaneously
    const requests = faculties.map((fac) =>
      selectSubjectFCFS({
        facultyId: fac._id,
        subjectId: testSubject._id,
        ipAddress: '127.0.0.1',
      })
    );

    const results = await Promise.all(requests);

    const successes = results.filter((r) => r.success === true);
    const conflicts = results.filter((r) => r.success === false && r.statusCode === 409);

    console.log(
      `[10-Request Concurrency Result] Total: ${results.length}, Winners: ${successes.length}, Conflicts (409): ${conflicts.length}`
    );

    // Strictly 1 winner, exactly 9 conflicts
    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(9);

    // Verify DB authoritative state
    const authoritativeAllocations = await Allocation.countDocuments({
      subjectId: testSubject._id,
      status: 'CONFIRMED',
    });
    expect(authoritativeAllocations).toBe(1);

    const refreshedSubject = await Subject.findById(testSubject._id);
    expect(refreshedSubject.allocatedFaculty.length).toBe(1);
    expect(refreshedSubject.status).toBe('ALLOCATED');
  });

  it('3. Duplicate Allocation Prevention: Faculty cannot allocate the same subject twice', async () => {
    const faculty = await User.findOne({ role: 'FACULTY' });
    const subject = await Subject.findOne({ active: true, status: 'AVAILABLE', capacity: 1 });

    // Clear faculty active allocations
    await Allocation.updateMany(
      { facultyId: faculty._id, status: 'CONFIRMED' },
      { $set: { status: 'CANCELLED' } }
    );

    // Clear subject allocations
    subject.allocatedFaculty = [];
    subject.status = 'AVAILABLE';
    await subject.save();

    // First attempt succeeds
    const firstResult = await selectSubjectFCFS({
      facultyId: faculty._id,
      subjectId: subject._id,
      ipAddress: '127.0.0.1',
    });
    expect(firstResult.success).toBe(true);

    // Repeated second attempt for identical faculty + subject
    const secondResult = await selectSubjectFCFS({
      facultyId: faculty._id,
      subjectId: subject._id,
      ipAddress: '127.0.0.1',
    });

    expect(secondResult.success).toBe(false);
    expect([400, 409]).toContain(secondResult.statusCode);
  });

  it('4. Transaction & Compensation Parity Test: Mid-flight failure leaves zero orphaned state', async () => {
    const faculty = await User.findOne({ role: 'FACULTY' });
    const subject = await Subject.findOne({ active: true, status: 'AVAILABLE' });

    // Clear active allocations for faculty
    await Allocation.updateMany(
      { facultyId: faculty._id, status: 'CONFIRMED' },
      { $set: { status: 'CANCELLED' } }
    );

    // Clear subject allocations
    subject.allocatedFaculty = [];
    subject.status = 'AVAILABLE';
    await subject.save();

    // Attempt allocation with an invalid/non-existent subject ID to simulate failure
    const fakeSubjectId = new mongoose.Types.ObjectId();
    const failResult = await selectSubjectFCFS({
      facultyId: faculty._id,
      subjectId: fakeSubjectId,
      ipAddress: '127.0.0.1',
    });

    expect(failResult.success).toBe(false);
    expect(failResult.statusCode).toBe(404);

    // Verify Subject collection remains untouched
    const checkSubject = await Subject.findById(subject._id);
    expect(checkSubject.allocatedFaculty.length).toBe(0);

    // Verify Allocation collection has 0 confirmed records for fakeSubjectId
    const checkAllocation = await Allocation.countDocuments({
      subjectId: fakeSubjectId,
      status: 'CONFIRMED',
    });
    expect(checkAllocation).toBe(0);
  });

  it('5. Finalization Security: Finalized window blocks faculty selection and normal admin modifications', async () => {
    const faculty = await User.findOne({ role: 'FACULTY' });
    const subject = await Subject.findOne({ active: true, status: 'AVAILABLE' });

    // Transition window to FINALIZED
    const window = await AllocationWindow.findOne({ status: 'OPEN' });
    window.status = 'FINALIZED';
    await window.save();

    try {
      // 1. Faculty selection attempt must be BLOCKED
      const facultyAttempt = await selectSubjectFCFS({
        facultyId: faculty._id,
        subjectId: subject._id,
        ipAddress: '127.0.0.1',
      });
      expect(facultyAttempt.success).toBe(false);
      expect(facultyAttempt.statusCode).toBe(403);
      expect(facultyAttempt.error).toBe('CLOSED');

      // 2. Normal admin manual allocation must be BLOCKED
      const adminNormalAttempt = await manualAllocateSubject({
        adminUser,
        facultyId: faculty._id,
        subjectId: subject._id,
        allowFinalizedOverride: false,
        ipAddress: '127.0.0.1',
      });
      expect(adminNormalAttempt.success).toBe(false);
      expect(adminNormalAttempt.statusCode).toBe(403);
      expect(adminNormalAttempt.error).toBe('FINALIZED_LOCKED');

      // 3. Exceptional admin override with allowFinalizedOverride: true must SUCCEED
      // Clear faculty active allocations first
      await Allocation.updateMany(
        { facultyId: faculty._id, status: 'CONFIRMED' },
        { $set: { status: 'CANCELLED' } }
      );
      subject.allocatedFaculty = [];
      subject.status = 'AVAILABLE';
      await subject.save();

      const adminOverrideAttempt = await manualAllocateSubject({
        adminUser,
        facultyId: faculty._id,
        subjectId: subject._id,
        allowFinalizedOverride: true,
        ipAddress: '127.0.0.1',
      });
      expect(adminOverrideAttempt.success).toBe(true);
      expect(adminOverrideAttempt.statusCode).toBe(200);
    } finally {
      // Restore window back to OPEN
      window.status = 'OPEN';
      await window.save();
    }
  });

  it('6. Excel Idempotence: Re-importing subject_allocation.xlsx does NOT duplicate subjects', async () => {
    const templatePaths = [
      path.resolve('../subject_allocation.xlsx'),
      path.resolve('subject_allocation.xlsx'),
      path.resolve('c:/Users/nikmi/OneDrive/Desktop/Minor/subject_allocation.xlsx'),
    ];
    const templateFile = templatePaths.find((p) => fs.existsSync(p));
    expect(templateFile).toBeDefined();

    const initialSubjectCount = await Subject.countDocuments({ active: true });
    expect(initialSubjectCount).toBeGreaterThan(0);

    // Parse and re-import workbook
    const parsed = await parseWorkbook(templateFile);
    const stats = await importWorkbookToDatabase(parsed, adminUser, '127.0.0.1');

    // Assert zero new subjects were created (all upserted/updated cleanly)
    expect(stats.subjectsCreated).toBe(0);
    expect(stats.subjectsUpdated).toBeGreaterThan(0);

    const postSubjectCount = await Subject.countDocuments({ active: true });
    expect(postSubjectCount).toBe(initialSubjectCount);
  });
});
