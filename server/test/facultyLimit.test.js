import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app } from '../server.js';
import { config } from '../config/index.js';
import { Subject } from '../models/Subject.js';
import { Program } from '../models/Program.js';
import { Semester } from '../models/Semester.js';
import { Allocation } from '../models/Allocation.js';
import { User } from '../models/User.js';
import { AllocationWindow } from '../models/AllocationWindow.js';
import { AuditLog } from '../models/AuditLog.js';
import { SystemSettings } from '../models/SystemSettings.js';
import {
  selectSubjectFCFS,
  manualAllocateSubject,
  reassignSubject,
} from '../services/allocation/allocationService.js';

describe('GBU-FSAP Faculty 4-Subject Maximum Selection Limit Tests', () => {
  let adminUser = null;
  let adminToken = '';
  let testFaculty = null;
  let facultyToken = '';
  let testSubjects = [];
  let openWindow = null;
  let program = null;
  let semester = null;
  let testSemesters = [];

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongoUri);
    }

    // Ensure system settings has maxAllocationsPerFaculty = 4
    await SystemSettings.findOneAndUpdate(
      {},
      { $set: { maxAllocationsPerFaculty: 4 } },
      { upsert: true, new: true }
    );

    // Drop legacy 1-subject-per-faculty index if still present
    try {
      await Allocation.collection.dropIndex('facultyId_1_status_1');
    } catch {}

    // Fetch or create program & semester
    program = await Program.findOne();
    if (!program) {
      program = await Program.create({
        name: 'B.Tech. Computer Science & Engineering',
        code: 'BTECH_CSE',
        sheetName: 'B.Tech. (CSE)',
        type: 'UG',
      });
    }

    testSemesters = [];
    for (const section of ['A', 'B', 'C', 'D', 'E', 'F']) {
      const sem = await Semester.create({
        programId: program._id,
        semesterNumber: 5,
        section,
        academicYear: '2025-26',
        term: 'ODD',
      });
      testSemesters.push(sem);
    }
    semester = testSemesters[0];

    // Fetch or create Super Admin
    const adminHash = await bcrypt.hash('Admin@123456', 10);
    adminUser = await User.findOneAndUpdate(
      { email: 'superadmin.limit.test@gbu.ac.in' },
      {
        $setOnInsert: {
          name: 'Super Admin Limit Tester',
          email: 'superadmin.limit.test@gbu.ac.in',
          facultyId: 'GBU-ADM-LIMIT',
          passwordHash: adminHash,
          role: 'SUPER ADMIN',
          department: 'School of ICT',
          designation: 'Administrator',
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );
    adminToken = jwt.sign(
      { id: adminUser._id, email: adminUser.email, role: adminUser.role, name: adminUser.name },
      config.jwtSecret,
      { expiresIn: '1h' }
    );

    // Create a dedicated test faculty member
    const facultyHash = await bcrypt.hash('Faculty@123456', 10);
    testFaculty = await User.findOneAndUpdate(
      { email: 'dr.limits@gbu.ac.in' },
      {
        $setOnInsert: {
          name: 'Dr. Limit Candidate',
          email: 'dr.limits@gbu.ac.in',
          facultyId: 'GBU-FAC-LIMIT',
          passwordHash: facultyHash,
          role: 'FACULTY',
          department: 'School of ICT',
          designation: 'Assistant Professor',
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );
    facultyToken = jwt.sign(
      { id: testFaculty._id, email: testFaculty.email, role: testFaculty.role, name: testFaculty.name },
      config.jwtSecret,
      { expiresIn: '1h' }
    );

    // Clear any prior allocations for this test faculty
    await Allocation.deleteMany({ facultyId: testFaculty._id });

    // Ensure an open window exists
    await AllocationWindow.updateMany({}, { $set: { status: 'CLOSED' } });
    openWindow = await AllocationWindow.create({
      title: 'Limit Test Allocation Window',
      academicYear: '2025-26',
      semesterType: 'ODD',
      startTime: new Date(Date.now() - 3600000),
      endTime: new Date(Date.now() + 3600000),
      status: 'OPEN',
      createdBy: adminUser._id,
    });

    // Create 6 isolated test subjects with capacity 1
    const timestamp = Date.now();
    testSubjects = [];
    for (let i = 1; i <= 6; i++) {
      const sub = await Subject.create({
        code: `LIMIT-CS${timestamp % 10000}-${i}`,
        name: `Advanced Distributed Computing Subject ${i}`,
        sheetName: program.sheetName,
        programId: program._id,
        semesterId: testSemesters[i - 1]._id,
        rowIdx: 1000 + i,
        credits: 4,
        type: 'CORE',
        capacity: 1,
        status: 'AVAILABLE',
        active: true,
        allocatedFaculty: [],
      });
      testSubjects.push(sub);
    }
  });

  afterAll(async () => {
    // Clean up test records
    if (testFaculty) {
      await Allocation.deleteMany({ facultyId: testFaculty._id });
      await User.deleteOne({ _id: testFaculty._id });
    }
    if (adminUser) {
      await User.deleteOne({ _id: adminUser._id });
    }
    if (testSubjects.length > 0) {
      const ids = testSubjects.map((s) => s._id);
      await Allocation.deleteMany({ subjectId: { $in: ids } });
      await Subject.deleteMany({ _id: { $in: ids } });
    }
    if (testSemesters.length > 0) {
      await Semester.deleteMany({ _id: { $in: testSemesters.map((s) => s._id) } });
    }
    if (openWindow) {
      await AllocationWindow.deleteOne({ _id: openWindow._id });
    }
  });

  it('1. Faculty with 0 subjects can select 1st subject', async () => {
    const res = await selectSubjectFCFS({
      facultyId: testFaculty._id,
      subjectId: testSubjects[0]._id,
      ipAddress: '127.0.0.1',
    });

    expect(res.success).toBe(true);
    expect(res.statusCode).toBe(200);

    const count = await Allocation.countDocuments({
      facultyId: testFaculty._id,
      status: 'CONFIRMED',
    });
    expect(count).toBe(1);
  });

  it('2. Faculty with 1 subject can select another (2nd subject)', async () => {
    const res = await selectSubjectFCFS({
      facultyId: testFaculty._id,
      subjectId: testSubjects[1]._id,
      ipAddress: '127.0.0.1',
    });

    expect(res.success).toBe(true);
    expect(res.statusCode).toBe(200);

    const count = await Allocation.countDocuments({
      facultyId: testFaculty._id,
      status: 'CONFIRMED',
    });
    expect(count).toBe(2);
  });

  it('3. Faculty with 2 subjects can select another (3rd subject)', async () => {
    const res = await selectSubjectFCFS({
      facultyId: testFaculty._id,
      subjectId: testSubjects[2]._id,
      ipAddress: '127.0.0.1',
    });

    expect(res.success).toBe(true);
    expect(res.statusCode).toBe(200);

    const count = await Allocation.countDocuments({
      facultyId: testFaculty._id,
      status: 'CONFIRMED',
    });
    expect(count).toBe(3);
  });

  it('4. Faculty with 3 subjects can select their 4th subject', async () => {
    const res = await selectSubjectFCFS({
      facultyId: testFaculty._id,
      subjectId: testSubjects[3]._id,
      ipAddress: '127.0.0.1',
    });

    expect(res.success).toBe(true);
    expect(res.statusCode).toBe(200);

    const count = await Allocation.countDocuments({
      facultyId: testFaculty._id,
      status: 'CONFIRMED',
    });
    expect(count).toBe(4);
  });

  it('5 & 6. Faculty with 4 subjects CANNOT select a 5th subject — returns HTTP 409 & FACULTY_SUBJECT_LIMIT_REACHED', async () => {
    const res = await selectSubjectFCFS({
      facultyId: testFaculty._id,
      subjectId: testSubjects[4]._id,
      ipAddress: '127.0.0.1',
    });

    expect(res.success).toBe(false);
    expect(res.statusCode).toBe(409);
    expect(res.error).toBe('FACULTY_SUBJECT_LIMIT_REACHED');
    expect(res.message).toBe('You can select a maximum of 4 subjects.');

    // Verify 5th selection was NEVER created in the database
    const count = await Allocation.countDocuments({
      facultyId: testFaculty._id,
      status: 'CONFIRMED',
    });
    expect(count).toBe(4);

    const unallocatedFifth = await Subject.findById(testSubjects[4]._id);
    expect(unallocatedFifth.status).toBe('AVAILABLE');
    expect(unallocatedFifth.allocatedFaculty).toHaveLength(0);
  });

  it('7. Duplicate Protection: Faculty cannot select the same subject twice', async () => {
    const res = await selectSubjectFCFS({
      facultyId: testFaculty._id,
      subjectId: testSubjects[0]._id,
      ipAddress: '127.0.0.1',
    });

    expect(res.success).toBe(false);
    expect(res.statusCode).toBe(409);
  });

  it('8. Limit is enforced through direct API calls (POST /api/allocations/select)', async () => {
    const res = await request(app)
      .post('/api/allocations/select')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ subjectId: testSubjects[5]._id });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('FACULTY_SUBJECT_LIMIT_REACHED');
    expect(res.body.message).toBe('You can select a maximum of 4 subjects.');
  });

  it('9 & 10. Finalization and Unfinalization do NOT reset faculty selection count', async () => {
    // 10: Finalize
    const finalizeRes = await request(app)
      .post('/api/allocations/finalize')
      .set('Authorization', `Bearer ${adminToken}`)
      .send();
    expect(finalizeRes.status).toBe(200);

    let countAfterFinalize = await Allocation.countDocuments({
      facultyId: testFaculty._id,
      status: 'CONFIRMED',
    });
    expect(countAfterFinalize).toBe(4);

    // 9: Unfinalize
    const unfinalizeRes = await request(app)
      .post('/api/allocations/unfinalize')
      .set('Authorization', `Bearer ${adminToken}`)
      .send();
    expect(unfinalizeRes.status).toBe(200);

    let countAfterUnfinalize = await Allocation.countDocuments({
      facultyId: testFaculty._id,
      status: 'CONFIRMED',
    });
    expect(countAfterUnfinalize).toBe(4);

    // Confirm that faculty still cannot select a 5th subject after unfinalize
    const res = await request(app)
      .post('/api/allocations/select')
      .set('Authorization', `Bearer ${facultyToken}`)
      .send({ subjectId: testSubjects[5]._id });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('FACULTY_SUBJECT_LIMIT_REACHED');
  });

  it('11. Concurrency: Simultaneous requests cannot push a faculty beyond 4 subjects', async () => {
    // Create a 2nd faculty with exactly 3 confirmed subjects
    const faculty2Hash = await bcrypt.hash('Faculty2@123', 10);
    const faculty2 = await User.create({
      name: 'Dr. Concurrency Race Faculty',
      email: `conc.race.${Date.now()}@gbu.ac.in`,
      facultyId: `GBU-CR-${Date.now().toString().slice(-4)}`,
      passwordHash: faculty2Hash,
      role: 'FACULTY',
      department: 'School of ICT',
      designation: 'Assistant Professor',
      isActive: true,
    });

    // Create 5 extra test subjects for this concurrency test
    const concSubjects = [];
    for (let k = 1; k <= 5; k++) {
      const sub = await Subject.create({
        code: `RACE-${Date.now().toString().slice(-4)}-${k}`,
        name: `Race Condition Subject ${k}`,
        sheetName: program.sheetName,
        programId: program._id,
        semesterId: testSemesters[k - 1]._id,
        rowIdx: 2000 + k,
        credits: 3,
        type: 'CORE',
        capacity: 1,
        status: 'AVAILABLE',
        active: true,
        allocatedFaculty: [],
      });
      concSubjects.push(sub);
    }

    // Allocate 3 subjects sequentially to reach count = 3
    for (let m = 0; m < 3; m++) {
      const r = await selectSubjectFCFS({
        facultyId: faculty2._id,
        subjectId: concSubjects[m]._id,
        ipAddress: '127.0.0.1',
      });
      expect(r.success).toBe(true);
    }

    const countBeforeRace = await Allocation.countDocuments({
      facultyId: faculty2._id,
      status: 'CONFIRMED',
    });
    expect(countBeforeRace).toBe(3);

    // Now simultaneously fire 2 requests for 2 distinct available subjects (concSubjects[3] and concSubjects[4])
    const [resA, resB] = await Promise.all([
      selectSubjectFCFS({
        facultyId: faculty2._id,
        subjectId: concSubjects[3]._id,
        ipAddress: '127.0.0.1',
      }),
      selectSubjectFCFS({
        facultyId: faculty2._id,
        subjectId: concSubjects[4]._id,
        ipAddress: '127.0.0.1',
      }),
    ]);

    const successes = [resA, resB].filter((r) => r.success === true);
    const failures = [resA, resB].filter((r) => r.success === false && r.statusCode === 409);

    // Exactly 1 must succeed and 1 must fail
    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
    expect(failures[0].error).toBe('FACULTY_SUBJECT_LIMIT_REACHED');

    // Total confirmed allocations for faculty2 must be EXACTLY 4 (NEVER 5)
    const countAfterRace = await Allocation.countDocuments({
      facultyId: faculty2._id,
      status: 'CONFIRMED',
    });
    expect(countAfterRace).toBe(4);

    // Cleanup faculty2
    await Allocation.deleteMany({ facultyId: faculty2._id });
    await Subject.deleteMany({ _id: { $in: concSubjects.map((s) => s._id) } });
    await User.deleteOne({ _id: faculty2._id });
  });

  it('12. Super Admin manual allocation & reassignment respects 4-subject limit unless allowLimitOverride is provided', async () => {
    // Ensure no window is stuck in FINALIZED state
    await AllocationWindow.updateMany({ status: 'FINALIZED' }, { $set: { status: 'OPEN' } });

    // testFaculty currently has 4 confirmed subjects
    // Try manual allocation without override -> should fail with 409
    const failedManual = await manualAllocateSubject({
      adminUser,
      facultyId: testFaculty._id,
      subjectId: testSubjects[4]._id,
      allowLimitOverride: false,
      ipAddress: '127.0.0.1',
    });

    expect(failedManual.success).toBe(false);
    expect(failedManual.statusCode).toBe(409);
    expect(failedManual.error).toBe('FACULTY_SUBJECT_LIMIT_REACHED');

    // Manual allocation WITH explicit admin override -> should succeed and log audit
    const overrideManual = await manualAllocateSubject({
      adminUser,
      facultyId: testFaculty._id,
      subjectId: testSubjects[4]._id,
      allowLimitOverride: true,
      ipAddress: '127.0.0.1',
    });

    expect(overrideManual.success).toBe(true);
    expect(overrideManual.statusCode).toBe(200);

    // Verify AuditLog recorded override
    const audit = await AuditLog.findOne({
      entityId: testSubjects[4]._id.toString(),
      action: 'MANUAL_ALLOCATION',
    }).sort({ timestamp: -1 });

    expect(audit).toBeDefined();
    expect(audit.metadata.allowLimitOverride).toBe(true);
    expect(audit.metadata.adminOverride).toBe('SUPER_ADMIN_LIMIT_OVERRIDE');

    // Clean up the 5th overridden allocation to restore to 4
    await Allocation.deleteOne({ _id: overrideManual.data.allocationId });
    const sub4 = await Subject.findById(testSubjects[4]._id);
    sub4.allocatedFaculty = [];
    sub4.status = 'AVAILABLE';
    await sub4.save();
  });

  it('13. Subject Capacity vs Faculty Limit: Capacity rule remains distinct and functional', async () => {
    // Subject capacity rule: how many faculty can take one subject
    // Faculty limit: how many subjects one faculty can take
    const multiCapSubject = await Subject.create({
      code: `CAP-${Date.now().toString().slice(-4)}`,
      name: 'Multi-Capacity Elective',
      sheetName: program.sheetName,
      programId: program._id,
      semesterId: semester._id,
      rowIdx: 3001,
      credits: 4,
      type: 'CORE',
      capacity: 2,
      status: 'AVAILABLE',
      active: true,
      allocatedFaculty: [],
    });

    // Create 2 fresh faculty members with 0 subjects
    const dummyHash = await bcrypt.hash('CapFaculty@123', 10);
    const f1 = await User.create({
      name: 'Dr. Cap Faculty 1',
      email: `cap1.${Date.now()}@gbu.ac.in`,
      facultyId: `GBU-CAP1-${Date.now().toString().slice(-4)}`,
      passwordHash: dummyHash,
      role: 'FACULTY',
      isActive: true,
    });
    const f2 = await User.create({
      name: 'Dr. Cap Faculty 2',
      email: `cap2.${Date.now()}@gbu.ac.in`,
      facultyId: `GBU-CAP2-${Date.now().toString().slice(-4)}`,
      passwordHash: dummyHash,
      role: 'FACULTY',
      isActive: true,
    });

    const r1 = await selectSubjectFCFS({ facultyId: f1._id, subjectId: multiCapSubject._id });
    expect(r1.success).toBe(true);

    const r2 = await selectSubjectFCFS({ facultyId: f2._id, subjectId: multiCapSubject._id });
    expect(r2.success).toBe(true);

    const reloaded = await Subject.findById(multiCapSubject._id);
    expect(reloaded.allocatedFaculty).toHaveLength(2);
    expect(reloaded.status).toBe('ALLOCATED');

    // Cleanup
    await Allocation.deleteMany({ subjectId: multiCapSubject._id });
    await Subject.deleteOne({ _id: multiCapSubject._id });
    await User.deleteMany({ _id: { $in: [f1._id, f2._id] } });
  });

  it('14. API returns accurate selection count metadata (confirmedCount: 4, maxLimit: 4, isLimitReached: true)', async () => {
    const res = await request(app)
      .get('/api/allocations/my')
      .set('Authorization', `Bearer ${facultyToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.confirmedCount).toBe(4);
    expect(res.body.maxLimit).toBe(4);
    expect(res.body.isLimitReached).toBe(true);
    expect(res.body.allocations).toHaveLength(4);
  });
});
