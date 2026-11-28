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
  unselectSubject,
  reassignSubject,
  adminUnassignSubject,
} from '../services/allocation/allocationService.js';

describe('GBU-FSAP Multiple Faculty Allocations & Admin Unassign Tests', () => {
  let adminUser = null;
  let adminToken = '';
  let facultyA = null;
  let facultyTokenA = '';
  let facultyB = null;
  let facultyTokenB = '';
  let program = null;
  let semester = null;
  let testSemesters = [];
  let testSubjects = [];
  let openWindow = null;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongoUri);
    }

    // Ensure 4 subjects limit configured
    await SystemSettings.findOneAndUpdate(
      {},
      { $set: { maxAllocationsPerFaculty: 4 } },
      { upsert: true, new: true }
    );

    // Drop legacy index if present
    try {
      await Allocation.collection.dropIndex('facultyId_1_status_1');
    } catch {}

    // Program & Semester setup
    program = await Program.findOne();
    if (!program) {
      program = await Program.create({
        name: 'B.Tech. Computer Science & Engineering',
        code: `BTECH_CSE_${Date.now()}`,
        sheetName: 'B.Tech. (CSE)',
        type: 'UG',
      });
    }

    testSemesters = [];
    for (const section of ['A', 'B', 'C', 'D', 'E', 'F']) {
      const sem = await Semester.create({
        programId: program._id,
        semesterNumber: 5,
        academicYear: '2026-27',
        term: 'ODD',
        batch: '2024-2028',
        section,
        studentStrength: '60',
      });
      testSemesters.push(sem);
    }
    semester = testSemesters[0];

    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash('TestPassword123!', salt);

    // Create Super Admin
    const adminEmail = `admin_unassign_${Date.now()}@gbu.ac.in`;
    adminUser = await User.create({
      name: 'Super Administrator',
      email: adminEmail,
      facultyId: `SA-${Date.now()}`,
      passwordHash: hash,
      role: 'SUPER ADMIN',
      department: 'School of ICT',
      designation: 'Director',
      isActive: true,
    });
    adminToken = jwt.sign(
      { id: adminUser._id, role: adminUser.role, email: adminUser.email },
      config.jwtSecret,
      { expiresIn: '1d' }
    );

    // Create Faculty A
    const facEmailA = `fac_a_${Date.now()}@gbu.ac.in`;
    facultyA = await User.create({
      name: 'Dr. Faculty Alpha',
      email: facEmailA,
      facultyId: `FAC-A-${Date.now()}`,
      passwordHash: hash,
      role: 'FACULTY',
      department: 'School of ICT',
      designation: 'Associate Professor',
      isActive: true,
    });
    facultyTokenA = jwt.sign(
      { id: facultyA._id, role: facultyA.role, email: facultyA.email },
      config.jwtSecret,
      { expiresIn: '1d' }
    );

    // Create Faculty B
    const facEmailB = `fac_b_${Date.now()}@gbu.ac.in`;
    facultyB = await User.create({
      name: 'Dr. Faculty Beta',
      email: facEmailB,
      facultyId: `FAC-B-${Date.now()}`,
      passwordHash: hash,
      role: 'FACULTY',
      department: 'School of ICT',
      designation: 'Assistant Professor',
      isActive: true,
    });
    facultyTokenB = jwt.sign(
      { id: facultyB._id, role: facultyB.role, email: facultyB.email },
      config.jwtSecret,
      { expiresIn: '1d' }
    );

    // Create 6 test subjects
    for (let i = 1; i <= 6; i++) {
      const sub = await Subject.create({
        code: `SUB-TST-${Date.now()}-${i}`,
        name: `Test Subject Course ${i}`,
        programId: program._id,
        semesterId: testSemesters[i - 1]._id,
        credits: 3,
        type: 'CORE',
        capacity: 1,
        status: 'AVAILABLE',
        allocatedFaculty: [],
        sheetName: 'B.Tech. (CSE)',
        rowIdx: 1000 + i,
        active: true,
      });
      testSubjects.push(sub);
    }

    // Open Allocation Window
    const now = new Date();
    await AllocationWindow.deleteMany({});
    openWindow = await AllocationWindow.create({
      title: 'Current Testing Session',
      academicSession: '2026-27 ODD',
      status: 'OPEN',
      startTime: new Date(now.getTime() - 1000 * 60 * 60),
      endTime: new Date(now.getTime() + 1000 * 60 * 60 * 24),
      timezone: 'Asia/Kolkata',
      autoClose: false,
    });
  });

  afterAll(async () => {
    // Clean up
    if (adminUser) await User.deleteMany({ _id: { $in: [adminUser._id, facultyA._id, facultyB._id] } });
    if (testSubjects.length > 0) {
      const subIds = testSubjects.map((s) => s._id);
      await Subject.deleteMany({ _id: { $in: subIds } });
      await Allocation.deleteMany({ subjectId: { $in: subIds } });
      await AuditLog.deleteMany({ entityId: { $in: subIds.map((id) => id.toString()) } });
    }
    if (testSemesters.length > 0) {
      await Semester.deleteMany({ _id: { $in: testSemesters.map((s) => s._id) } });
    }
    if (openWindow) await AllocationWindow.deleteMany({ _id: openWindow._id });
  });

  it('TEST 1: Faculty A selects 4 subjects and Faculty Management API returns ALL 4 in allocatedSubjects', async () => {
    // Faculty A selects subject 1, 2, 3, 4
    for (let i = 0; i < 4; i++) {
      const res = await selectSubjectFCFS({
        facultyId: facultyA._id,
        subjectId: testSubjects[i]._id,
        ipAddress: '127.0.0.1',
      });
      expect(res.success).toBe(true);
      expect(res.statusCode).toBe(200);
    }

    // Call Faculty Management API
    const apiRes = await request(app)
      .get(`/api/admin/faculty?search=${facultyA.facultyId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(apiRes.status).toBe(200);
    expect(apiRes.body.success).toBe(true);
    expect(apiRes.body.faculty.length).toBe(1);

    const facultyRecord = apiRes.body.faculty[0];
    expect(facultyRecord.allocatedSubjects).toBeDefined();
    expect(Array.isArray(facultyRecord.allocatedSubjects)).toBe(true);
    expect(facultyRecord.allocatedSubjects.length).toBe(4);

    // Verify all 4 subject codes are present
    const codes = facultyRecord.allocatedSubjects.map((s) => s.subjectCode);
    for (let i = 0; i < 4; i++) {
      expect(codes).toContain(testSubjects[i].code);
    }
  });

  it('TEST 2: Maximum limit enforcement - Attempting a 5th selection is strictly rejected server-side', async () => {
    const res = await selectSubjectFCFS({
      facultyId: facultyA._id,
      subjectId: testSubjects[4]._id, // 5th subject
      ipAddress: '127.0.0.1',
    });

    expect(res.success).toBe(false);
    expect(res.statusCode).toBe(409);
    expect(res.error).toBe('FACULTY_SUBJECT_LIMIT_REACHED');

    // Verify subject 5 was NOT allocated
    const sub5 = await Subject.findById(testSubjects[4]._id);
    expect(sub5.status).toBe('AVAILABLE');
    expect(sub5.allocatedFaculty.length).toBe(0);

    // Verify no allocation created for 5th
    const allocCount = await Allocation.countDocuments({
      facultyId: facultyA._id,
      subjectId: testSubjects[4]._id,
      status: 'CONFIRMED',
    });
    expect(allocCount).toBe(0);
  });

  it('TEST 3: Faculty self-unselect reduces allocation count from 4 to 3 and restores subject to AVAILABLE', async () => {
    const res = await unselectSubject({
      facultyId: facultyA._id,
      subjectId: testSubjects[3]._id, // 4th subject
      ipAddress: '127.0.0.1',
    });

    expect(res.success).toBe(true);
    expect(res.statusCode).toBe(200);

    // Subject 4 is now AVAILABLE
    const sub4 = await Subject.findById(testSubjects[3]._id);
    expect(sub4.status).toBe('AVAILABLE');
    expect(sub4.allocatedFaculty.length).toBe(0);

    // Faculty A now has 3 active allocations
    const remainingCount = await Allocation.countDocuments({
      facultyId: facultyA._id,
      status: 'CONFIRMED',
    });
    expect(remainingCount).toBe(3);

    // Audit Log contains FACULTY_UNSELECTED_SUBJECT
    const log = await AuditLog.findOne({
      action: 'FACULTY_UNSELECTED_SUBJECT',
      entityId: testSubjects[3]._id.toString(),
    });
    expect(log).toBeDefined();
    expect(log.actorRole).toBe('FACULTY');
  });

  it('TEST 4: Super Admin Unassign releases subject, does NOT assign to anyone else, and sets ADMIN_UNASSIGNED_SUBJECT', async () => {
    // Current Faculty A has subject 0, 1, 2 (3 subjects)
    // Admin unassigns subject 1
    const unassignRes = await request(app)
      .post('/api/allocations/unassign')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        subjectId: testSubjects[1]._id.toString(),
        facultyId: facultyA._id.toString(),
        reason: 'Departmental reallocation test',
      });

    expect(unassignRes.status).toBe(200);
    expect(unassignRes.body.success).toBe(true);
    expect(unassignRes.body.data.status).toBe('AVAILABLE');

    // Faculty A now has 2 active allocations (subject 0 and subject 2)
    const activeAllocations = await Allocation.find({
      facultyId: facultyA._id,
      status: 'CONFIRMED',
    });
    expect(activeAllocations.length).toBe(2);

    // Subject 1 is unallocated and AVAILABLE
    const sub1 = await Subject.findById(testSubjects[1]._id);
    expect(sub1.status).toBe('AVAILABLE');
    expect(sub1.allocatedFaculty.length).toBe(0);

    // Verify audit log
    const auditLog = await AuditLog.findOne({
      action: { $in: ['ADMIN_RELEASED_SUBJECT', 'ADMIN_UNASSIGNED_SUBJECT'] },
      entityId: testSubjects[1]._id.toString(),
    });
    expect(auditLog).toBeDefined();
    expect(auditLog.actorRole).toBe('SUPER ADMIN');
    expect(auditLog.metadata.subjectCode).toBe(testSubjects[1].code);
    expect(auditLog.metadata.facultyName).toBe(facultyA.name);
    expect(auditLog.metadata.reason).toBe('Departmental reallocation test');
  });

  it('TEST 5: Super Admin Reassign remains a separate operation (transfers from Faculty A to Faculty B)', async () => {
    // Faculty A currently has subject 0
    // Reassign subject 0 to Faculty B
    const reassignRes = await request(app)
      .post('/api/allocations/reassign')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        subjectId: testSubjects[0]._id.toString(),
        currentFacultyId: facultyA._id.toString(),
        newFacultyId: facultyB._id.toString(),
        reason: 'Testing Reassignment workflow separation',
      });

    expect(reassignRes.status).toBe(200);
    expect(reassignRes.body.success).toBe(true);

    // Subject 0 is now allocated to Faculty B
    const sub0 = await Subject.findById(testSubjects[0]._id);
    expect(sub0.allocatedFaculty.length).toBe(1);
    expect(sub0.allocatedFaculty[0].facultyId.toString()).toBe(facultyB._id.toString());

    // Faculty A no longer has subject 0
    const allocA0 = await Allocation.findOne({
      facultyId: facultyA._id,
      subjectId: testSubjects[0]._id,
      status: 'CONFIRMED',
    });
    expect(allocA0).toBeNull();

    // Faculty B has confirmed allocation for subject 0
    const allocB0 = await Allocation.findOne({
      facultyId: facultyB._id,
      subjectId: testSubjects[0]._id,
      status: 'CONFIRMED',
    });
    expect(allocB0).toBeDefined();

    // Audit log records REASSIGNED_SUBJECT (distinct from ADMIN_UNASSIGNED_SUBJECT)
    const reassignAudit = await AuditLog.findOne({
      action: 'REASSIGNED_SUBJECT',
      entityId: testSubjects[0]._id.toString(),
    });
    expect(reassignAudit).toBeDefined();
    expect(reassignAudit.newValue.facultyId.toString()).toBe(facultyB._id.toString());
  });

  it('TEST 6: Unassigned subject is immediately selectable by another eligible faculty via FCFS', async () => {
    // Subject 1 was unassigned by admin earlier and is AVAILABLE
    // Faculty B selects Subject 1 via FCFS
    const res = await selectSubjectFCFS({
      facultyId: facultyB._id,
      subjectId: testSubjects[1]._id,
      ipAddress: '127.0.0.1',
    });

    expect(res.success).toBe(true);
    expect(res.statusCode).toBe(200);

    const sub1 = await Subject.findById(testSubjects[1]._id);
    expect(sub1.status).toBe('ALLOCATED');
    expect(sub1.allocatedFaculty.length).toBe(1);
    expect(sub1.allocatedFaculty[0].facultyId.toString()).toBe(facultyB._id.toString());
  });

  it('TEST 7: Audit log historical trail vs Faculty Management active allocations distinction', async () => {
    // Faculty A previously selected Subject 0, 1, 2, 3
    // Then 3 was unselected by faculty, 1 was unassigned by admin, 0 was reassigned to B.
    // Faculty A currently only holds Subject 2.
    const apiRes = await request(app)
      .get(`/api/admin/faculty?search=${facultyA.facultyId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(apiRes.status).toBe(200);
    const facultyRecord = apiRes.body.faculty[0];
    expect(facultyRecord.allocatedSubjects.length).toBe(1);
    expect(facultyRecord.allocatedSubjects[0].subjectCode).toBe(testSubjects[2].code);

    // Meanwhile, Audit Logs maintain the complete historical trail
    const auditLogsForFacA = await AuditLog.find({
      $or: [
        { actorId: facultyA._id },
        { 'oldValue.facultyId': facultyA._id.toString() },
        { 'newValue.facultyId': facultyA._id.toString() },
        { 'metadata.facultyId': facultyA._id.toString() },
      ],
    });
    expect(auditLogsForFacA.length).toBeGreaterThanOrEqual(4);
  });

  it('TEST 8: Dashboard overview counts allocated subjects based on all active confirmed records', async () => {
    const overviewRes = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.success).toBe(true);
    // Faculty B has Subject 0 & Subject 1 (2 confirmed allocations)
    // Faculty A has Subject 2 (1 confirmed allocation)
    // Total allocations = 3
    expect(overviewRes.body.stats.allocatedSubjects).toBeGreaterThanOrEqual(3);
    expect(overviewRes.body.stats.facultyParticipated).toBeGreaterThanOrEqual(2);
  });
});
